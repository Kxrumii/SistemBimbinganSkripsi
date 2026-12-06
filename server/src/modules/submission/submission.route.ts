import { Router } from 'express';
import type { AppEnv } from '../../config/env.js';
import { asyncHandler, createAuthMiddlewares, requireRole } from '../../middlewares/auth.js';
import { sendList, sendOk } from '../../utils/response.js';
import { parseInput } from '../../utils/validate.js';
import {
  createSubmission,
  getSubmission,
  listSubmissions,
  reviewSubmission,
  startReviewSubmission,
  submitSubmission,
  updateSubmission,
  withdrawSubmission,
} from './submission.service.js';
import {
  createSubmissionBodySchema,
  idParamSchema,
  parseSubmissionListQuery,
  reviewSubmissionBodySchema,
  updateSubmissionBodySchema,
  withdrawSubmissionBodySchema,
} from './submission.validation.js';

/**
 * Endpoint pengajuan judul (SBS-07, api-contract §3).
 * DOSEN tidak mengakses pengajuan pra-Thesis (rbac-matrix). Route tulis menambahkan Origin + CSRF (CLR-003).
 */
export function createSubmissionRouter(config: AppEnv): Router {
  const router = Router();
  const { authenticate, originCheck, csrfProtect } = createAuthMiddlewares(config);
  const write = [originCheck, authenticate, csrfProtect];

  // UC-03, UC-12: ADMIN semua pengajuan, MAHASISWA hanya miliknya
  router.get('/title-submissions', authenticate, requireRole('ADMIN', 'MAHASISWA'), asyncHandler(async (req, res) => {
    const query = parseSubmissionListQuery(req.query);
    const { items, meta } = await listSubmissions(req.auth!.user, query);
    sendList(res, items, meta, 'Daftar pengajuan judul diambil');
  }));

  // UC-11: buat DRAFT
  router.post('/title-submissions', ...write, requireRole('MAHASISWA'), asyncHandler(async (req, res) => {
    const body = parseInput(createSubmissionBodySchema, req.body ?? {});
    sendOk(res, await createSubmission(req.auth!.user, body), 'Pengajuan judul dibuat', 201);
  }));

  // UC-03, UC-12: detail termasuk riwayat keputusan (di luar scope → 404)
  router.get('/title-submissions/:id', authenticate, requireRole('ADMIN', 'MAHASISWA'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    sendOk(res, await getSubmission(req.auth!.user, id), 'Detail pengajuan judul diambil');
  }));

  // UC-11: ubah isi selama DRAFT
  router.patch('/title-submissions/:id', ...write, requireRole('MAHASISWA'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    const body = parseInput(updateSubmissionBodySchema, req.body ?? {});
    sendOk(res, await updateSubmission(req.auth!.user, id, body), 'Pengajuan judul diperbarui');
  }));

  // UC-11: DRAFT → SUBMITTED
  router.post('/title-submissions/:id/submit', ...write, requireRole('MAHASISWA'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    sendOk(res, await submitSubmission(req.auth!.user, id), 'Pengajuan judul dikirim');
  }));

  // UC-11: status aktif → WITHDRAWN (riwayat tetap)
  router.post('/title-submissions/:id/withdraw', ...write, requireRole('MAHASISWA'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    const body = parseInput(withdrawSubmissionBodySchema, req.body ?? {});
    sendOk(res, await withdrawSubmission(req.auth!.user, id, body), 'Pengajuan judul ditarik');
  }));

  // UC-03: SUBMITTED → UNDER_REVIEW
  router.post('/title-submissions/:id/start-review', ...write, requireRole('ADMIN'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    sendOk(res, await startReviewSubmission(req.auth!.user, id), 'Peninjauan pengajuan judul dimulai');
  }));

  // UC-03: UNDER_REVIEW → APPROVED/REJECTED (CLR-012), APPROVED membuat Thesis atomik
  router.patch('/title-submissions/:id/review', ...write, requireRole('ADMIN'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    const body = parseInput(reviewSubmissionBodySchema, req.body ?? {});
    sendOk(res, await reviewSubmission(req.auth!.user, id, body), 'Keputusan pengajuan judul disimpan');
  }));

  return router;
}
