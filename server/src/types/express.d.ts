import type { UserRole } from '../generated/prisma/enums.js';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: {
      user: { id: string; name: string; email: string; role: UserRole; identityNumber: string | null };
      sessionId: string;
      csrfToken: string;
    };
  }
}