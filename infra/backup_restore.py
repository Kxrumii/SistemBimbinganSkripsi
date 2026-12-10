#!/usr/bin/env python3
"""Backup dan restore SBS-15 untuk database PostgreSQL dan volume upload privat.

Hanya memakai Python standard library dan perintah `docker compose`.

  backup   Membuat satu folder ber-timestamp berisi:
             database.dump  pg_dump -Fc dari service db
             uploads.tar    arsip tar isi /app/storage/revisions dari service api
             rowcounts.txt  jumlah baris tiap tabel saat backup (bahan verifikasi restore);
                            dihitung sebelum dump dan sesudah arsip, backup dibatalkan bila berbeda
             SHA256SUMS     checksum semua berkas di atas (kompatibel `sha256sum -c`)
  restore  Memulihkan folder backup ke project Compose target, memverifikasi checksum
           dan jumlah baris tabel. Menolak target yang sudah berisi data kecuali
           dengan --force-nonempty.

Tidak ada host, path, atau port yang di-hardcode: project Compose dan folder tujuan
diberikan lewat argumen (--project, --dest) atau variabel SBS_COMPOSE_PROJECT dan
SBS_BACKUP_DIR. Kredensial database dibaca oleh container db dari environment-nya
sendiri; skrip ini tidak pernah membaca atau mencetak password maupun DATABASE_URL.
Skrip tidak pernah memakai `down`, `-v`, atau `prune`.

Exit code: 0 berhasil, 1 gagal saat operasi, 2 konfigurasi tidak valid.
"""

from __future__ import annotations

import argparse
import hashlib
import os
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
UPLOAD_PATH = "/app/storage/revisions"
FILE_MODE = 0o600
DIR_MODE = 0o700
DUMP_NAME = "database.dump"
UPLOADS_NAME = "uploads.tar"
ROWCOUNTS_NAME = "rowcounts.txt"
CHECKSUM_NAME = "SHA256SUMS"
EXPECTED_FILES = (DUMP_NAME, UPLOADS_NAME, ROWCOUNTS_NAME)
PROJECT_RE = re.compile(r"^[a-z0-9][a-z0-9_-]*$")
CHECKSUM_LINE_RE = re.compile(r"^([0-9a-f]{64})  ([A-Za-z0-9._-]+)$")

PSQL_CMD = 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -X -tA -v ON_ERROR_STOP=1'
DUMP_CMD = 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc'
# --single-transaction: restore yang gagal di tengah dibatalkan seluruhnya, bukan setengah jadi.
RESTORE_CMD = 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error --single-transaction'
TABLE_COUNT_SQL = "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';"
ROWCOUNT_SQL = (
    "SELECT table_name, (xpath('/row/c/text()', query_to_xml("
    "format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text "
    "FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' "
    "ORDER BY table_name;"
)


class ConfigError(ValueError):
    """Argumen atau konfigurasi tidak valid."""


class BackupError(Exception):
    """Operasi backup/restore gagal."""


@dataclass
class Target:
    project: str
    compose_file: Path

    @property
    def base(self) -> list[str]:
        return ["compose", "-p", self.project, "-f", str(self.compose_file)]

    @property
    def cwd(self) -> Path:
        return self.compose_file.parent  # tempat .env dibaca oleh Compose


def run_docker(args, *, input=None, stdin_file=None, stdout_file=None, cwd=None) -> bytes:
    """Menjalankan `docker <args>`. stdin selalu ditutup kecuali diberi input/stdin_file."""
    kwargs: dict = {"cwd": cwd, "stderr": subprocess.PIPE}
    if stdin_file is not None:
        kwargs["stdin"] = stdin_file
    elif input is not None:
        kwargs["input"] = input
    else:
        kwargs["stdin"] = subprocess.DEVNULL
    kwargs["stdout"] = stdout_file if stdout_file is not None else subprocess.PIPE
    try:
        result = subprocess.run(["docker", *args], **kwargs)
    except FileNotFoundError:
        raise BackupError("perintah docker tidak ditemukan; pasang atau jalankan Docker Desktop") from None
    if result.returncode != 0:
        tail = result.stderr.decode(errors="replace").strip().splitlines()[-1:]
        raise BackupError(f"docker gagal (kode {result.returncode}): {(tail[0] if tail else '-')[:200]}")
    return result.stdout or b""


def info(message: str) -> None:
    print(message)


# --- Utilitas berkas ------------------------------------------------------------


def ensure_outside_repo(path: Path) -> None:
    resolved = path.resolve()
    if resolved == REPO_ROOT or REPO_ROOT in resolved.parents:
        raise ConfigError("folder backup tidak boleh berada di dalam folder repository")


def open_private(path: Path):
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
    return os.fdopen(os.open(path, flags, FILE_MODE), "wb")


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_checksums(folder: Path) -> dict[str, str]:
    path = folder / CHECKSUM_NAME
    if not path.is_file():
        raise BackupError(f"{CHECKSUM_NAME} tidak ditemukan di folder backup")
    checksums: dict[str, str] = {}
    for line in path.read_text().splitlines():
        match = CHECKSUM_LINE_RE.match(line)
        if not match:
            raise BackupError(f"baris {CHECKSUM_NAME} tidak valid")
        checksums[match.group(2)] = match.group(1)
    missing = [name for name in EXPECTED_FILES if name not in checksums]
    if missing:
        raise BackupError("checksum tidak memuat: " + ", ".join(missing))
    return checksums


def verify_checksums(folder: Path) -> None:
    for name, expected in read_checksums(folder).items():
        file = folder / name
        if not file.is_file():
            raise BackupError(f"berkas backup hilang: {name}")
        if sha256_of(file) != expected:
            raise BackupError(f"checksum tidak cocok: {name} (berkas rusak atau diubah)")
        info(f"OK   checksum {name}")


# --- Query database -------------------------------------------------------------


def psql(target: Target, sql: str) -> str:
    out = run_docker([*target.base, "exec", "-T", "db", "sh", "-c", PSQL_CMD], input=sql.encode(), cwd=target.cwd)
    return out.decode().strip()


def parse_rowcounts(text: str) -> dict[str, int]:
    counts: dict[str, int] = {}
    for line in text.splitlines():
        name, sep, value = line.strip().partition("|")
        if not sep or not value.isdigit():
            raise BackupError("format jumlah baris tidak valid")
        counts[name] = int(value)
    return counts


def count_upload_entries(target: Target) -> int:
    cmd = f"ls -A {UPLOAD_PATH} | wc -l"
    args = [*target.base, "run", "--rm", "--no-deps", "-T", "--entrypoint", "sh", "api", "-c", cmd]
    lines = run_docker(args, cwd=target.cwd).decode(errors="replace").strip().splitlines()
    last = lines[-1].strip() if lines else "0"  # docker bisa mencetak log build sebelum hasil
    if not last.isdigit():
        raise BackupError("hasil hitung berkas upload tidak valid")
    return int(last)


# --- Backup ---------------------------------------------------------------------


def backup(target: Target, dest: Path) -> Path:
    ensure_outside_repo(dest)
    dest.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    folder = dest / f"sbs-backup-{stamp}"
    ensure_outside_repo(folder)
    try:
        os.mkdir(folder, DIR_MODE)
    except FileExistsError:
        raise BackupError("folder backup dengan timestamp yang sama sudah ada; coba lagi") from None
    os.chmod(folder, DIR_MODE)
    try:
        # Jumlah baris dihitung sebelum dump dan sesudah arsip upload. Bila berbeda, ada penulisan
        # selama backup sehingga rowcounts.txt tidak mewakili dump; backup dibatalkan.
        counts_before = psql(target, ROWCOUNT_SQL)
        parse_rowcounts(counts_before)
        with open_private(folder / DUMP_NAME) as handle:
            run_docker([*target.base, "exec", "-T", "db", "sh", "-c", DUMP_CMD], stdout_file=handle, cwd=target.cwd)
        info(f"OK   dump database -> {DUMP_NAME}")
        with open_private(folder / UPLOADS_NAME) as handle:
            run_docker(
                [*target.base, "exec", "-T", "api", "tar", "-C", UPLOAD_PATH, "-cf", "-", "."],
                stdout_file=handle,
                cwd=target.cwd,
            )
        info(f"OK   arsip volume upload -> {UPLOADS_NAME}")
        counts = psql(target, ROWCOUNT_SQL)
        if parse_rowcounts(counts) != parse_rowcounts(counts_before):
            raise BackupError("data berubah selama backup; ulangi saat tidak ada penulisan")
        with open_private(folder / ROWCOUNTS_NAME) as handle:
            handle.write((counts + "\n").encode())
        info(f"OK   jumlah baris tabel -> {ROWCOUNTS_NAME}")
        lines = [f"{sha256_of(folder / name)}  {name}\n" for name in EXPECTED_FILES]
        with open_private(folder / CHECKSUM_NAME) as handle:
            handle.write("".join(lines).encode())
        info(f"OK   checksum -> {CHECKSUM_NAME}")
    except BaseException:
        shutil.rmtree(folder, ignore_errors=True)  # jangan tinggalkan backup setengah jadi
        raise
    info(f"Backup selesai: {folder}")
    return folder


# --- Restore --------------------------------------------------------------------


def restore(target: Target, folder: Path, *, allow_nonempty: bool = False) -> None:
    folder = folder.resolve()
    if not folder.is_dir():
        raise BackupError("folder backup tidak ditemukan")
    verify_checksums(folder)
    expected = parse_rowcounts((folder / ROWCOUNTS_NAME).read_text())

    run_docker([*target.base, "build", "api"], cwd=target.cwd)  # pastikan image ada sebelum `run`
    run_docker([*target.base, "up", "-d", "--wait", "db"], cwd=target.cwd)
    tables = int(psql(target, TABLE_COUNT_SQL) or "0")
    uploads = count_upload_entries(target)
    if (tables or uploads) and not allow_nonempty:
        raise BackupError(
            f"target project '{target.project}' sudah berisi data ({tables} tabel, {uploads} entri upload); "
            "restore dibatalkan. Pakai project baru, atau --force-nonempty bila memang disengaja"
        )

    cmd = RESTORE_CMD + (" --clean --if-exists" if allow_nonempty else "")
    with (folder / DUMP_NAME).open("rb") as handle:
        run_docker([*target.base, "exec", "-T", "db", "sh", "-c", cmd], stdin_file=handle, cwd=target.cwd)
    info("OK   database dipulihkan")
    with (folder / UPLOADS_NAME).open("rb") as handle:
        args = [*target.base, "run", "--rm", "--no-deps", "-T", "--entrypoint", "tar", "api", "-xf", "-", "-C", UPLOAD_PATH]
        run_docker(args, stdin_file=handle, cwd=target.cwd)
    info("OK   berkas upload dipulihkan")

    actual = parse_rowcounts(psql(target, ROWCOUNT_SQL))
    bad = [name for name in sorted(set(expected) | set(actual)) if expected.get(name) != actual.get(name)]
    for name in sorted(expected):
        status = "BEDA" if name in bad else "OK  "
        info(f"{status} {name}: sumber={expected[name]} hasil restore={actual.get(name)}")
    if bad:
        raise BackupError("jumlah baris tidak sama dengan sumber: " + ", ".join(bad))
    info(f"Restore selesai ke project '{target.project}'; checksum dan jumlah baris cocok.")


# --- CLI ------------------------------------------------------------------------


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="command", required=True)
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--project", help="nama project Compose (atau SBS_COMPOSE_PROJECT)")
    common.add_argument("--compose-file", default=str(REPO_ROOT / "compose.yaml"), help="default: compose.yaml di root repo")
    b = sub.add_parser("backup", parents=[common], help="buat backup ber-timestamp")
    b.add_argument("--dest", help="folder tujuan di luar repo (atau SBS_BACKUP_DIR)")
    r = sub.add_parser("restore", parents=[common], help="pulihkan backup ke project target")
    r.add_argument("--from", dest="source", required=True, help="folder backup (sbs-backup-<timestamp>)")
    r.add_argument("--force-nonempty", action="store_true", help="izinkan restore ke target yang sudah berisi data")
    return parser


def main(argv: list[str] | None = None, environ: dict[str, str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    env = os.environ if environ is None else environ
    try:
        project = args.project or env.get("SBS_COMPOSE_PROJECT") or ""
        if not PROJECT_RE.match(project):
            raise ConfigError("--project (atau SBS_COMPOSE_PROJECT) wajib; hanya huruf kecil, angka, - dan _")
        compose_file = Path(args.compose_file).resolve()
        if not compose_file.is_file():
            raise ConfigError("compose file tidak ditemukan")
        target = Target(project, compose_file)
        if args.command == "backup":
            dest = args.dest or env.get("SBS_BACKUP_DIR")
            if not dest:
                raise ConfigError("--dest (atau SBS_BACKUP_DIR) wajib")
            ensure_outside_repo(Path(dest))
    except ConfigError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    try:
        if args.command == "backup":
            backup(target, Path(dest))
        else:
            restore(target, Path(args.source), allow_nonempty=args.force_nonempty)
    except ConfigError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    except BackupError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
