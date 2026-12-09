import type { Express } from 'express';
import request from 'supertest';
import { getPrismaClient } from '../../database/prisma.js';
import type { UserRole, UserStatus } from '../../generated/prisma/enums.js';
import { hashPassword } from '../../utils/auth.js';

export const PASSWORD = 'TestPassw0rd!';

export async function makeUser(suffix: string, tag: string, role: UserRole, status: UserStatus = 'ACTIVE') {
  return getPrismaClient().user.create({
    data: {
      name: tag, email: `${tag}${suffix}`, role, status,
      passwordHash: await hashPassword(PASSWORD),
    },
  });
}

// TitleSubmission berstatus APPROVED (bukan status aktif) + Thesis turunannya
export async function makeThesis(studentId: string, title = 'Skripsi Uji') {
  const prisma = getPrismaClient();
  const submission = await prisma.titleSubmission.create({
    data: { studentId, title, status: 'APPROVED', submittedAt: new Date() },
  });
  return prisma.thesis.create({
    data: {
      sourceSubmissionId: submission.id, studentId, title,
      currentStage: 'TITLE_APPROVED', status: 'ACTIVE',
    },
  });
}

export async function loginAs(app: Express, origin: string, email: string, password = PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').set('Origin', origin).send({ email, password });
  return { agent, res, csrf: (res.body?.data?.csrfToken ?? '') as string };
}

export async function cleanup(suffix: string) {
  const prisma = getPrismaClient();
  const ids = (
    await prisma.user.findMany({ where: { email: { endsWith: suffix } }, select: { id: true } })
  ).map((u) => u.id);
  if (ids.length === 0) return;

  await prisma.supervisorAssignment.deleteMany({
    where: { OR: [{ supervisorId: { in: ids } }, { assignedById: { in: ids } }, { thesis: { studentId: { in: ids } } }] },
  });
  await prisma.thesisStageHistory.deleteMany({
    where: { OR: [{ actorId: { in: ids } }, { thesis: { studentId: { in: ids } } }] },
  });
  // Catatan koreksi dihapus lebih dulu karena merujuk catatan asli (onDelete: Restrict).
  const notes = { OR: [{ authorId: { in: ids } }, { thesis: { studentId: { in: ids } } }] };
  await prisma.lecturerNote.deleteMany({ where: { AND: [notes, { correctsNoteId: { not: null } }] } });
  await prisma.lecturerNote.deleteMany({ where: notes });
  const schedules = { OR: [{ createdById: { in: ids } }, { thesis: { studentId: { in: ids } } }] };
  await prisma.guidanceScheduleEvent.deleteMany({
    where: { OR: [{ actorId: { in: ids } }, { schedule: schedules }] },
  });
  await prisma.guidanceSchedule.deleteMany({ where: schedules });
  await prisma.revision.deleteMany({ where: { thesis: { studentId: { in: ids } } } });
  await prisma.thesis.deleteMany({ where: { studentId: { in: ids } } });
  await prisma.submissionDecision.deleteMany({
    where: { OR: [{ actorId: { in: ids } }, { submission: { studentId: { in: ids } } }] },
  });
  await prisma.titleSubmission.deleteMany({ where: { studentId: { in: ids } } });
  await prisma.authSession.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}
