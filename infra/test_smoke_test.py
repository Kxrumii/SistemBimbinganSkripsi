#!/usr/bin/env python3
"""Unit tests for infra/smoke_test.py memakai server HTTP palsu di dalam proses."""

from __future__ import annotations

import base64
import contextlib
import io
import json
import secrets
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import smoke_test as s  # noqa: E402

PASSWORD = "Pw-uji-" + secrets.token_hex(4)
BASIC = "a4:basic-" + secrets.token_hex(4)
ROLES = {"admin@seed.example.test": "ADMIN", "dosen1@seed.example.test": "DOSEN", "mhs1@seed.example.test": "MAHASISWA"}
HTML = b'<!doctype html><html><body><div id="root"></div></body></html>'


class FakeApp:
    """Meniru Nginx container web + API SBS secukupnya untuk smoke test."""

    def __init__(self, *, basic_auth: str | None = None, csp: bool = True, httponly: bool = True) -> None:
        self.basic_auth, self.csp, self.httponly = basic_auth, csp, httponly
        self.sessions: dict[str, str] = {}
        app = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args) -> None:  # senyapkan log server uji
                pass

            def send(self, status: int, body: bytes, ctype: str = "application/json", extra: list[tuple[str, str]] = ()) -> None:
                self.send_response(status)
                self.send_header("Content-Type", ctype)
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("X-Frame-Options", "SAMEORIGIN")
                self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
                if app.csp:
                    self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'")
                for k, v in extra:
                    self.send_header(k, v)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def err(self, status: int, code: str) -> None:
                self.send(status, json.dumps({"success": False, "error": {"code": code}}).encode())

            def ok(self, data) -> None:
                self.send(200, json.dumps({"success": True, "data": data}).encode())

            def session(self) -> str | None:
                cookie = self.headers.get("Cookie", "")
                token = cookie.removeprefix(f"{s.COOKIE_NAME}=") if cookie.startswith(f"{s.COOKIE_NAME}=") else ""
                return app.sessions.get(token) and token

            def authorized(self) -> bool:
                if not app.basic_auth:
                    return True
                expected = "Basic " + base64.b64encode(app.basic_auth.encode()).decode()
                if self.headers.get("Authorization") == expected:
                    return True
                self.send(401, b"", "text/html", [("WWW-Authenticate", 'Basic realm="uji"')])
                return False

            def do_GET(self) -> None:
                if not self.authorized():
                    return
                if self.path == "/healthz":
                    self.send(200, b"ok\n", "text/plain")
                elif self.path in {"/", "/app/dashboard"}:
                    self.send(200, HTML, "text/html")
                elif self.path == "/api/v1/health":
                    self.ok({"status": "ok", "service": "sbs-api"})
                elif self.path == "/api/v1/auth/me":
                    token = self.session()
                    if not token:
                        return self.err(401, "UNAUTHENTICATED")
                    self.ok({"user": {"role": app.sessions[token]}, "csrfToken": "c" + token})
                else:
                    self.err(404, "NOT_FOUND")

            def do_POST(self) -> None:
                if not self.authorized():
                    return
                body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
                if self.headers.get("Origin") is None:
                    return self.err(403, "CSRF_INVALID")
                if self.path == "/api/v1/auth/login":
                    role = ROLES.get(body.get("email"))
                    if not role or body.get("password") != PASSWORD:
                        return self.err(401, "INVALID_CREDENTIALS")
                    token = secrets.token_hex(8)
                    app.sessions[token] = role
                    flags = "; HttpOnly" if app.httponly else ""
                    self.send(
                        200,
                        json.dumps({"success": True, "data": {"user": {"role": role}, "csrfToken": "c" + token}}).encode(),
                        extra=[("Set-Cookie", f"{s.COOKIE_NAME}={token}; Max-Age=60; Path=/{flags}; SameSite=Lax")],
                    )
                elif self.path == "/api/v1/auth/logout":
                    token = self.session()
                    if not token or self.headers.get("X-CSRF-Token") != "c" + token:
                        return self.err(403, "CSRF_INVALID")
                    del app.sessions[token]
                    self.ok(None)
                else:
                    self.err(404, "NOT_FOUND")

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()


def run(app: FakeApp, env: dict[str, str]) -> tuple[int, str]:
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        code = s.main(["--base-url", app.url], environ=env)
    return code, out.getvalue()


def status_of(output: str, name: str) -> str:
    for line in output.splitlines():
        parts = line.split()
        if len(parts) >= 2 and parts[1] == name:
            return parts[0]
    raise AssertionError(f"pemeriksaan {name} tidak ada di output")


class SmokeTestCase(unittest.TestCase):
    def make_app(self, **kwargs) -> FakeApp:
        app = FakeApp(**kwargs)
        self.addCleanup(app.close)
        return app

    def test_full_flow_passes_without_leaking_secrets(self) -> None:
        app = self.make_app()
        code, out = run(app, {"SMOKE_PASSWORD": PASSWORD})
        self.assertEqual(code, 0, out)
        self.assertIn("0 FAIL", out)
        for name in ("healthz", "spa-deep-link", "header-keamanan", "login-admin", "login-dosen", "login-mahasiswa"):
            self.assertEqual(status_of(out, name), "PASS", name)
        self.assertEqual(status_of(out, "tls"), "SKIP")
        self.assertNotIn(PASSWORD, out)
        self.assertEqual(app.sessions, {}, "semua sesi di-logout")

    def test_locked_staging_without_credentials_skips_remaining_checks(self) -> None:
        app = self.make_app(basic_auth=BASIC)
        code, out = run(app, {"SMOKE_PASSWORD": PASSWORD})
        self.assertEqual(code, 0, out)
        self.assertIn("terkunci Basic Auth", out)
        self.assertEqual(status_of(out, "healthz"), "SKIP")
        self.assertEqual(status_of(out, "login-admin"), "SKIP")

    def test_locked_staging_with_credentials_runs_all_checks(self) -> None:
        app = self.make_app(basic_auth=BASIC)
        code, out = run(app, {"SMOKE_PASSWORD": PASSWORD, "SMOKE_BASIC_AUTH": BASIC})
        self.assertEqual(code, 0, out)
        self.assertEqual(status_of(out, "login-mahasiswa"), "PASS")
        self.assertNotIn(BASIC.split(":")[1], out)

    def test_locked_staging_with_wrong_credentials_fails_clearly(self) -> None:
        app = self.make_app(basic_auth=BASIC)
        wrong = BASIC.split(":")[0] + ":salah"
        code, out = run(app, {"SMOKE_PASSWORD": PASSWORD, "SMOKE_BASIC_AUTH": wrong})
        self.assertEqual(code, 1, out)
        self.assertEqual(status_of(out, "akses-staging"), "FAIL")
        self.assertIn("kredensial Basic Auth ditolak", out)
        for name in ("healthz", "api-health", "login-admin"):
            self.assertEqual(status_of(out, name), "SKIP", name)
        self.assertIn("1 FAIL", out)
        self.assertNotIn(wrong, out)

    def test_missing_csp_fails(self) -> None:
        code, out = run(self.make_app(csp=False), {})
        self.assertEqual(code, 1)
        self.assertEqual(status_of(out, "header-keamanan"), "FAIL")
        self.assertIn("Content-Security-Policy", out)
        self.assertEqual(status_of(out, "login-admin"), "SKIP", "tanpa SMOKE_PASSWORD")

    def test_cookie_without_httponly_fails(self) -> None:
        code, out = run(self.make_app(httponly=False), {"SMOKE_PASSWORD": PASSWORD})
        self.assertEqual(code, 1)
        self.assertEqual(status_of(out, "login-admin"), "FAIL")
        self.assertIn("cookie tanpa httponly", out)

    def test_wrong_password_fails(self) -> None:
        code, out = run(self.make_app(), {"SMOKE_PASSWORD": "salah"})
        self.assertEqual(code, 1)
        self.assertIn("login 401 INVALID_CREDENTIALS", out)

    def test_invalid_configuration_exits_2(self) -> None:
        for argv, env in (
            (["--base-url", "https://sbs.example.test/app"], {}),
            (["--base-url", "ftp://sbs.example.test"], {}),
            ([], {"SMOKE_ACCOUNTS": "admin@seed.example.test:ROOT"}),
            ([], {"SMOKE_BASIC_AUTH": "tanpa-titik-dua"}),
        ):
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(s.main(argv, environ=env), 2, (argv, env))

    def test_prompt_secrets_asks_only_for_missing_values(self) -> None:
        app = self.make_app(basic_auth=BASIC)
        asked: list[str] = []

        def fake_getpass(prompt: str) -> str:
            asked.append(prompt)
            return BASIC

        original = s.getpass.getpass
        s.getpass.getpass = fake_getpass
        try:
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                code = s.main(["--base-url", app.url, "--prompt-secrets"], environ={"SMOKE_PASSWORD": PASSWORD})
        finally:
            s.getpass.getpass = original
        self.assertEqual(code, 0, out.getvalue())
        self.assertEqual(len(asked), 1, "hanya SMOKE_BASIC_AUTH yang ditanyakan")
        self.assertEqual(status_of(out.getvalue(), "login-admin"), "PASS")

    def test_session_cookie_parsing(self) -> None:
        res = s.Response(200, [("Set-Cookie", "other=1"), ("Set-Cookie", "sbs_session=abc; Path=/; HttpOnly; Secure; SameSite=Lax")], b"")
        cookie, attrs = s.session_cookie(res)
        self.assertEqual(cookie, "sbs_session=abc")
        self.assertTrue({"httponly", "secure", "samesite=lax"} <= attrs)


if __name__ == "__main__":
    unittest.main()
