import type express from 'express';
import { ApiError } from '../../http/api-error';
import type { ProcessesService } from '../processes.service';
import { uuid, type ProcessRouteHelpers } from './route-helpers';


export function registerProcessExpertsRoutes(router: express.Router, service: ProcessesService, helpers: ProcessRouteHelpers): void {
  const { id, overrideId, expertId, observacionId, procesoCategoriaId, questionId, extractIdempotencyKey, revision, send, asyncRoute, handleUpload, requestToken } = helpers;

  // 35. GET /processes/:id/experts
  router.get(
    '/processes/:id/experts',
    asyncRoute(async (req, res) => {
      const result = await service.listAssignedExperts(
        requestToken(req),
        id(req),
        res.locals.requestId,
      );
      send(res, result);
    }),
  );

  // 36. GET /processes/:id/available-experts
  router.get(
    '/processes/:id/available-experts',
    asyncRoute(async (req, res) => {
      const result = await service.listAvailableExperts(
        requestToken(req),
        id(req),
        res.locals.requestId,
      );
      send(res, result);
    }),
  );

  // 37. POST /processes/:id/experts
  router.post(
    '/processes/:id/experts',
    asyncRoute(async (req, res) => {
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const { usuarioId, categoriaIds, procesoCategoriaIds } = req.body ?? {};
      if (!usuarioId || typeof usuarioId !== 'string' || usuarioId.length !== 36 || !uuid.test(usuarioId)) {
        throw new ApiError(400, 'INVALID_INPUT', 'usuarioId must be a valid UUID');
      }
      const result = await service.assignExpert(
        requestToken(req),
        id(req),
        { usuarioId: usuarioId.toLowerCase(), categoriaIds, procesoCategoriaIds },
        res.locals.requestId,
      );
      send(res, result, 201);
    }),
  );

  // 38. PUT /processes/:id/experts/:expertId/enabled
  router.put(
    '/processes/:id/experts/:expertId/replace',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const body = req.body;
      if (!body || Array.isArray(body) || typeof body !== 'object' ||
          Object.keys(body).length !== 1 || typeof body.usuarioId !== 'string' || !uuid.test(body.usuarioId)) {
        throw new ApiError(400, 'INVALID_INPUT', 'usuarioId must be a valid UUID');
      }
      send(res, await service.replaceExpert(requestToken(req), id(req), expertId(req), body.usuarioId.toLowerCase(), rev, res.locals.requestId));
    }),
  );

  // 38. PUT /processes/:id/experts/:expertId/enabled
  router.put(
    '/processes/:id/experts/:expertId/enabled',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const { habilitado, motivo } = req.body ?? {};
      if (typeof habilitado !== 'boolean') {
        throw new ApiError(400, 'INVALID_INPUT', 'habilitado boolean is required');
      }
      const result = await service.updateExpertEnabled(
        requestToken(req),
        id(req),
        expertId(req),
        { habilitado, motivo },
        rev,
        res.locals.requestId,
      );
      send(res, result);
    }),
  );

  // 39. DELETE /processes/:id/experts/:expertId
  router.delete(
    '/processes/:id/experts/:expertId',
    asyncRoute(async (req, res) => {
      const result = await service.unassignExpert(
        requestToken(req),
        id(req),
        expertId(req),
        res.locals.requestId,
      );
      send(res, result);
    }),
  );

  // 40. PUT /processes/:id/experts/:expertId/categories
  router.put(
    '/processes/:id/experts/:expertId/categories',
    asyncRoute(async (req, res) => {
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const { categoriaIds, procesoCategoriaIds } = req.body ?? {};
      const result = await service.updateExpertCategories(
        requestToken(req),
        id(req),
        expertId(req),
        { categoriaIds, procesoCategoriaIds },
        res.locals.requestId,
      );
      send(res, result);
    }),
  );

}
