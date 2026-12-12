#!/usr/bin/env python3
"""Unit tests for .github/scripts/scan_repository_hygiene.py."""

from __future__ import annotations

import contextlib
import io
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import scan_repository_hygiene as h  # noqa: E402

# Pola fiktif; denylist asli tidak pernah ada di repository.
DENYLIST = "# komentar\n\nhost-rahasia\n/home/operator\\b\n"


def email(local: str, domain: str) -> str:
    """Merangkai alamat saat runtime agar file ini sendiri lolos pemindaian email."""
    return f"{local}@{domain}"


class TempRepoTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self._git("init", "-q")

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def _git(self, *args: str) -> None:
        subprocess.run(
            ["git", "-c", "user.name=Test", "-c", "user.email=test@example.test", "-C", str(self.root), *args],
            check=True,
            capture_output=True,
        )

    def write(self, rel_path: str, content: str | bytes) -> None:
        path = self.root / rel_path
        path.parent.mkdir(parents=True, exist_ok=True)
        if isinstance(content, bytes):
            path.write_bytes(content)
        else:
            path.write_text(content, encoding="utf-8")

    def commit(self, message: str = "test") -> None:
        self._git("add", "-A")
        self._git("commit", "-q", "-m", message)

    def run_main(self, *args: str, env: dict[str, str] | None = None) -> tuple[int, str, str]:
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = h.main(["--repo", str(self.root), *args], environ=env if env is not None else {})
        return code, out.getvalue(), err.getvalue()


class DenylistParsingTests(unittest.TestCase):
    def test_ignores_comments_and_blank_lines(self) -> None:
        patterns = h.parse_denylist(DENYLIST)
        self.assertEqual(len(patterns), 2)
        self.assertTrue(patterns[0].search("HOST-RAHASIA"), "pencocokan harus case-insensitive")

    def test_invalid_regex_reports_index_without_pattern(self) -> None:
        with self.assertRaises(h.ConfigError) as ctx:
            h.parse_denylist("valid\nrahasia([\n")
        self.assertIn("#2", str(ctx.exception))
        self.assertNotIn("rahasia", str(ctx.exception))

    def test_empty_denylist_is_none(self) -> None:
        self.assertIsNone(h.load_denylist(None, {}))
        self.assertIsNone(h.load_denylist(None, {h.DENYLIST_ENV: "# hanya komentar\n"}))


class EmailTests(unittest.TestCase):
    def test_allows_synthetic_domains_and_login_placeholder(self) -> None:
        for address in ("admin@seed.example.test", "a@unit.test", "a@example.com", "EMAIL@kampus.ac.id"):
            self.assertTrue(h.is_allowed_email(address), address)

    def test_rejects_real_looking_domains(self) -> None:
        for address in (email("mahasiswa", "gmail.com"), email("dosen", "kampus.ac.id"), email("x", "notexample.com"), email("x", "test.ac.id")):
            self.assertFalse(h.is_allowed_email(address), address)

    def test_ignores_package_versions(self) -> None:
        self.assertEqual(h.scan_line('"react@18.3.1", "@types/node"', "f:1", None), [])


class ScanTests(TempRepoTestCase):
    def test_clean_repository_passes(self) -> None:
        self.write("README.md", "Login demo: admin@seed.example.test\n")
        self.write(".env.example", "JWT_SECRET=GANTI\n")
        self.commit()
        code, out, _ = self.run_main(env={h.DENYLIST_ENV: DENYLIST})
        self.assertEqual(code, 0)
        self.assertIn("2 pola", out)

    def test_missing_denylist_fails_unless_allowed(self) -> None:
        self.write("README.md", "ok\n")
        self.commit()
        code, _, err = self.run_main()
        self.assertEqual(code, 2)
        self.assertIn(h.DENYLIST_ENV, err)
        code, out, _ = self.run_main("--allow-missing-denylist")
        self.assertEqual(code, 0)
        self.assertIn("DILEWATI", out)

    def test_reports_tracked_env_file_email_and_host_without_leaking(self) -> None:
        self.write("server/.env", "X=1\n")
        self.write("docs/a.md", f"Hubungi {email('budi.santoso', 'gmail.com')}\nssh host-rahasia\n")
        self.write("logo.png", b"\x89PNG\0host-rahasia")
        self.commit()
        code, out, _ = self.run_main(env={h.DENYLIST_ENV: DENYLIST})
        self.assertEqual(code, 1)
        self.assertIn("[env-file] server/.env", out)
        self.assertIn("[email] docs/a.md:1: email non-sintetis ***@gmail.com", out)
        self.assertIn("[host-identity] docs/a.md:2: cocok dengan pola denylist #1", out)
        self.assertNotIn("budi.santoso", out)
        self.assertNotIn("rahasia", out)
        self.assertNotIn("logo.png", out, "file biner dilewati")

    def test_history_finds_removed_content(self) -> None:
        self.write("deploy.md", "cd /home/operator/apps\n")
        self.write(".env.production", "X=1\n")
        self.commit("bocor")
        self._git("rm", "-q", "deploy.md", ".env.production")
        self.write("deploy.md", "cd ~/apps\n")
        self.commit("perbaiki")

        code, _, _ = self.run_main(env={h.DENYLIST_ENV: DENYLIST})
        self.assertEqual(code, 0, "HEAD sudah bersih")

        code, out, _ = self.run_main("--history", env={h.DENYLIST_ENV: DENYLIST})
        self.assertEqual(code, 1)
        self.assertIn("deploy.md: cocok dengan pola denylist #2", out)
        self.assertIn(".env.production: file .env pernah di-commit", out)
        self.assertNotIn("operator", out)

    def test_denylist_file_option(self) -> None:
        self.write("a.md", "host-rahasia\n")
        self.commit()
        deny = self.root.parent / f"{self.root.name}-denylist.txt"
        deny.write_text(DENYLIST, encoding="utf-8")
        try:
            code, out, _ = self.run_main("--denylist-file", str(deny))
        finally:
            deny.unlink()
        self.assertEqual(code, 1)
        self.assertIn("pola denylist #1", out)


if __name__ == "__main__":
    unittest.main()
