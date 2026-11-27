import type express from 'express';
import { ApiError } from '../../http/api-error';
import type { ProcessesService } from '../processes.service';
import type { ProcessRouteHelpers } from './route-helpers';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerProcessLifecycleRoutes(router: express.Router, service: ProcessesService, helpers: ProcessRouteHelpers): void {
  const { id, overrideId, expertId, observacionId, procesoCategoriaId, questionId, extractIdempotencyKey, revision, send, asyncRoute, handleUpload, requestToken } = helpers;

  // 1. GET /processes
  router.get(
    '/processes',
    asyncRoute(async (req, res) => {
      if (Object.keys(req.query).some((k) => !['limit', 'cursor', 'anio', 'estado'].includes(k))) {
        throw new ApiError(400, 'INVALID_FILTER', 'Invalid filter');
      }
      const { limit = '20', cursor, anio, estado } = req.query;
      if (
        typeof limit !== 'string' ||
        !/^[0-9]+$/.test(limit) ||
        +limit < 1 ||
        +limit > 100 ||
        (cursor !== undefined && (typeof cursor !== 'string' || cursor.length !== 36 || !uuid.test(cursor))) ||
        (anio !== undefined && (!/^[0-9]{4}$/.test(anio as string) || +anio < 2000 || +anio > 2100)) ||
        (estado !== undefined &&
          !['BORRADOR', 'RECEPCION_PREGUNTAS', 'SELECCION_EXPERTOS', 'REVISION_EXAMEN', 'CERRADO', 'GENERADO'].includes(
            estado as string,
          ))
      ) {
        throw new ApiError(400, 'INVALID_FILTER', 'Invalid filter format');
      }

      const result = await service.list(
        requestToken(req),
        res.locals.requestId,
        +limit,
        cursor,
        anio ? +anio : undefined,
        estado as string | undefined,
      );
      send(res, result);
    }),
  );

  // 2. POST /processes
  router.post(
    '/processes',
    asyncRoute(async (req, res) => {
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const { nombre, anio } = req.body ?? {};
      if (!nombre || typeof nombre !== 'string' || !nombre.trim()) {
        throw new ApiError(400, 'INVALID_INPUT', 'Process name is required');
      }
      if (anio === undefined || !Number.isInteger(anio) || anio < 2000 || anio > 2100) {
        throw new ApiError(400, 'INVALID_INPUT', 'Valid process year between 2000 and 2100 is required');
      }

      const result = await service.create(requestToken(req), res.locals.requestId, { nombre, anio });
      send(res, result, 201);
    }),
  );

  // 3. GET /processes/:id
  router.get(
    '/processes/:id',
    asyncRoute(async (req, res) => {
      const result = await service.get(requestToken(req), res.locals.requestId, id(req));
      send(res, result);
    }),
  );

  // Oculta el proceso de los listados sin borrar sus datos relacionados.
  router.delete(
    '/processes/:id',
    asyncRoute(async (req, res) => {
      const result = await service.archive(requestToken(req), res.locals.requestId, id(req), revision(req));
      send(res, result);
    }),
  );

  // 4. PATCH /processes/:id/metadata
  router.patch(
    '/processes/:id/metadata',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const { nombre, anio } = req.body ?? {};
      if (nombre === undefined && anio === undefined) {
        throw new ApiError(400, 'INVALID_INPUT', 'At least one field (nombre, anio) is required');
      }
      const result = await service.patchMetadata(requestToken(req), res.locals.requestId, id(req), { nombre, anio }, rev);
      send(res, result);
    }),
  );

  // 5. PUT /processes/:id/configuration
  router.put(
    '/processes/:id/configuration',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const { totalPreguntas, numeroAlternativas, modo, zonaHoraria } = req.body ?? {};
      if (totalPreguntas === undefined || numeroAlternativas === undefined || modo === undefined) {
        throw new ApiError(400, 'INVALID_INPUT', 'totalPreguntas, numeroAlternativas, and modo are required');
      }
      const result = await service.putConfiguration(
        requestToken(req),
        res.locals.requestId,
        id(req),
        { totalPreguntas, numeroAlternativas, modo, zonaHoraria },
        rev,
      );
      send(res, result);
    }),
  );

  // 6. PUT /processes/:id/schedule
  router.put(
    '/processes/:id/schedule',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const { recepcionInicio, recepcionFin } = req.body ?? {};
      if (!recepcionInicio || !recepcionFin) {
        throw new ApiError(
          400,
          'INVALID_INPUT',
          'recepcionInicio and recepcionFin are required',
        );
      }
      const result = await service.putSchedule(
        requestToken(req),
        res.locals.requestId,
        id(req),
        { recepcionInicio, recepcionFin },
        rev,
      );
      send(res, result);
    }),
  );

  // 6b. GET /processes/:id/readiness
  router.get(
    '/processes/:id/readiness',
    asyncRoute(async (req, res) => {
      const result = await service.getProcessPreparationReadiness(requestToken(req), res.locals.requestId, id(req));
      send(res, result);
    }),
  );

  // 6c. GET /processes/:id/selection-readiness
  router.get(
    '/processes/:id/selection-readiness',
    asyncRoute(async (req, res) => {
      const result = await service.getProcessSelectionReadiness(requestToken(req), res.locals.requestId, id(req));
      send(res, result);
    }),
  );

  // 7. GET /processes/:id/categories
  router.get(
    '/processes/:id/categories',
    asyncRoute(async (req, res) => {
      const result = await service.getCategories(requestToken(req), res.locals.requestId, id(req));
      send(res, result);
    }),
  );

  // 8. PUT /processes/:id/categories
  router.put(
    '/processes/:id/categories',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const categories = req.body?.categories ?? req.body?.categorias;
      if (!Array.isArray(categories)) {
        throw new ApiError(400, 'INVALID_INPUT', 'categories array is required');
      }
      const result = await service.putCategories(requestToken(req), res.locals.requestId, id(req), categories, rev);
      send(res, result);
    }),
  );

  // 9. GET /processes/:id/universities
  router.get(
    '/processes/:id/universities',
    asyncRoute(async (req, res) => {
      if (Object.keys(req.query).some(key => key !== 'conBanco') ||
          (req.query.conBanco !== undefined && req.query.conBanco !== 'true')) {
        throw new ApiError(400, 'INVALID_FILTER', 'Invalid university filter');
      }
      const result = await service.getUniversities(requestToken(req), res.locals.requestId, id(req), req.query.conBanco === 'true');
      send(res, result);
    }),
  );

  // 10. PUT /processes/:id/universities
  router.put(
    '/processes/:id/universities',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      let universidadIds = req.body?.universidadIds ?? req.body?.universidades;
      if (Array.isArray(universidadIds)) {
        universidadIds = universidadIds.map((u: any) => (typeof u === 'string' ? u : u?.universidadId));
      }
      if (!Array.isArray(universidadIds)) {
        throw new ApiError(400, 'INVALID_INPUT', 'universidadIds array is required');
      }
      const result = await service.putUniversities(requestToken(req), res.locals.requestId, id(req), universidadIds, rev);
      send(res, result);
    }),
  );

  // 11. POST /processes/:id/transitions
  router.post(
    '/processes/:id/transitions',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const destino = req.body?.destino ?? req.body?.nuevoEstado;
      const motivo = req.body?.motivo;
      const forzar = req.body?.forzar === true;
      if (!destino || typeof destino !== 'string') {
        throw new ApiError(400, 'INVALID_INPUT', 'destino is required');
      }
      const result = await service.transition(requestToken(req), res.locals.requestId, id(req), { destino, motivo, forzar }, rev);
      send(res, result);
    }),
  );

  // 12. POST /processes/:id/stage-overrides
  router.post(
    '/processes/:id/stage-overrides',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const { etapa, accion, motivo } = req.body ?? {};
      if (!etapa || !accion || !motivo) {
        throw new ApiError(400, 'INVALID_INPUT', 'etapa, accion, and motivo are required');
      }
      const result = await service.createStageOverride(
        requestToken(req),
        res.locals.requestId,
        id(req),
        { etapa, accion, motivo },
        rev,
      );
      send(res, result);
    }),
  );

  // 13. DELETE /processes/:id/stage-overrides/:overrideId
  router.delete(
    '/processes/:id/stage-overrides/:overrideId',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      const result = await service.revokeStageOverride(
        requestToken(req),
        res.locals.requestId,
        id(req),
        overrideId(req),
        rev,
      );
      send(res, result);
    }),
  );

  // 14. GET /processes/:id/contents/:tipo
  router.get(
    '/processes/:id/contents/:tipo',
    asyncRoute(async (req, res) => {
      const tipo = req.params.tipo.toUpperCase();
      if (!['DECLARACION', 'INSTRUCCIONES', 'INFORMATIVO'].includes(tipo)) {
        throw new ApiError(400, 'INVALID_TYPE', 'Invalid content type');
      }
      const result = await service.getProcessContent(requestToken(req), res.locals.requestId, id(req), tipo);
      send(res, result);
    }),
  );

  // 15. PUT /processes/:id/contents/:tipo
  router.put(
    '/processes/:id/contents/:tipo',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const tipo = req.params.tipo.toUpperCase();
      if (!['DECLARACION', 'INSTRUCCIONES', 'INFORMATIVO'].includes(tipo)) {
        throw new ApiError(400, 'INVALID_TYPE', 'Invalid content type');
      }
      const { versionId } = req.body ?? {};
      if (!versionId || typeof versionId !== 'string' || versionId.length !== 36 || !uuid.test(versionId)) {
        throw new ApiError(400, 'INVALID_INPUT', 'versionId must be a valid UUID');
      }
      const result = await service.bindProcessContent(requestToken(req), res.locals.requestId, id(req), tipo, versionId.toLowerCase(), rev);
      send(res, result);
    }),
  );

}
