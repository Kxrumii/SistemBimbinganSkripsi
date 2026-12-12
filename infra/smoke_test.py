#!/usr/bin/env python3
"""Smoke test deployment SBS-14 lewat domain (atau URL lain) tanpa dependency di luar stdlib.

Pemeriksaan: TLS dan masa berlaku sertifikat, redirect HTTP ke HTTPS, status kunci
staging (Basic Auth), healthcheck Nginx, SPA dan deep link, header keamanan, health API,
penolakan request tanpa sesi dan tanpa Origin, serta login/me/logout per role.

Konfigurasi lewat environment (nilai rahasia tidak pernah dicetak):
  SMOKE_BASE_URL    default https://sbs.kxrumii.my.id
  SMOKE_BASIC_AUTH  "user:password" bila staging masih dikunci Basic Auth
  SMOKE_PASSWORD    password akun demo hasil seed; tanpa ini pemeriksaan login dilewati
  SMOKE_ACCOUNTS    default admin/dosen1/mhs1 @seed.example.test (format email:ROLE,...)

Dengan --prompt-secrets, SMOKE_BASIC_AUTH dan SMOKE_PASSWORD yang kosong ditanyakan
tanpa ditampilkan di layar dan tanpa tersimpan di history shell.

Setiap run memakai 1 + jumlah akun percobaan login dari batas 20 per 15 menit per klien.
Exit code: 0 tanpa FAIL, 1 ada FAIL, 2 konfigurasi tidak valid.
"""

from __future__ import annotations

import argparse
import base64
import getpass
import json
import os
import socket
import ssl
import sys
from dataclasses import dataclass, field
from datetime import datetime, timezone
from http.client import HTTPConnection, HTTPSConnection
from urllib.parse import urlsplit

DEFAULT_BASE_URL = "https://sbs.kxrumii.my.id"
DEFAULT_ACCOUNTS = "admin@seed.example.test:ADMIN,dosen1@seed.example.test:DOSEN,mhs1@seed.example.test:MAHASISWA"
COOKIE_NAME = "sbs_session"
CERT_MIN_DAYS = 7
TIMEOUT = 15


@dataclass
class Response:
    status: int
    headers: list[tuple[str, str]]
    body: bytes

    def header(self, name: str) -> str | None:
        values = self.headers_all(name)
        return values[0] if values else None

    def headers_all(self, name: str) -> list[str]:
        return [v for k, v in self.headers if k.lower() == name.lower()]

    def json(self) -> dict | None:
        try:
            data = json.loads(self.body)
        except ValueError:
            return None
        return data if isinstance(data, dict) else None

    def error_code(self) -> str | None:
        data = self.json() or {}
        error = data.get("error")
        return error.get("code") if isinstance(error, dict) else None


@dataclass
class Result:
    status: str  # PASS, FAIL, SKIP
    name: str
    detail: str


@dataclass
class Config:
    base_url: str
    basic_auth: str | None
    password: str | None
    accounts: list[tuple[str, str]]
    ca_file: str | None = None


def parse_accounts(raw: str) -> list[tuple[str, str]]:
    accounts = []
    for item in raw.split(","):
        email, sep, role = item.strip().rpartition(":")
        if not sep or not email or role not in {"ADMIN", "DOSEN", "MAHASISWA"}:
            raise ValueError("SMOKE_ACCOUNTS harus berformat email:ROLE dipisah koma (ROLE = ADMIN/DOSEN/MAHASISWA)")
        accounts.append((email, role))
    return accounts


def session_cookie(response: Response) -> tuple[str | None, set[str]]:
    """Mengembalikan pasangan nama=nilai cookie sesi dan atribut-atributnya (huruf kecil)."""
    for raw in response.headers_all("Set-Cookie"):
        parts = [p.strip() for p in raw.split(";")]
        if parts and parts[0].startswith(f"{COOKIE_NAME}="):
            return parts[0], {p.split("=", 1)[0].lower() + ("=" + p.split("=", 1)[1].lower() if "=" in p else "") for p in parts[1:]}
    return None, set()


@dataclass
class SmokeTest:
    config: Config
    results: list[Result] = field(default_factory=list)
    locked: bool = False
    locked_reason: str = "staging terkunci Basic Auth; set SMOKE_BASIC_AUTH"

    def __post_init__(self) -> None:
        parts = urlsplit(self.config.base_url)
        if parts.scheme not in {"http", "https"} or not parts.hostname or parts.path not in {"", "/"}:
            raise ValueError("SMOKE_BASE_URL harus berupa origin http(s) tanpa path, mis. https://sbs.example.test")
        self.scheme = parts.scheme
        self.host = parts.hostname
        self.port = parts.port or (443 if self.scheme == "https" else 80)
        self.origin = f"{self.scheme}://{parts.netloc}"
        self.context = ssl.create_default_context(cafile=self.config.ca_file)

    # --- HTTP -----------------------------------------------------------------

    def request(
        self,
        method: str,
        path: str,
        *,
        headers: dict[str, str] | None = None,
        body: dict | None = None,
        raw: tuple[bytes, str] | None = None,
        scheme: str | None = None,
        auth: bool = True,
    ) -> Response:
        """`body` dikirim sebagai JSON; `raw` = (payload, content type) untuk body lain, mis. multipart."""
        scheme = scheme or self.scheme
        port = self.port if scheme == self.scheme else (443 if scheme == "https" else 80)
        if scheme == "https":
            conn: HTTPConnection = HTTPSConnection(self.host, port, context=self.context, timeout=TIMEOUT)
        else:
            conn = HTTPConnection(self.host, port, timeout=TIMEOUT)
        send_headers = {"User-Agent": "sbs-smoke-test", "Accept": "application/json, text/html"}
        if auth and self.config.basic_auth:
            token = base64.b64encode(self.config.basic_auth.encode()).decode()
            send_headers["Authorization"] = f"Basic {token}"
        payload = None
        if body is not None:
            payload = json.dumps(body).encode()
            send_headers["Content-Type"] = "application/json"
        elif raw is not None:
            payload, send_headers["Content-Type"] = raw
        send_headers.update(headers or {})
        try:
            conn.request(method, path, body=payload, headers=send_headers)
            raw = conn.getresponse()
            return Response(raw.status, raw.getheaders(), raw.read())
        finally:
            conn.close()

    def record(self, status: str, name: str, detail: str) -> None:
        self.results.append(Result(status, name, detail))

    def check(self, name: str, fn) -> None:
        if self.locked:
            self.record("SKIP", name, self.locked_reason)
            return
        try:
            ok, detail = fn()
        except ssl.SSLCertVerificationError as exc:
            ok, detail = False, f"sertifikat TLS tidak valid ({exc.verify_message})"
        except (OSError, ssl.SSLError) as exc:
            ok, detail = False, f"koneksi gagal ({type(exc).__name__}: {exc})"
        self.record("PASS" if ok else "FAIL", name, detail)

    # --- Pemeriksaan ----------------------------------------------------------

    def check_tls(self) -> tuple[bool, str]:
        with socket.create_connection((self.host, self.port), timeout=TIMEOUT) as sock:
            with self.context.wrap_socket(sock, server_hostname=self.host) as tls:
                cert = tls.getpeercert() or {}
                version = tls.version()
        expires = datetime.fromtimestamp(ssl.cert_time_to_seconds(cert["notAfter"]), tz=timezone.utc)
        days = (expires - datetime.now(timezone.utc)).days
        issuer = dict(item[0] for item in cert.get("issuer", ())).get("organizationName", "?")
        detail = f"{version}, penerbit {issuer}, berlaku sampai {expires:%Y-%m-%d} ({days} hari)"
        return days >= CERT_MIN_DAYS, detail

    def check_https_redirect(self) -> tuple[bool, str]:
        res = self.request("GET", "/", scheme="http", auth=False)
        location = res.header("Location") or ""
        ok = res.status in {301, 302, 307, 308} and location.startswith("https://")
        return ok, f"http:// -> {res.status}" + (f" ke {location}" if location else " tanpa redirect ke HTTPS")

    def check_access(self) -> None:
        try:
            res = self.request("GET", "/", auth=False)
        except (OSError, ssl.SSLError) as exc:
            self.record("FAIL", "akses-staging", f"koneksi gagal ({type(exc).__name__})")
            self.locked = True
            return
        challenge = res.header("WWW-Authenticate") or ""
        if res.status == 401 and challenge.lower().startswith("basic"):
            if self.config.basic_auth:
                try:
                    with_auth = self.request("GET", "/")
                except (OSError, ssl.SSLError) as exc:
                    self.record("FAIL", "akses-staging", f"koneksi gagal ({type(exc).__name__})")
                    self.locked = True
                    return
                if with_auth.status == 401:
                    self.record(
                        "FAIL",
                        "akses-staging",
                        "kredensial Basic Auth ditolak (401); periksa format user:password tanpa spasi",
                    )
                    self.locked = True
                    self.locked_reason = "kredensial Basic Auth ditolak"
                    return
                self.record("PASS", "akses-staging", "terkunci Basic Auth (tanpa kredensial -> 401); kredensial diterima")
            else:
                self.record("PASS", "akses-staging", "terkunci Basic Auth (tanpa kredensial -> 401)")
                self.locked = True
        else:
            self.record("PASS", "akses-staging", f"publik tanpa Basic Auth ({res.status})")

    def check_healthz(self) -> tuple[bool, str]:
        res = self.request("GET", "/healthz")
        return res.status == 200 and res.body.strip() == b"ok", f"{res.status} {res.body.strip()[:20].decode(errors='replace')}"

    def check_spa(self, path: str) -> tuple[bool, str]:
        res = self.request("GET", path)
        html = "text/html" in (res.header("Content-Type") or "") and b'id="root"' in res.body
        return res.status == 200 and html, f"{res.status}, {'HTML SPA' if html else 'bukan HTML SPA'}"

    def check_security_headers(self) -> tuple[bool, str]:
        res = self.request("GET", "/")
        expected = {
            "Content-Security-Policy": lambda v: "script-src 'self'" in v,
            "X-Content-Type-Options": lambda v: v.lower() == "nosniff",
            "X-Frame-Options": lambda v: bool(v),
            "Referrer-Policy": lambda v: bool(v),
        }
        missing = [name for name, valid in expected.items() if not valid(res.header(name) or "")]
        return not missing, "lengkap" if not missing else "tidak ada/tidak sesuai: " + ", ".join(missing)

    def check_api_health(self) -> tuple[bool, str]:
        res = self.request("GET", "/api/v1/health")
        data = res.json() or {}
        ok = res.status == 200 and data.get("success") is True and (data.get("data") or {}).get("status") == "ok"
        leak = any(marker in res.body.lower() for marker in (b"postgres", b"database_url", b"jwt_secret"))
        return ok and not leak, f"{res.status}, success={data.get('success')}" + (", MEMUAT DETAIL INTERNAL" if leak else "")

    def check_unauthenticated(self) -> tuple[bool, str]:
        res = self.request("GET", "/api/v1/auth/me")
        return res.status == 401 and res.error_code() == "UNAUTHENTICATED", f"{res.status} {res.error_code()}"

    def check_login_without_origin(self) -> tuple[bool, str]:
        res = self.request("POST", "/api/v1/auth/login", body={})
        return res.status == 403 and res.error_code() == "CSRF_INVALID", f"{res.status} {res.error_code()}"

    def check_login_flow(self, email: str, role: str) -> tuple[bool, str]:
        origin = {"Origin": self.origin}
        res = self.request("POST", "/api/v1/auth/login", headers=origin, body={"email": email, "password": self.config.password})
        if res.status != 200:
            return False, f"login {res.status} {res.error_code()}"
        data = (res.json() or {}).get("data") or {}
        got_role = (data.get("user") or {}).get("role")
        cookie, attrs = session_cookie(res)
        problems = []
        if got_role != role:
            problems.append(f"role {got_role}")
        if not cookie:
            problems.append("cookie sesi tidak ada")
        required = {"httponly", "samesite=lax"} | ({"secure"} if self.scheme == "https" else set())
        problems += [f"cookie tanpa {a}" for a in sorted(required - attrs)]
        if "passwordhash" in res.body.lower().decode(errors="replace"):
            problems.append("response memuat passwordHash")
        if problems or not cookie:
            return False, "; ".join(problems)

        session = {"Cookie": cookie}
        me = self.request("GET", "/api/v1/auth/me", headers=session)
        me_role = (((me.json() or {}).get("data") or {}).get("user") or {}).get("role")
        logout = self.request(
            "POST",
            "/api/v1/auth/logout",
            headers={**session, **origin, "X-CSRF-Token": str(data.get("csrfToken", ""))},
            body={},
        )
        replay = self.request("GET", "/api/v1/auth/me", headers=session)
        ok = me.status == 200 and me_role == role and logout.status == 200 and replay.status == 401
        flags = " ".join(sorted(a for a in attrs if a in required))
        return ok, f"login 200 ({flags}), /me {me.status} {me_role}, logout {logout.status}, replay {replay.status}"

    # --- Runner ---------------------------------------------------------------

    def run(self) -> list[Result]:
        if self.scheme == "https":
            self.check("tls", self.check_tls)
            self.check("redirect-https", self.check_https_redirect)
        else:
            self.record("SKIP", "tls", "base URL bukan https")
            self.record("SKIP", "redirect-https", "base URL bukan https")
        self.check_access()
        self.check("healthz", self.check_healthz)
        self.check("spa", lambda: self.check_spa("/"))
        self.check("spa-deep-link", lambda: self.check_spa("/app/dashboard"))
        self.check("header-keamanan", self.check_security_headers)
        self.check("api-health", self.check_api_health)
        self.check("api-tanpa-sesi", self.check_unauthenticated)
        self.check("login-tanpa-origin", self.check_login_without_origin)
        for email, role in self.config.accounts:
            name = f"login-{role.lower()}"
            if not self.config.password and not self.locked:
                self.record("SKIP", name, "SMOKE_PASSWORD tidak diisi")
            else:
                self.check(name, lambda e=email, r=role: self.check_login_flow(e, r))
        return self.results


def main(argv: list[str] | None = None, environ: dict[str, str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--base-url", help=f"override SMOKE_BASE_URL (default {DEFAULT_BASE_URL})")
    parser.add_argument(
        "--prompt-secrets",
        action="store_true",
        help="tanyakan SMOKE_BASIC_AUTH dan SMOKE_PASSWORD yang belum diisi tanpa menampilkannya",
    )
    parser.add_argument("--ca-file", help=argparse.SUPPRESS)  # untuk test dengan sertifikat lokal
    args = parser.parse_args(argv)
    env = dict(os.environ) if environ is None else dict(environ)
    if args.prompt_secrets:
        prompts = {
            "SMOKE_BASIC_AUTH": "Basic Auth staging (user:password, kosongkan bila tidak dikunci): ",
            "SMOKE_PASSWORD": "Password akun demo (kosongkan untuk melewati login): ",
        }
        for key, prompt in prompts.items():
            if not env.get(key):
                env[key] = getpass.getpass(prompt)

    try:
        config = Config(
            base_url=(args.base_url or env.get("SMOKE_BASE_URL") or DEFAULT_BASE_URL).rstrip("/"),
            basic_auth=env.get("SMOKE_BASIC_AUTH") or None,
            password=env.get("SMOKE_PASSWORD") or None,
            accounts=parse_accounts(env.get("SMOKE_ACCOUNTS") or DEFAULT_ACCOUNTS),
            ca_file=args.ca_file,
        )
        if config.basic_auth and ":" not in config.basic_auth:
            raise ValueError("SMOKE_BASIC_AUTH harus berformat user:password")
        smoke = SmokeTest(config)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    started = datetime.now(timezone.utc)
    print(f"Smoke test {smoke.origin} — {started:%Y-%m-%d %H:%M:%S} UTC")
    results = smoke.run()
    width = max(len(r.name) for r in results)
    for r in results:
        print(f"{r.status:<4}  {r.name:<{width}}  {r.detail}")
    counts = {s: sum(1 for r in results if r.status == s) for s in ("PASS", "FAIL", "SKIP")}
    print(f"Ringkasan: {counts['PASS']} PASS, {counts['FAIL']} FAIL, {counts['SKIP']} SKIP")
    return 1 if counts["FAIL"] else 0


if __name__ == "__main__":
    sys.exit(main())
