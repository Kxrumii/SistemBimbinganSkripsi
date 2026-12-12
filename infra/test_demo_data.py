"""Unit test infra/demo_data.py dengan server API palsu di 127.0.0.1 (tanpa jaringan luar)."""

from __future__ import annotations

import contextlib
import io
import json
import re
import secrets
import sys
import threading
import unittest
from email.parser import BytesParser
from email.policy import default as default_policy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import demo_data as d  # noqa: E402

PASSWORD = "Pw-demo-" + secrets.token_hex(4)
STUDENTS = ("aulia", "mhs8", "mhs9")


class FakeApi:
    """Meniru endpoint yang dipakai demo_data.py beserta aturan CSRF, PDF, dan penyelesaian."""

    def __init__(self) -> None:
        self.theses = {s: {"id": f"thesis-{s}", "status": "ACTIVE", "currentStage": "GUIDANCE_IN_PROGRESS"} for s in STUDENTS}
        self.revisions: dict[str, list[dict]] = {t["id"]: [] for t in self.theses.values()}
        self.notes: dict[str, list[dict]] = {t["id"]: [] for t in self.theses.values()}
        self.sessions: dict[str, str] = {}
        self.uploads: list[tuple[str, bytes, dict[str, str]]] = []
        self.logins = 0
        self.lock = threading.Lock()


def make_handler(api: FakeApi, origin_holder: dict):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args) -> None:  # noqa: D401
            pass

        def send_json(self, status: int, payload: dict, headers: dict[str, str] | None = None) -> None:
            body = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            for key, value in (headers or {}).items():
                self.send_header(key, value)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def ok(self, data, status: int = 200) -> None:
            self.send_json(status, {"success": True, "data": data})

        def fail(self, status: int, code: str) -> None:
            self.send_json(status, {"success": False, "error": {"code": code}})

        def user(self) -> str | None:
            match = re.search(r"sbs_session=([^;]+)", self.headers.get("Cookie", ""))
            return api.sessions.get(match.group(1)) if match else None

        def body(self) -> bytes:
            return self.rfile.read(int(self.headers.get("Content-Length", "0")))

        def do_GET(self) -> None:
            user = self.user()
            if not user:
                return self.fail(401, "UNAUTHENTICATED")
            path = self.path
            if path == "/api/v1/theses":
                if user in api.theses:
                    return self.ok([api.theses[user]])
                return self.ok(list(api.theses.values()))
            match = re.fullmatch(r"/api/v1/theses/([^/]+)(/revisions|/notes)?", path)
            if not match:
                return self.fail(404, "NOT_FOUND")
            thesis_id, sub = match.groups()
            if sub == "/revisions":
                return self.ok(api.revisions[thesis_id])
            if sub == "/notes":
                return self.ok(api.notes[thesis_id])
            return self.ok(next(t for t in api.theses.values() if t["id"] == thesis_id))

        def do_POST(self) -> None:
            raw = self.body()
            if self.headers.get("Origin") != origin_holder["origin"]:
                return self.fail(403, "CSRF_INVALID")
            if self.path == "/api/v1/auth/login":
                data = json.loads(raw)
                if data.get("password") != PASSWORD:
                    return self.fail(401, "INVALID_CREDENTIALS")
                with api.lock:
                    api.logins += 1
                token = secrets.token_hex(8)
                api.sessions[token] = data["email"].split("@")[0]
                return self.send_json(
                    200,
                    {"success": True, "data": {"user": {}, "csrfToken": f"csrf-{token}"}},
                    {"Set-Cookie": f"sbs_session={token}; Path=/; HttpOnly; SameSite=Lax"},
                )
            user = self.user()
            token = re.search(r"sbs_session=([^;]+)", self.headers.get("Cookie", "")).group(1) if user else None
            if not user:
                return self.fail(401, "UNAUTHENTICATED")
            if self.headers.get("X-CSRF-Token") != f"csrf-{token}":
                return self.fail(403, "CSRF_INVALID")
            if self.path == "/api/v1/auth/logout":
                api.sessions.pop(token, None)
                return self.ok({})
            match = re.fullmatch(r"/api/v1/theses/([^/]+)/(revisions|notes|complete)", self.path)
            if not match:
                return self.fail(404, "NOT_FOUND")
            thesis_id, action = match.groups()
            thesis = next(t for t in api.theses.values() if t["id"] == thesis_id)
            if action == "revisions":
                message = BytesParser(policy=default_policy).parsebytes(
                    b"Content-Type: " + self.headers["Content-Type"].encode() + b"\r\n\r\n" + raw
                )
                fields, file_part = {}, None
                for part in message.iter_parts():
                    if part.get_filename():
                        file_part = part
                    else:
                        fields[part.get_param("name", header="content-disposition")] = part.get_content()
                content = file_part.get_payload(decode=True)
                if not content.startswith(b"%PDF-") or b"%%EOF" not in content[-1024:]:
                    return self.fail(400, "VALIDATION_ERROR")
                api.uploads.append((file_part.get_filename(), content, fields))
                version = len(api.revisions[thesis_id]) + 1
                revision = {"id": f"{thesis_id}-v{version}", "versionNumber": version}
                api.revisions[thesis_id].append(revision)
                thesis["currentStage"] = "REVISION_IN_PROGRESS"
                return self.ok(revision, 201)
            data = json.loads(raw)
            if action == "notes":
                api.notes[thesis_id].append({"id": secrets.token_hex(4), "revisionId": data.get("revisionId"), "author": user})
                return self.ok(api.notes[thesis_id][-1], 201)
            if thesis["currentStage"] != "REVISION_IN_PROGRESS":
                return self.fail(409, "INVALID_STATE_TRANSITION")
            thesis.update(status="COMPLETED", currentStage="COMPLETED")
            return self.ok(thesis)

    return Handler


class DemoDataTest(unittest.TestCase):
    def setUp(self) -> None:
        self.api = FakeApi()
        holder: dict = {}
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(self.api, holder))
        self.base_url = f"http://127.0.0.1:{self.server.server_address[1]}"
        holder["origin"] = self.base_url
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()

    def run_main(self, argv: list[str], env: dict[str, str]) -> tuple[int, str]:
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = d.main(argv, env)
        return code, out.getvalue() + err.getvalue()

    def test_make_pdf_has_valid_structure_and_xref_offsets(self) -> None:
        pdf = d.make_pdf("Judul (uji)", ("Baris satu", "Baris \\ dua"))
        self.assertTrue(pdf.startswith(b"%PDF-1.4\n"))
        self.assertTrue(pdf.rstrip().endswith(b"%%EOF"))
        startxref = int(pdf.rsplit(b"startxref\n", 1)[1].split(b"\n", 1)[0])
        self.assertTrue(pdf[startxref:].startswith(b"xref\n"))
        offsets = re.findall(rb"(\d{10}) 00000 n ", pdf)
        self.assertEqual(len(offsets), 5)
        for number, offset in enumerate(offsets, start=1):
            self.assertTrue(pdf[int(offset):].startswith(b"%d 0 obj" % number))
        self.assertIn(b"(Judul \\(uji\\)) Tj", pdf)

    def test_first_run_creates_revisions_note_and_completion(self) -> None:
        code, output = self.run_main(["--base-url", self.base_url], {"SMOKE_PASSWORD": PASSWORD})
        self.assertEqual(code, 0, output)
        self.assertEqual(sorted(name for name, _, _ in self.api.uploads), sorted(plan.file_name for plan in d.REVISIONS))
        for _, content, fields in self.api.uploads:
            self.assertTrue(content.startswith(b"%PDF-"))
            self.assertTrue(fields["summaryOfChanges"])
        aulia_notes = self.api.notes["thesis-aulia"]
        self.assertEqual([(n["author"], n["revisionId"]) for n in aulia_notes], [("fahri", "thesis-aulia-v1")])
        self.assertEqual(self.api.theses["mhs8"]["status"], "COMPLETED")
        self.assertEqual(self.api.theses["aulia"]["status"], "ACTIVE")
        self.assertEqual(self.api.logins, 5)
        self.assertEqual(self.api.sessions, {}, "setiap sesi harus logout")
        self.assertNotIn(PASSWORD, output)
        self.assertIn("Data demo lengkap.", output)

    def test_second_run_skips_everything(self) -> None:
        self.run_main(["--base-url", self.base_url], {"SMOKE_PASSWORD": PASSWORD})
        code, output = self.run_main(["--base-url", self.base_url], {"SMOKE_PASSWORD": PASSWORD})
        self.assertEqual(code, 0, output)
        self.assertEqual(len(self.api.uploads), 3)
        self.assertEqual(len(self.api.notes["thesis-aulia"]), 1)
        self.assertEqual(output.count("LEWATI"), 5)
        self.assertNotIn("DIBUAT", output)

    def test_failure_reports_step_without_secret(self) -> None:
        code, output = self.run_main(["--base-url", self.base_url], {"SMOKE_PASSWORD": "salah-" + PASSWORD})
        self.assertEqual(code, 1)
        self.assertIn("GAGAL   login aulia@seed.example.test: 401", output)
        self.assertNotIn(PASSWORD, output)

    def test_requires_base_url_and_password(self) -> None:
        code, output = self.run_main([], {"SMOKE_PASSWORD": PASSWORD})
        self.assertEqual(code, 2)
        self.assertIn("--base-url", output)
        code, output = self.run_main(["--base-url", self.base_url], {})
        self.assertEqual(code, 2)
        self.assertIn("SMOKE_PASSWORD", output)
        code, _ = self.run_main(["--base-url", self.base_url], {"SMOKE_PASSWORD": PASSWORD, "SMOKE_BASIC_AUTH": "tanpa-titik-dua"})
        self.assertEqual(code, 2)


if __name__ == "__main__":
    unittest.main()
