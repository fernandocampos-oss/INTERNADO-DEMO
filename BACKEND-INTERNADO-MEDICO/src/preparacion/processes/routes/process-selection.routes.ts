import type express from 'express';
import { ApiError } from '../../http/api-error';
import type { ProcessesService } from '../processes.service';
import type { ProcessRouteHelpers } from './route-helpers';


export function registerProcessSelectionRoutes(router: express.Router, service: ProcessesService, helpers: ProcessRouteHelpers): void {
  const { id, overrideId, expertId, observacionId, procesoCategoriaId, questionId, extractIdempotencyKey, revision, send, asyncRoute, handleUpload, requestToken } = helpers;

  // 41. GET /processes/:id/selection-config
  router.get(
    '/processes/:id/selection-config',
    asyncRoute(async (req, res) => {
      const result = await service.getSelectionConfig(
        requestToken(req),
        id(req),
        res.locals.requestId,
      );
      send(res, result);
    }),
  );

  // 42. GET /processes/:id/my-assignments
  router.get(
    '/processes/:id/my-assignments',
    asyncRoute(async (req, res) => {
      const result = await service.getMyAssignments(
        requestToken(req),
        id(req),
        res.locals.requestId,
      );
      send(res, result);
    }),
  );

  // 42b. POST /processes/:id/my-assignments/advance-to-general
  router.post(
    '/processes/:id/my-assignments/advance-to-general',
    asyncRoute(async (req, res) => {
      const result = await service.advanceExpertToGeneral(
        requestToken(req),
        id(req),
        res.locals.requestId,
        extractIdempotencyKey(req),
      );
      send(res, result, 200);
    }),
  );

  // 43. POST /processes/:id/questions/:questionId/reserve
  router.post(
    '/processes/:id/questions/:questionId/reserve',
    asyncRoute(async (req, res) => {
      const result = await service.reserveQuestion(
        requestToken(req),
        id(req),
        questionId(req),
        res.locals.requestId,
        extractIdempotencyKey(req),
      );
      send(res, result, 201);
    }),
  );

  // 44. POST /processes/:id/questions/:questionId/release
  router.post(
    '/processes/:id/questions/:questionId/release',
    asyncRoute(async (req, res) => {
      const result = await service.releaseReservation(
        requestToken(req),
        id(req),
        questionId(req),
        res.locals.requestId,
        extractIdempotencyKey(req),
      );
      send(res, result, 200);
    }),
  );

  // 45. POST /processes/:id/questions/:questionId/confirm
  router.post(
    '/processes/:id/questions/:questionId/confirm',
    asyncRoute(async (req, res) => {
      const result = await service.confirmReservation(
        requestToken(req),
        id(req),
        questionId(req),
        res.locals.requestId,
        extractIdempotencyKey(req),
      );
      send(res, result, 200);
    }),
  );

  // 46. GET /processes/:id/selection-progress
  router.get(
    '/processes/:id/selection-progress',
    asyncRoute(async (req, res) => {
      const result = await service.getSelectionProgress(
        requestToken(req),
        id(req),
        res.locals.requestId,
      );
      send(res, result);
    }),
  );

  // 47. GET /processes/:id/my-selection
  router.get(
    '/processes/:id/my-selection',
    asyncRoute(async (req, res) => {
      const result = await service.getMySelection(
        requestToken(req),
        id(req),
        res.locals.requestId,
      );
      send(res, result);
    }),
  );

}
