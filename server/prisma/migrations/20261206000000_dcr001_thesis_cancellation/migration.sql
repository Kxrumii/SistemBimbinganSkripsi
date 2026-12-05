-- DCR-001 / ADR-019: penghentian skripsi dan satu skripsi ACTIVE/COMPLETED per mahasiswa.
-- Migration baseline v1.0 tidak diubah.

-- AlterEnum
-- Nilai baru tidak dipakai di migration ini, sehingga aman berjalan dalam satu transaksi (PostgreSQL >= 12).
ALTER TYPE "ThesisStatus" ADD VALUE 'CANCELLED';

-- CreateIndex
CREATE UNIQUE INDEX "Thesis_one_open_per_student" ON "Thesis"("studentId") WHERE (status = ANY (ARRAY['ACTIVE'::"ThesisStatus", 'COMPLETED'::"ThesisStatus"]));

-- AlterCheckConstraint: allowlist sourceEvent (CLR-006) ditambah THESIS_CANCELLED.
ALTER TABLE "ThesisStageHistory" DROP CONSTRAINT "ThesisStageHistory_sourceEvent_allowed";
ALTER TABLE "ThesisStageHistory"
  ADD CONSTRAINT "ThesisStageHistory_sourceEvent_allowed"
  CHECK ("sourceEvent" IN ('TITLE_APPROVED', 'SUPERVISOR_ASSIGNED', 'FIRST_GUIDANCE_COMPLETED', 'FIRST_REVISION_UPLOADED', 'THESIS_COMPLETED', 'THESIS_CANCELLED'));
