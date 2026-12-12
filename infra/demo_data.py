#!/usr/bin/env python3
"""Melengkapi data demo SBS-13 lewat API setelah seed, tanpa dependency di luar stdlib.

Seed tidak bisa menulis berkas karena container `migrate` tidak memasang volume upload.
Skrip ini membuat data yang membutuhkan berkas nyata, lewat endpoint yang sama dengan UI:
  1. Aulia, Hana (mhs8), dan Irfan (mhs9) mengunggah PDF sintetis sebagai revisi pertama,
     sehingga tahap skripsi menjadi Revisi Berjalan.
  2. Fahri menulis catatan untuk revisi Aulia.
  3. Fahri, pembimbing Hana, menandai skripsinya selesai (CLR-001).

Bisa dijalankan ulang: mahasiswa yang sudah punya revisi dilewati, catatan revisi dan
penyelesaian hanya dibuat sekali. Setiap run memakai 5 percobaan login dari batas 20 per
15 menit per klien.

Konfigurasi (nilai rahasia tidak pernah dicetak):
  --base-url / DEMO_BASE_URL   wajib, origin aplikasi, mis. http://127.0.0.1:8080
  SMOKE_BASIC_AUTH             "user:password" bila staging dikunci Basic Auth
  SMOKE_PASSWORD               password akun demo hasil seed (SEED_DEMO_PASSWORD)
Dengan --prompt-secrets, nilai yang kosong ditanyakan tanpa ditampilkan.

Exit code: 0 berhasil, 1 ada langkah gagal, 2 konfigurasi tidak valid.
"""

from __future__ import annotations

import argparse
import getpass
import os
import sys
import uuid
from dataclasses import dataclass

from smoke_test import Config, Response, SmokeTest, session_cookie

EMAIL_DOMAIN = "seed.example.test"


@dataclass(frozen=True)
class RevisionPlan:
    student: str
    file_name: str
    summary: str
    title: str
    lines: tuple[str, ...]


REVISIONS = (
    RevisionPlan(
        "aulia",
        "draf-bab-iv-klasifikasi-daun-padi.pdf",
        "Draf BAB IV: hasil pelatihan model CNN dan pengujian pada aplikasi Android.",
        "Draf BAB IV - Hasil dan Pembahasan",
        (
            "4.1 Hasil pelatihan model CNN",
            "4.2 Pengujian akurasi pada data uji",
            "4.3 Pengujian aplikasi Android",
            "Dokumen sintetis untuk demo Sistem Bimbingan Skripsi.",
        ),
    ),
    RevisionPlan(
        "mhs8",
        "naskah-lengkap-monitoring-listrik.pdf",
        "Naskah lengkap BAB I sampai BAB V setelah bimbingan ke-8.",
        "Naskah Lengkap BAB I - BAB V",
        (
            "BAB IV Hasil pengujian akurasi sensor arus",
            "BAB V Kesimpulan dan saran",
            "Dokumen sintetis untuk demo Sistem Bimbingan Skripsi.",
        ),
    ),
    RevisionPlan(
        "mhs9",
        "draf-bab-iv-segmentasi-pelanggan.pdf",
        "Perbaikan BAB IV: interpretasi empat segmen pelanggan.",
        "Draf BAB IV - Segmentasi Pelanggan",
        (
            "4.1 Hasil elbow method",
            "4.2 Profil setiap segmen pelanggan",
            "Dokumen sintetis untuk demo Sistem Bimbingan Skripsi.",
        ),
    ),
)

REVISION_NOTE = (
    "fahri",
    "aulia",
    "Hasil pengujian sudah lengkap. Tambahkan pembahasan confusion matrix per kelas "
    "dan bandingkan dengan penelitian terdahulu sebelum bimbingan berikutnya.",
)
COMPLETION = ("fahri", "mhs8", "Naskah lengkap dan bimbingan minimal 8 sesi terpenuhi.")


class DemoDataError(RuntimeError):
    pass


def make_pdf(title: str, lines: tuple[str, ...]) -> bytes:
    """PDF satu halaman yang valid (header `%PDF-`, xref, trailer `%%EOF`) berisi teks sederhana."""

    def escape(text: str) -> str:
        return text.encode("latin-1", "replace").decode("latin-1").replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    text = ["BT", "/F1 18 Tf", "72 760 Td", f"({escape(title)}) Tj", "/F1 12 Tf"]
    for line in lines:
        text += ["0 -28 Td", f"({escape(line)}) Tj"]
    text.append("ET")
    stream = "\n".join(text).encode("latin-1")

    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % number + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    for offset in offsets:
        out += b"%010d 00000 n \n" % offset
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)
    return bytes(out)


def multipart(fields: dict[str, str], file_field: str, file_name: str, content: bytes, mime: str) -> tuple[bytes, str]:
    boundary = f"sbs-demo-{uuid.uuid4().hex}"
    parts = bytearray()
    for name, value in fields.items():
        parts += f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n'.encode()
        parts += value.encode() + b"\r\n"
    parts += (
        f'--{boundary}\r\nContent-Disposition: form-data; name="{file_field}"; filename="{file_name}"\r\n'
        f"Content-Type: {mime}\r\n\r\n"
    ).encode()
    parts += content + f"\r\n--{boundary}--\r\n".encode()
    return bytes(parts), f"multipart/form-data; boundary={boundary}"


class ApiSession:
    """Sesi login satu akun demo: cookie, token CSRF, dan Origin dikirim di setiap request tulis."""

    def __init__(self, client: SmokeTest, email: str, password: str) -> None:
        self.client = client
        self.email = email
        res = client.request("POST", "/api/v1/auth/login", headers={"Origin": client.origin}, body={"email": email, "password": password})
        data = self._data(res, f"login {email}")
        cookie, _ = session_cookie(res)
        if not cookie:
            raise DemoDataError(f"login {email}: cookie sesi tidak ada")
        self.cookie = cookie
        self.csrf = str(data.get("csrfToken", ""))

    @staticmethod
    def _data(res: Response, action: str):
        payload = res.json() or {}
        if res.status >= 300 or payload.get("success") is not True:
            raise DemoDataError(f"{action}: {res.status} {res.error_code() or ''}".strip())
        return payload.get("data")

    def get(self, path: str):
        return self._data(self.client.request("GET", path, headers={"Cookie": self.cookie}), f"GET {path}")

    def post(self, path: str, body: dict | None = None, raw: tuple[bytes, str] | None = None):
        headers = {"Cookie": self.cookie, "Origin": self.client.origin, "X-CSRF-Token": self.csrf}
        res = self.client.request("POST", path, headers=headers, body=body if raw is None else None, raw=raw)
        return self._data(res, f"POST {path}")

    def logout(self) -> None:
        self.post("/api/v1/auth/logout", body={})


def own_thesis(session: ApiSession) -> dict:
    """Skripsi mahasiswa yang tidak dihentikan: `ACTIVE`, atau `COMPLETED` pada run ulang."""
    theses = [t for t in session.get("/api/v1/theses") or [] if t.get("status") in {"ACTIVE", "COMPLETED"}]
    if len(theses) != 1:
        raise DemoDataError(f"{session.email}: diharapkan satu skripsi aktif atau selesai, ditemukan {len(theses)}")
    return theses[0]


@dataclass
class DemoData:
    client: SmokeTest
    password: str

    def __post_init__(self) -> None:
        self.log: list[str] = []
        self.thesis_ids: dict[str, str] = {}

    def login(self, key: str) -> ApiSession:
        return ApiSession(self.client, f"{key}@{EMAIL_DOMAIN}", self.password)

    def upload_revisions(self) -> None:
        for plan in REVISIONS:
            session = self.login(plan.student)
            try:
                thesis = own_thesis(session)
                self.thesis_ids[plan.student] = thesis["id"]
                existing = session.get(f"/api/v1/theses/{thesis['id']}/revisions") or []
                if existing:
                    self.log.append(f"LEWATI  revisi {plan.student}: sudah ada {len(existing)} versi")
                    continue
                pdf = make_pdf(plan.title, plan.lines)
                body = multipart({"summaryOfChanges": plan.summary}, "file", plan.file_name, pdf, "application/pdf")
                created = session.post(f"/api/v1/theses/{thesis['id']}/revisions", raw=body)
                self.log.append(f"DIBUAT  revisi {plan.student}: versi {created.get('versionNumber')} ({len(pdf)} byte)")
            finally:
                session.logout()

    def write_revision_note(self) -> None:
        lecturer, student, content = REVISION_NOTE
        thesis_id = self.thesis_ids[student]
        session = self.login(lecturer)
        try:
            notes = session.get(f"/api/v1/theses/{thesis_id}/notes") or []
            if any(note.get("revisionId") for note in notes):
                self.log.append(f"LEWATI  catatan revisi {student}: sudah ada")
                return
            revisions = session.get(f"/api/v1/theses/{thesis_id}/revisions") or []
            if not revisions:
                raise DemoDataError(f"catatan revisi {student}: belum ada revisi")
            latest = max(revisions, key=lambda revision: revision.get("versionNumber", 0))
            session.post(f"/api/v1/theses/{thesis_id}/notes", body={"content": content, "revisionId": latest["id"]})
            self.log.append(f"DIBUAT  catatan {lecturer} untuk revisi {student} versi {latest.get('versionNumber')}")
        finally:
            session.logout()

    def complete_thesis(self) -> None:
        lecturer, student, note = COMPLETION
        thesis_id = self.thesis_ids[student]
        session = self.login(lecturer)
        try:
            thesis = session.get(f"/api/v1/theses/{thesis_id}") or {}
            if thesis.get("status") == "COMPLETED":
                self.log.append(f"LEWATI  penyelesaian {student}: sudah selesai")
                return
            session.post(f"/api/v1/theses/{thesis_id}/complete", body={"note": note})
            self.log.append(f"DIBUAT  skripsi {student} ditandai selesai oleh {lecturer}")
        finally:
            session.logout()

    def run(self) -> None:
        self.upload_revisions()
        self.write_revision_note()
        self.complete_thesis()


def main(argv: list[str] | None = None, environ: dict[str, str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--base-url", help="origin aplikasi (atau DEMO_BASE_URL), mis. http://127.0.0.1:8080")
    parser.add_argument("--prompt-secrets", action="store_true", help="tanyakan SMOKE_BASIC_AUTH dan SMOKE_PASSWORD yang kosong")
    parser.add_argument("--ca-file", help=argparse.SUPPRESS)
    args = parser.parse_args(argv)
    env = dict(os.environ) if environ is None else dict(environ)
    if args.prompt_secrets:
        prompts = {
            "SMOKE_BASIC_AUTH": "Basic Auth staging (user:password, kosongkan bila tidak dikunci): ",
            "SMOKE_PASSWORD": "Password akun demo: ",
        }
        for key, prompt in prompts.items():
            if not env.get(key):
                env[key] = getpass.getpass(prompt)

    base_url = (args.base_url or env.get("DEMO_BASE_URL") or "").rstrip("/")
    password = env.get("SMOKE_PASSWORD") or ""
    try:
        if not base_url:
            raise ValueError("--base-url atau DEMO_BASE_URL wajib diisi (skrip ini menulis data)")
        if not password:
            raise ValueError("SMOKE_PASSWORD (password akun demo) wajib diisi")
        basic_auth = env.get("SMOKE_BASIC_AUTH") or None
        if basic_auth and ":" not in basic_auth:
            raise ValueError("SMOKE_BASIC_AUTH harus berformat user:password")
        client = SmokeTest(Config(base_url=base_url, basic_auth=basic_auth, password=password, accounts=[], ca_file=args.ca_file))
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    print(f"Data demo {client.origin}")
    demo = DemoData(client, password)
    try:
        demo.run()
    except (DemoDataError, OSError) as exc:
        for line in demo.log:
            print(line)
        print(f"GAGAL   {exc}", file=sys.stderr)
        return 1
    for line in demo.log:
        print(line)
    print("Data demo lengkap.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
