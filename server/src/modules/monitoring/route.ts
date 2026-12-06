import { Router } from 'express';
import type { AppEnv } from '../../config/env.js';
import { asyncHandler, createAuthMiddlewares, requireRole } from '../../middlewares/auth.js';
import { rejectQueryParams } from '../../utils/query.js';
import { sendList, sendOk } from '../../utils/response.js';
import { parseInput } from '../../utils/validate.js';
import {
  cancelThesis,
  completeThesis,
  getDashboardSummary,
  getGuidanceCard,
  getStageHistory,
  getThesisById,
  listTheses,
} from './service.js';
import {
  cancelThesisBodySchema,
  completeThesisBodySchema,
  idParamSchema,
  parseThesisListQuery,
} from './validation.js';

/**
 * Endpoint monitoring progres (SBS-11, api-contract §4).
 * Semua route membawa `authenticate`; route tulis menambahkan Origin + CSRF (CLR-003).
 */
export function createMonitoringRouter(config: AppEnv): Router {
  const router = Router();
  const { authenticate, originCheck, csrfProtect } = createAuthMiddlewares(config);

  // Daftar skripsi ter-scope + filter allowlist + pagination (UC-05, UC-06, UC-12)
  router.get('/theses', authenticate, asyncHandler(async (req, res) => {
    const query = parseThesisListQuery(req.query);
    const { items, meta } = await listTheses(req.auth!.user, query);
    sendList(res, items, meta, 'Daftar skripsi diambil');
  }));

  // Detail skripsi termasuk pembimbing aktif (scope → 404, bukan 403)
  router.get('/theses/:id', authenticate, asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    sendOk(res, await getThesisById(req.auth!.user, id), 'Data skripsi diambil');
  }));

  // Timeline tahap: TITLE_SUBMITTED dari submittedAt + ThesisStageHistory (UC-05)
  router.get('/theses/:id/stage-history', authenticate, asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    sendOk(res, await getStageHistory(req.auth!.user, id), 'Riwayat tahap diambil');
  }));

  // CLR-010: kartu bimbingan (sesi COMPLETED + catatan tertaut), scope sama dengan detail
  router.get('/theses/:id/guidance-card', authenticate, asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    rejectQueryParams(req.query);
    sendOk(res, await getGuidanceCard(req.auth!.user, id), 'Kartu bimbingan diambil');
  }));

  // CLR-001 / UC-10: pembimbing aktif menandai selesai dari REVISION_IN_PROGRESS
  router.post(
    '/theses/:id/complete',
    originCheck,
    authenticate,
    csrfProtect,
    requireRole('DOSEN'),
    asyncHandler(async (req, res) => {
      const { id } = parseInput(idParamSchema, req.params);
      const body = parseInput(completeThesisBodySchema, req.body ?? {});
      sendOk(res, await completeThesis(req.auth!.user, id, body), 'Skripsi ditandai selesai');
    }),
  );

  // DCR-001 / UC-05: prodi (ADMIN) menghentikan skripsi ACTIVE dengan alasan wajib
  router.post(
    '/theses/:id/cancel',
    originCheck,
    authenticate,
    csrfProtect,
    requireRole('ADMIN'),
    asyncHandler(async (req, res) => {
      const { id } = parseInput(idParamSchema, req.params);
      const body = parseInput(cancelThesisBodySchema, req.body ?? {});
      sendOk(res, await cancelThesis(req.auth!.user, id, body), 'Skripsi dihentikan');
    }),
  );

  // Ringkasan dashboard peran (UC-05, UC-10, UC-15); tanpa query param sama sekali (ADR-009)
  router.get('/dashboard/summary', authenticate, asyncHandler(async (req, res) => {
    rejectQueryParams(req.query);
    sendOk(res, await getDashboardSummary(req.auth!.user), 'Ringkasan dashboard diambil');
  }));

  return router;
}
