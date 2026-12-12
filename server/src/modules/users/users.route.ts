import { Router } from 'express';
import type { AppEnv } from '../../config/env.js';
import { asyncHandler, createAuthMiddlewares, requireRole } from '../../middlewares/auth.js';
import { sendList, sendOk } from '../../utils/response.js';
import { parseInput } from '../../utils/validate.js';
import { activateUser, createUser, deactivateUser, getUser, listUsers, updateUser } from './users.service.js';
import {
  createUserBodySchema,
  idParamSchema,
  parseUserListQuery,
  updateUserBodySchema,
} from './users.validation.js';

/** Endpoint pengguna (SBS-06, api-contract §2). Semua endpoint khusus ADMIN. */
export function createUsersRouter(config: AppEnv): Router {
  const router = Router();
  const { authenticate, originCheck, csrfProtect } = createAuthMiddlewares(config);
  const write = [originCheck, authenticate, csrfProtect];
  const admin = requireRole('ADMIN');

  router.get('/users', authenticate, admin, asyncHandler(async (req, res) => {
    const { items, meta } = await listUsers(parseUserListQuery(req.query));
    sendList(res, items, meta, 'Daftar pengguna diambil');
  }));

  router.post('/users', ...write, admin, asyncHandler(async (req, res) => {
    const body = parseInput(createUserBodySchema, req.body ?? {});
    sendOk(res, await createUser(body), 'Pengguna dibuat', 201);
  }));

  router.get('/users/:id', authenticate, admin, asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    sendOk(res, await getUser(id), 'Detail pengguna diambil');
  }));

  router.patch('/users/:id', ...write, admin, asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    const body = parseInput(updateUserBodySchema, req.body ?? {});
    const actor = { id: req.auth!.user.id, sessionId: req.auth!.sessionId };
    sendOk(res, await updateUser(actor, id, body), 'Pengguna diperbarui');
  }));

  // UC-02: menonaktifkan (soft), bukan menghapus baris
  router.delete('/users/:id', ...write, admin, asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    const actor = { id: req.auth!.user.id, sessionId: req.auth!.sessionId };
    sendOk(res, await deactivateUser(actor, id), 'Pengguna dinonaktifkan');
  }));

  // CLR-017: membalik penonaktifan; tidak ada hapus permanen
  router.post('/users/:id/activate', ...write, admin, asyncHandler(async (req, res) => {
    const { id } = parseInput(idParamSchema, req.params);
    const actor = { id: req.auth!.user.id, sessionId: req.auth!.sessionId };
    sendOk(res, await activateUser(actor, id), 'Pengguna diaktifkan kembali');
  }));

  return router;
}
