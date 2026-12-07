import type { UserRole } from '../generated/prisma/enums.js';
import type { Prisma } from '../generated/prisma/client.js';

const NIL_UUID = '00000000-0000-0000-0000-000000000000';

export function thesisScope(user: { id: string; role: UserRole }): Prisma.ThesisWhereInput {
  switch (user.role) {
    case 'ADMIN':
      return {};
    case 'MAHASISWA':
      return { studentId: user.id };
    case 'DOSEN':
      return { supervisorAssignments: { some: { supervisorId: user.id, endedAt: null } } };
    default:
      return { id: NIL_UUID }; // deny by default
  }
}