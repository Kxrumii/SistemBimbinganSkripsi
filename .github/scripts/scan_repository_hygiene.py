#!/usr/bin/env python3
"""Pemeriksaan kebersihan repository untuk SBS-13.

Melengkapi gitleaks (secret) dengan tiga pemeriksaan yang khusus proyek ini:

1. ``env-file``: file ``.env`` selain ``.env.example`` tidak boleh dilacak Git.
2. ``email``: alamat email di luar domain sintetis (TLD ``.test``, ``example.com`` dan sejenisnya)
   dianggap data pribadi nyata.
3. ``host-identity``: identitas server privat (ADR-012) dicocokkan dengan denylist
   regex yang disimpan di luar repository (GitHub Secret ``HOST_DENYLIST`` atau file
   lokal). Output hanya menyebut lokasi dan nomor pola, tidak pernah isi pola atau
   baris yang cocok, supaya log CI tidak ikut membocorkan identitas tersebut.

Exit code: 0 bersih, 1 ada temuan, 2 konfigurasi tidak valid.
"""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

# TLD `.test` dicadangkan RFC 2606/6761 dan tidak dapat menerima email, sehingga seluruh
# alamat di bawahnya (termasuk `example.test`) dianggap sintetis.
ALLOWED_EMAIL_DOMAINS = ("test", "example.com", "example.org", "example.net")
# Placeholder input email di halaman login, bukan alamat milik seseorang.
ALLOWED_EMAILS = frozenset({"email@kampus.ac.id"})
ALLOWED_ENV_FILES = frozenset({".env.example"})

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
ENV_FILE_RE = re.compile(r"(?:^|/)\.env(?:\.[^/]+)?$")
DENYLIST_ENV = "HOST_DENYLIST"


class ConfigError(RuntimeError):
    """Konfigurasi pemindaian tidak valid (exit code 2)."""


@dataclass(frozen=True)
class Finding:
    check: str
    location: str
    detail: str

    def render(self) -> str:
        return f"[{self.check}] {self.location}: {self.detail}"


def parse_denylist(text: str) -> list[re.Pattern[str]]:
    """Satu regex per baris (case-insensitive); baris kosong dan ``#`` diabaikan."""
    patterns: list[re.Pattern[str]] = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        try:
            patterns.append(re.compile(line, re.IGNORECASE))
        except re.error as exc:
            # Isi pola tidak dicetak; nomor pola cukup untuk memperbaikinya.
            raise ConfigError(f"pola denylist #{len(patterns) + 1} bukan regex valid ({exc.msg})") from None
    return patterns


def load_denylist(file_path: str | None, environ: dict[str, str]) -> list[re.Pattern[str]] | None:
    if file_path:
        try:
            text = Path(file_path).read_text(encoding="utf-8")
        except OSError as exc:
            raise ConfigError(f"file denylist tidak dapat dibaca ({exc.strerror})") from None
    else:
        text = environ.get(DENYLIST_ENV, "")
    patterns = parse_denylist(text)
    return patterns or None


def is_allowed_email(address: str) -> bool:
    address = address.lower()
    if address in ALLOWED_EMAILS:
        return True
    domain = address.rsplit("@", 1)[1]
    return any(domain == allowed or domain.endswith("." + allowed) for allowed in ALLOWED_EMAIL_DOMAINS)


def mask_email(address: str) -> str:
    return "***@" + address.rsplit("@", 1)[1].lower()


def scan_line(line: str, location: str, denylist: list[re.Pattern[str]] | None) -> list[Finding]:
    findings: list[Finding] = []
    for match in EMAIL_RE.finditer(line):
        if not is_allowed_email(match.group(0)):
            findings.append(Finding("email", location, f"email non-sintetis {mask_email(match.group(0))}"))
    for index, pattern in enumerate(denylist or (), start=1):
        if pattern.search(line):
            findings.append(Finding("host-identity", location, f"cocok dengan pola denylist #{index}"))
    return findings


def run_git(repo: Path, args: list[str]) -> bytes:
    result = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, check=False)
    if result.returncode != 0:
        raise ConfigError(f"git {args[0]} gagal: {result.stderr.decode(errors='replace').strip()}")
    return result.stdout


def tracked_files(repo: Path) -> list[str]:
    return [p for p in run_git(repo, ["ls-files", "-z"]).decode("utf-8").split("\0") if p]


def scan_tracked(repo: Path, denylist: list[re.Pattern[str]] | None) -> list[Finding]:
    findings: list[Finding] = []
    for rel_path in tracked_files(repo):
        if ENV_FILE_RE.search(rel_path) and Path(rel_path).name not in ALLOWED_ENV_FILES:
            findings.append(Finding("env-file", rel_path, "file .env dilacak Git"))
        path = repo / rel_path
        if path.is_symlink() or not path.is_file():
            continue
        data = path.read_bytes()
        if b"\0" in data:
            continue
        for number, line in enumerate(data.decode("utf-8", errors="replace").splitlines(), start=1):
            findings.extend(scan_line(line, f"{rel_path}:{number}", denylist))
    return findings


def scan_history(repo: Path, denylist: list[re.Pattern[str]] | None) -> list[Finding]:
    """Memindai baris yang pernah ditambahkan di semua commit (termasuk yang sudah dihapus)."""
    output = run_git(
        repo,
        ["log", "--all", "-p", "-U0", "--no-color", "--no-ext-diff", "--format=%x00commit %h"],
    ).decode("utf-8", errors="replace")
    findings: list[Finding] = []
    seen: set[tuple[str, str, str]] = set()
    commit = path = ""
    for line in output.splitlines():
        if line.startswith("\0commit "):
            commit, path = line[len("\0commit "):], ""
        elif line.startswith("+++ "):
            path = line[6:] if line.startswith("+++ b/") else ""
        elif line.startswith("diff --git ") and ENV_FILE_RE.search(line.rsplit(" b/", 1)[-1]):
            env_path = line.rsplit(" b/", 1)[-1]
            if Path(env_path).name not in ALLOWED_ENV_FILES and ("env-file", commit, env_path) not in seen:
                seen.add(("env-file", commit, env_path))
                findings.append(Finding("env-file", f"{commit}:{env_path}", "file .env pernah di-commit"))
        elif line.startswith("+") and path:
            for finding in scan_line(line[1:], f"{commit}:{path}", denylist):
                key = (finding.check, finding.location, finding.detail)
                if key not in seen:
                    seen.add(key)
                    findings.append(finding)
    return findings


def main(argv: list[str] | None = None, environ: dict[str, str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--repo", default=".", help="root repository (default: direktori saat ini)")
    parser.add_argument("--history", action="store_true", help="pindai juga seluruh riwayat Git")
    parser.add_argument("--denylist-file", help=f"file denylist; default dibaca dari env {DENYLIST_ENV}")
    parser.add_argument(
        "--allow-missing-denylist",
        action="store_true",
        help="lanjutkan tanpa pemeriksaan host-identity bila denylist kosong",
    )
    args = parser.parse_args(argv)
    environ = dict(os.environ) if environ is None else environ
    repo = Path(args.repo).resolve()

    try:
        denylist = load_denylist(args.denylist_file, environ)
        if denylist is None and not args.allow_missing_denylist:
            raise ConfigError(
                f"denylist identitas host kosong. Isi GitHub Secret {DENYLIST_ENV} atau pakai --denylist-file"
            )
        findings = scan_tracked(repo, denylist)
        if args.history:
            findings.extend(scan_history(repo, denylist))
    except ConfigError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    scope = "file terlacak + riwayat Git" if args.history else "file terlacak"
    host_status = f"{len(denylist)} pola" if denylist else "DILEWATI (denylist kosong)"
    print(f"Cakupan: {scope}. Pemeriksaan host-identity: {host_status}.")
    for finding in findings:
        print(finding.render())
    if findings:
        print(f"GAGAL: {len(findings)} temuan.", file=sys.stderr)
        return 1
    print("Bersih: tidak ada file .env, email non-sintetis, atau identitas host.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
