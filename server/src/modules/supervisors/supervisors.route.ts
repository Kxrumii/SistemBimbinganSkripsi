import { Router } from 'express';
import type { AppEnv } from '../../config/env.js';
import { asyncHandler, createAuthMiddlewares, requireRole } from '../../middlewares/auth.js';
import { rejectQueryParams } from '../../utils/query.js';
import { sendOk } from '../../utils/response.js';
import { parseInput } from '../../utils/validate.js';
import { assignSupervisor, listAssignments } from './supervisors.service.js';
import { assignSupervisorBodySchema, thesisIdParamSchema } from './supervisors.validation.js';

/** Endpoint pembimbing (SBS-06, api-contract §4). Route tulis menambahkan Origin + CSRF. */
export function createSupervisorsRouter(config: AppEnv): Router {
  const router = Router();
  const { authenticate, originCheck, csrfProtect } = createAuthMiddlewares(config);
  const write = [originCheck, authenticate, csrfProtect];

  // UC-04: tetapkan atau ganti pembimbing utama
  router.patch('/theses/:id/supervisor-assignment', ...write, requireRole('ADMIN'), asyncHandler(async (req, res) => {
    const { id } = parseInput(thesisIdParamSchema, req.params);
    const body = parseInput(assignSupervisorBodySchema, req.body ?? {});
    sendOk(res, await assignSupervisor(req.auth!.user, id, body), 'Pembimbing ditetapkan');
  }));

  // UC-04, UC-12: ADMIN seluruh riwayat, DOSEN/MAHASISWA hanya yang aktif
  router.get('/theses/:id/supervisor-assignments', authenticate, requireRole('ADMIN', 'DOSEN', 'MAHASISWA'), asyncHandler(async (req, res) => {
    rejectQueryParams(req.query);
    const { id } = parseInput(thesisIdParamSchema, req.params);
    sendOk(res, await listAssignments(req.auth!.user, id), 'Riwayat pembimbing diambil');
  }));

  return router;
}
