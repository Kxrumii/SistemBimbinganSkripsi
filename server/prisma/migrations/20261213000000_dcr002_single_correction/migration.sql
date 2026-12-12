-- DCR-002 / ADR-023: satu catatan dosen dikoreksi paling banyak sekali.
-- Ralat berikutnya dibuat atas koreksinya, sehingga koreksi membentuk rantai A -> B -> C.
-- NULL tidak dianggap sama oleh PostgreSQL, jadi catatan biasa tetap bebas.

-- CreateIndex
CREATE UNIQUE INDEX "LecturerNote_correctsNoteId_key" ON "LecturerNote"("correctsNoteId");
