import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { assertConstraintViolation, newPrismaClient, TestDataFactory } from './helpers.js';

const prisma = newPrismaClient();
const factory = new TestDataFactory(prisma);

after(async () => {
  await factory.cleanup();
  await prisma.$disconnect();
});

describe('SupervisorAssignment: satu pembimbing utama aktif per Thesis (ADR-007)', () => {
  it('menolak assignment aktif kedua pada Thesis yang sama', async () => {
    const admin = await factory.createUser('ADMIN');
    const dosenA = await factory.createUser('DOSEN', 'dosen-a');
    const dosenB = await factory.createUser('DOSEN', 'dosen-b');
    const { thesis } = await factory.createThesis();

    await prisma.supervisorAssignment.create({
      data: { thesisId: thesis.id, supervisorId: dosenA.id, assignedById: admin.id },
    });
    await assertConstraintViolation(
      prisma.supervisorAssignment.create({
        data: { thesisId: thesis.id, supervisorId: dosenB.id, assignedById: admin.id },
      }),
      'SupervisorAssignment_one_active_per_thesis',
    );
  });

  it('mengizinkan pergantian pembimbing setelah assignment lama ditutup, dan riwayat tetap tersimpan', async () => {
    const admin = await factory.createUser('ADMIN');
    const dosenA = await factory.createUser('DOSEN', 'dosen-a');
    const dosenB = await factory.createUser('DOSEN', 'dosen-b');
    const { thesis } = await factory.createThesis();

    const old = await prisma.supervisorAssignment.create({
      data: { thesisId: thesis.id, supervisorId: dosenA.id, assignedById: admin.id },
    });
    await prisma.$transaction([
      prisma.supervisorAssignment.update({
        where: { id: old.id },
        data: { endedAt: new Date(), endReason: 'Pergantian pembimbing' },
      }),
      prisma.supervisorAssignment.create({
        data: { thesisId: thesis.id, supervisorId: dosenB.id, assignedById: admin.id },
      }),
    ]);

    const assignments = await prisma.supervisorAssignment.findMany({ where: { thesisId: thesis.id } });
    assert.equal(assignments.length, 2);
    const active = assignments.filter((assignment) => assignment.endedAt === null);
    assert.equal(active.length, 1);
    assert.equal(active[0]?.supervisorId, dosenB.id);
  });

  it('hanya satu dari dua penetapan pembimbing yang dikirim bersamaan yang berhasil', async () => {
    const admin = await factory.createUser('ADMIN');
    const dosenA = await factory.createUser('DOSEN', 'dosen-a');
    const dosenB = await factory.createUser('DOSEN', 'dosen-b');
    const { thesis } = await factory.createThesis();

    const results = await Promise.allSettled([
      prisma.supervisorAssignment.create({ data: { thesisId: thesis.id, supervisorId: dosenA.id, assignedById: admin.id } }),
      prisma.supervisorAssignment.create({ data: { thesisId: thesis.id, supervisorId: dosenB.id, assignedById: admin.id } }),
    ]);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter((result) => result.status === 'rejected').length, 1);
  });
});
