import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { assertConstraintViolation, newPrismaClient, TestDataFactory } from './helpers.js';

const prisma = newPrismaClient();
const factory = new TestDataFactory(prisma);

after(async () => {
  await factory.cleanup();
  await prisma.$disconnect();
});

describe('TitleSubmission: satu pengajuan aktif per mahasiswa (ADR-006)', () => {
  it('menolak pengajuan aktif kedua untuk mahasiswa yang sama', async () => {
    const student = await factory.createUser('MAHASISWA');
    await prisma.titleSubmission.create({ data: { studentId: student.id, title: 'Judul pertama', status: 'DRAFT' } });

    for (const status of ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'] as const) {
      await assertConstraintViolation(
        prisma.titleSubmission.create({ data: { studentId: student.id, title: `Judul ${status}`, status } }),
        'TitleSubmission_one_active_per_student',
      );
    }
  });

  it('mengizinkan pengajuan baru setelah pengajuan lama ditolak atau ditarik, tanpa menghapus riwayat', async () => {
    const student = await factory.createUser('MAHASISWA');
    const first = await prisma.titleSubmission.create({
      data: { studentId: student.id, title: 'Judul yang ditolak', status: 'SUBMITTED', submittedAt: new Date() },
    });
    await prisma.titleSubmission.update({ where: { id: first.id }, data: { status: 'REJECTED' } });

    const second = await prisma.titleSubmission.create({
      data: { studentId: student.id, title: 'Judul yang ditarik', status: 'SUBMITTED', submittedAt: new Date() },
    });
    await prisma.titleSubmission.update({ where: { id: second.id }, data: { status: 'WITHDRAWN' } });

    await prisma.titleSubmission.create({ data: { studentId: student.id, title: 'Judul ketiga', status: 'DRAFT' } });

    const history = await prisma.titleSubmission.findMany({ where: { studentId: student.id } });
    assert.equal(history.length, 3);
  });

  it('hanya satu dari dua pengajuan aktif yang dikirim bersamaan yang berhasil', async () => {
    const student = await factory.createUser('MAHASISWA');
    const results = await Promise.allSettled([
      prisma.titleSubmission.create({ data: { studentId: student.id, title: 'Bersamaan A', status: 'SUBMITTED' } }),
      prisma.titleSubmission.create({ data: { studentId: student.id, title: 'Bersamaan B', status: 'SUBMITTED' } }),
    ]);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter((result) => result.status === 'rejected').length, 1);
  });
});

describe('Thesis: satu pengajuan menghasilkan satu Thesis', () => {
  it('menolak Thesis kedua dari pengajuan yang sama', async () => {
    const { student, submission } = await factory.createThesis();
    await assertConstraintViolation(
      prisma.thesis.create({
        data: {
          sourceSubmissionId: submission.id,
          studentId: student.id,
          title: submission.title,
          currentStage: 'TITLE_APPROVED',
          status: 'ACTIVE',
        },
      }),
      'Thesis_sourceSubmissionId_key',
    );
  });

  it('mencatat keputusan pengajuan sebagai riwayat terpisah', async () => {
    const admin = await factory.createUser('ADMIN');
    const { submission } = await factory.createThesis();
    await prisma.submissionDecision.create({
      data: { submissionId: submission.id, actorId: admin.id, decision: 'APPROVED', note: 'Disetujui' },
    });
    const decisions = await prisma.submissionDecision.findMany({ where: { submissionId: submission.id } });
    assert.equal(decisions.length, 1);
    assert.equal(decisions[0]?.decision, 'APPROVED');
  });
});
