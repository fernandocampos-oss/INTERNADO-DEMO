import type express from 'express';
import { ApiError } from '../../http/api-error';
import type { ProcessesService } from '../processes.service';
import { uuid, type ProcessRouteHelpers } from './route-helpers';


export function registerProcessDashboardRoutes(router: express.Router, service: ProcessesService, helpers: ProcessRouteHelpers): void {
  const { id, overrideId, expertId, observacionId, procesoCategoriaId, questionId, extractIdempotencyKey, revision, send, asyncRoute, handleUpload, requestToken } = helpers;

  // 27. GET /processes/:id/dashboard/universities
  router.get(
    '/processes/:id/dashboard/universities',
    asyncRoute(async (req, res) => {
      const result = await service.getDashboardUniversities(
        requestToken(req),
        id(req),
      );
      send(res, result);
    }),
  );

  // 28. GET /processes/:id/dashboard/categories
  router.get(
    '/processes/:id/dashboard/categories',
    asyncRoute(async (req, res) => {
      const result = await service.getDashboardCategories(
        requestToken(req),
        id(req),
      );
      send(res, result);
    }),
  );

  // 29. GET /processes/:id/dashboard/matrix
  router.get(
    '/processes/:id/dashboard/matrix',
    asyncRoute(async (req, res) => {
      const result = await service.getDashboardMatrix(
        requestToken(req),
        id(req),
      );
      send(res, result);
    }),
  );

  // 30. GET /processes/:id/dashboard/activity
  router.get(
    '/processes/:id/dashboard/activity',
    asyncRoute(async (req, res) => {
      let limit = 50;
      if (req.query.limit !== undefined) {
        limit = parseInt(String(req.query.limit), 10);
        if (isNaN(limit) || limit < 1 || limit > 200) {
          throw new ApiError(400, 'INVALID_LIMIT', 'Limit must be an integer between 1 and 200');
        }
      }
      const result = await service.getDashboardActivity(
        requestToken(req),
        id(req),
        limit,
      );
      send(res, result);
    }),
  );

  // 31. GET /processes/:id/dashboard/my-progress
  router.get(
    '/processes/:id/dashboard/my-progress',
    asyncRoute(async (req, res) => {
      const result = await service.getMyProgress(
        requestToken(req),
        id(req),
      );
      send(res, result);
    }),
  );

  // 32. GET /processes/:id/dashboard (summary + categories + ETag 304)
  router.get(
    '/processes/:id/dashboard',
    asyncRoute(async (req, res) => {
      const ifNoneMatch = req.header('If-None-Match') || req.header('if-none-match');
      const result = await service.getDashboard(
        requestToken(req),
        id(req),
        ifNoneMatch,
      );
      if (result.notModified) {
        res.setHeader('ETag', '"' + result.revision + '"');
        res.status(304).end();
        return;
      }
      send(res, result.data);
    }),
  );

  // 33. GET /processes/:id/questions
  router.get(
    '/processes/:id/questions',
    asyncRoute(async (req, res) => {
      let limit: number | undefined;
      if (req.query.limit !== undefined) {
        limit = parseInt(String(req.query.limit), 10);
        if (isNaN(limit) || limit < 1 || limit > 100) {
          throw new ApiError(400, 'INVALID_LIMIT', 'Limit must be an integer between 1 and 100');
        }
      }

      let offset: number | undefined;
      if (req.query.offset !== undefined) {
        offset = parseInt(String(req.query.offset), 10);
        if (isNaN(offset) || offset < 0) {
          throw new ApiError(400, 'INVALID_OFFSET', 'Offset must be a non-negative integer');
        }
      }

      let cursor: string | undefined;
      if (req.query.cursor !== undefined) {
        cursor = String(req.query.cursor);
      }

      let categoriaId: string | undefined;
      if (req.query.categoriaId !== undefined) {
        categoriaId = String(req.query.categoriaId).toLowerCase();
        if (categoriaId.length !== 36 || !uuid.test(categoriaId)) {
          throw new ApiError(400, 'INVALID_ID', 'Invalid category ID');
        }
      }

      let universidadId: string | undefined;
      if (req.query.universidadId !== undefined) {
        universidadId = String(req.query.universidadId).toLowerCase();
        if (universidadId.length !== 36 || !uuid.test(universidadId)) {
          throw new ApiError(400, 'INVALID_ID', 'Invalid university ID');
        }
      }

      let selectionState: 'AVAILABLE' | 'RESERVED' | 'CONFIRMED' | undefined;
      if (req.query.selectionState !== undefined) {
        const stateUpper = String(req.query.selectionState).toUpperCase();
        if (stateUpper !== 'AVAILABLE' && stateUpper !== 'RESERVED' && stateUpper !== 'CONFIRMED') {
          throw new ApiError(400, 'INVALID_SELECTION_STATE', 'Invalid selectionState filter');
        }
        selectionState = stateUpper;
      }

      const result = await service.listQuestionBank(
        requestToken(req),
        id(req),
        { limit, offset, cursor, categoriaId, universidadId, selectionState },
        res.locals.requestId,
      );
      send(res, result);
    }),
  );

  // 34. GET /processes/:id/questions/:questionId
  router.get(
    '/processes/:id/questions/:questionId',
    asyncRoute(async (req, res) => {
      const qId = String(req.params.questionId).toLowerCase();
      if (qId.length !== 36 || !uuid.test(qId)) {
        throw new ApiError(400, 'INVALID_ID', 'Invalid question ID');
      }

      const result = await service.getQuestionBankDetail(
        requestToken(req),
        id(req),
        qId,
        res.locals.requestId,
      );
      send(res, result);
    }),
  );

}
