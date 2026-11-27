import type express from 'express';
import { ApiError } from '../../http/api-error';
import type { ProcessesService } from '../processes.service';
import type { ProcessRouteHelpers } from './route-helpers';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerProcessReviewRoutes(router: express.Router, service: ProcessesService, helpers: ProcessRouteHelpers): void {
  const { id, overrideId, expertId, observacionId, procesoCategoriaId, questionId, extractIdempotencyKey, revision, send, asyncRoute, handleUpload, requestToken } = helpers;

  // 48. GET /processes/:id/revision/resumen
  router.get(
    '/processes/:id/revision/resumen',
    asyncRoute(async (req, res) => {
      const result = await service.getReviewSummary(
        requestToken(req),
        id(req),
        res.locals.requestId,
      );
      send(res, result.data);
    }),
  );

  // 49. GET /processes/:id/revision/preguntas
  router.get(
    '/processes/:id/revision/preguntas',
    asyncRoute(async (req, res) => {
      const catId = typeof req.query.procesoCategoriaId === 'string'
        ? req.query.procesoCategoriaId
        : (typeof req.query.categoriaId === 'string' ? req.query.categoriaId : undefined);
      if (catId && (catId.length !== 36 || !uuid.test(catId))) {
        throw new ApiError(400, 'INVALID_ID', 'Invalid categoria ID');
      }
      const result = await service.listReviewQuestions(
        requestToken(req),
        id(req),
        { procesoCategoriaId: catId },
        res.locals.requestId,
      );
      send(res, result.data);
    }),
  );

  // 50. GET /processes/:id/revision/preguntas/:questionId
  router.get(
    '/processes/:id/revision/preguntas/:questionId',
    asyncRoute(async (req, res) => {
      const result = await service.getReviewQuestionDetail(
        requestToken(req),
        id(req),
        questionId(req),
        res.locals.requestId,
      );
      send(res, result.data);
    }),
  );

  // 51. POST /processes/:id/revision/preguntas/:questionId/observaciones
  router.post(
    '/processes/:id/revision/preguntas/:questionId/observaciones',
    asyncRoute(async (req, res) => {
      const result = await service.createObservation(
        requestToken(req),
        id(req),
        questionId(req),
        req.body,
        res.locals.requestId,
        extractIdempotencyKey(req),
      );
      send(res, result.data, 201);
    }),
  );

  // 52. PATCH /processes/:id/revision/observaciones/:observacionId
  router.patch(
    '/processes/:id/revision/observaciones/:observacionId',
    asyncRoute(async (req, res) => {
      const result = await service.resolveObservation(
        requestToken(req),
        id(req),
        observacionId(req),
        req.body,
        res.locals.requestId,
        extractIdempotencyKey(req),
      );
      send(res, result.data, 200);
    }),
  );

  // 53. GET /processes/:id/revision/categorias/:procesoCategoriaId/reemplazos-candidatos
  router.get(
    '/processes/:id/revision/categorias/:procesoCategoriaId/reemplazos-candidatos',
    asyncRoute(async (req, res) => {
      const result = await service.getReplacementCandidates(
        requestToken(req),
        id(req),
        procesoCategoriaId(req),
        res.locals.requestId,
      );
      send(res, result.data);
    }),
  );

  // 54. POST /processes/:id/revision/sustituir
  router.post(
    '/processes/:id/revision/sustituir',
    asyncRoute(async (req, res) => {
      const result = await service.substituteQuestion(
        requestToken(req),
        id(req),
        req.body,
        res.locals.requestId,
        extractIdempotencyKey(req),
      );
      send(res, result.data, 201);
    }),
  );

  // 55. GET /processes/:id/revision/readiness
  router.get(
    '/processes/:id/revision/readiness',
    asyncRoute(async (req, res) => {
      const result = await service.getReviewReadiness(
        requestToken(req),
        id(req),
        res.locals.requestId,
      );
      send(res, result.data);
    }),
  );
}
