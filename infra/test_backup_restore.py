#!/usr/bin/env python3
"""Unit tests for infra/backup_restore.py dengan docker palsu (tanpa Docker sungguhan)."""

from __future__ import annotations

import contextlib
import io
import os
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import backup_restore as b  # noqa: E402

COUNTS = "Thesis|2\nUser|5\n"
FORBIDDEN = {"down", "-v", "prune", "rm"}


class FakeDocker:
    """Meniru perintah docker yang dipakai skrip; mencatat semua argumen."""

    def __init__(
        self,
        *,
        tables: int = 0,
        uploads: int = 0,
        restored_counts: str = COUNTS,
        noisy: bool = False,
        counts_after_dump: str | None = None,
    ) -> None:
        self.tables, self.uploads, self.restored_counts = tables, uploads, restored_counts
        self.noisy = noisy
        # Jumlah baris yang dilaporkan setelah pg_dump berjalan (meniru penulisan selama backup).
        self.counts_after_dump = counts_after_dump
        self.dumped = False
        self.calls: list[list[str]] = []
        self.restored = False
        self.fail_on: str | None = None

    def __call__(self, args, *, input=None, stdin_file=None, stdout_file=None, cwd=None) -> bytes:
        self.calls.append(list(args))
        joined = " ".join(args)
        if self.fail_on and self.fail_on in joined:
            raise b.BackupError("docker gagal (kode 1): uji")
        if "pg_dump" in joined:
            stdout_file.write(b"DUMP-BYTES")
            self.dumped = True
        elif "tar -C" in joined or " tar " in f" {joined} " and "-cf" in joined:
            stdout_file.write(b"TAR-BYTES")
        elif "pg_restore" in joined:
            assert stdin_file is not None and stdin_file.read() == b"DUMP-BYTES"
            self.restored = True
        elif "-xf" in args:
            assert stdin_file.read() == b"TAR-BYTES"
        elif "wc -l" in joined:
            noise = "#1 [internal] load build definition\n#2 DONE 0.0s\n" if self.noisy else ""
            return f"{noise}{self.uploads}\n".encode()
        elif input is not None:
            sql = input.decode()
            if "count(*) FROM information_schema" in sql:
                return f"{self.tables}\n".encode()
            if self.restored:
                return self.restored_counts.encode()
            if self.dumped and self.counts_after_dump is not None:
                return self.counts_after_dump.encode()
            return COUNTS.encode()
        return b""


class BackupRestoreCase(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        self.compose = self.tmp / "compose.yaml"
        self.compose.write_text("services: {}\n")
        self.target = b.Target("sbs-uji", self.compose)
        self.fake = FakeDocker()
        original = b.run_docker
        b.run_docker = self.fake
        self.addCleanup(setattr, b, "run_docker", original)

    def make_backup(self) -> Path:
        with contextlib.redirect_stdout(io.StringIO()):
            return b.backup(self.target, self.tmp / "out")

    def test_backup_creates_folder_with_all_files_and_valid_checksums(self) -> None:
        folder = self.make_backup()
        self.assertRegex(folder.name, r"^sbs-backup-\d{8}T\d{6}Z$")
        self.assertEqual(
            sorted(p.name for p in folder.iterdir()),
            sorted([b.DUMP_NAME, b.UPLOADS_NAME, b.ROWCOUNTS_NAME, b.CHECKSUM_NAME]),
        )
        with contextlib.redirect_stdout(io.StringIO()):
            b.verify_checksums(folder)
        self.assertEqual((folder / b.DUMP_NAME).read_bytes(), b"DUMP-BYTES")

    @unittest.skipUnless(os.name == "posix", "permission POSIX")
    def test_backup_permissions_are_private(self) -> None:
        folder = self.make_backup()
        self.assertEqual(folder.stat().st_mode & 0o777, 0o700)
        for file in folder.iterdir():
            self.assertEqual(file.stat().st_mode & 0o777, 0o600, file.name)

    def test_backup_refuses_destination_inside_repository(self) -> None:
        with self.assertRaises(b.ConfigError):
            b.backup(self.target, b.REPO_ROOT / "backup-uji")
        self.assertFalse((b.REPO_ROOT / "backup-uji").exists())

    def test_failed_backup_leaves_no_partial_folder(self) -> None:
        self.fake.fail_on = "pg_dump"
        with self.assertRaises(b.BackupError):
            self.make_backup()
        self.assertEqual(list((self.tmp / "out").iterdir()), [])

    def test_backup_fails_when_rowcounts_change_during_backup(self) -> None:
        self.fake = FakeDocker(counts_after_dump="Thesis|2\nUser|6\n")
        b.run_docker = self.fake
        with self.assertRaisesRegex(b.BackupError, "data berubah selama backup"):
            self.make_backup()
        self.assertEqual(list((self.tmp / "out").iterdir()), [])

    def test_backup_counts_rows_before_dump(self) -> None:
        self.make_backup()
        first_sql = next(i for i, c in enumerate(self.fake.calls) if "psql" in " ".join(c))
        first_dump = next(i for i, c in enumerate(self.fake.calls) if "pg_dump" in " ".join(c))
        self.assertLess(first_sql, first_dump)

    def test_restore_is_single_transaction(self) -> None:
        folder = self.make_backup()
        for allow in (False, True):
            self.fake = FakeDocker(tables=3 if allow else 0)
            b.run_docker = self.fake
            with contextlib.redirect_stdout(io.StringIO()):
                b.restore(self.target, folder, allow_nonempty=allow)
            restore_calls = [" ".join(c) for c in self.fake.calls if "pg_restore" in " ".join(c)]
            self.assertEqual(len(restore_calls), 1)
            self.assertIn("--single-transaction", restore_calls[0])

    def test_no_destructive_docker_commands_and_no_secret_in_calls(self) -> None:
        folder = self.make_backup()
        with contextlib.redirect_stdout(io.StringIO()):
            b.restore(self.target, folder)
        for call in self.fake.calls:
            self.assertFalse(FORBIDDEN & set(call), call)
            self.assertNotIn("DATABASE_URL", " ".join(call))
            self.assertNotIn("POSTGRES_PASSWORD", " ".join(call))

    def test_restore_success_checks_rowcounts(self) -> None:
        folder = self.make_backup()
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            b.restore(self.target, folder)
        self.assertTrue(self.fake.restored)
        self.assertIn("OK   User: sumber=5 hasil restore=5", out.getvalue())

    def test_restore_rejects_tampered_backup(self) -> None:
        folder = self.make_backup()
        (folder / b.DUMP_NAME).write_bytes(b"RUSAK")
        with self.assertRaisesRegex(b.BackupError, "checksum tidak cocok"), contextlib.redirect_stdout(io.StringIO()):
            b.restore(self.target, folder)
        self.assertFalse(self.fake.restored)

    def test_restore_refuses_nonempty_target_without_flag(self) -> None:
        folder = self.make_backup()
        for kwargs in ({"tables": 3}, {"uploads": 2}):
            self.fake = FakeDocker(**kwargs)
            b.run_docker = self.fake
            with self.assertRaisesRegex(b.BackupError, "sudah berisi data"), contextlib.redirect_stdout(io.StringIO()):
                b.restore(self.target, folder)
            self.assertFalse(self.fake.restored)

    def test_restore_ignores_docker_build_log_in_upload_count(self) -> None:
        folder = self.make_backup()
        self.fake = FakeDocker(noisy=True)
        b.run_docker = self.fake
        with contextlib.redirect_stdout(io.StringIO()):
            b.restore(self.target, folder)
        self.assertTrue(self.fake.restored)
        self.assertTrue(any(c[-2:] == ["build", "api"] for c in self.fake.calls))

    def test_restore_force_nonempty_uses_clean(self) -> None:
        folder = self.make_backup()
        self.fake = FakeDocker(tables=3)
        b.run_docker = self.fake
        with contextlib.redirect_stdout(io.StringIO()):
            b.restore(self.target, folder, allow_nonempty=True)
        self.assertTrue(any("--clean --if-exists" in " ".join(c) for c in self.fake.calls))

    def test_restore_fails_when_rowcounts_differ(self) -> None:
        folder = self.make_backup()
        self.fake = FakeDocker(restored_counts="Thesis|2\nUser|4\n")
        b.run_docker = self.fake
        with self.assertRaisesRegex(b.BackupError, "User"), contextlib.redirect_stdout(io.StringIO()):
            b.restore(self.target, folder)

    def test_checksum_file_rejects_path_traversal(self) -> None:
        folder = self.tmp / "x"
        folder.mkdir()
        (folder / b.CHECKSUM_NAME).write_text("a" * 64 + "  ../../etc/passwd\n")
        with self.assertRaises(b.BackupError):
            b.read_checksums(folder)

    def test_main_validates_configuration(self) -> None:
        quiet = contextlib.redirect_stderr(io.StringIO())
        with quiet:
            self.assertEqual(b.main(["backup", "--dest", str(self.tmp)], environ={}), 2)  # tanpa project
            self.assertEqual(b.main(["backup", "--project", "Bad Name", "--dest", str(self.tmp)], environ={}), 2)
            self.assertEqual(b.main(["backup", "--project", "sbs", "--compose-file", str(self.compose)], environ={}), 2)
            inside = str(b.REPO_ROOT / "x")
            self.assertEqual(b.main(["backup", "--project", "sbs", "--dest", inside, "--compose-file", str(self.compose)], environ={}), 2)

    def test_main_backup_via_environment_variables(self) -> None:
        env = {"SBS_COMPOSE_PROJECT": "sbs-uji", "SBS_BACKUP_DIR": str(self.tmp / "env-out")}
        with contextlib.redirect_stdout(io.StringIO()):
            code = b.main(["backup", "--compose-file", str(self.compose)], environ=env)
        self.assertEqual(code, 0)
        self.assertEqual(len(list((self.tmp / "env-out").iterdir())), 1)


if __name__ == "__main__":
    unittest.main()
