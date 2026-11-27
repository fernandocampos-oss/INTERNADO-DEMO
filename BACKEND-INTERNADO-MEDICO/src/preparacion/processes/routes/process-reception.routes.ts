import type express from 'express';
import { ApiError } from '../../http/api-error';
import type { ProcessesService } from '../processes.service';
import type { ProcessRouteHelpers } from './route-helpers';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerProcessReceptionRoutes(router: express.Router, service: ProcessesService, helpers: ProcessRouteHelpers): void {
  const { id, overrideId, expertId, observacionId, procesoCategoriaId, questionId, extractIdempotencyKey, revision, send, asyncRoute, handleUpload, requestToken } = helpers;

  // 16. GET /processes/:id/my-university/responsible
  router.get(
    '/processes/:id/my-university/responsible',
    asyncRoute(async (req, res) => {
      const result = await service.getMyUniversityResponsible(requestToken(req), res.locals.requestId, id(req));
      send(res, result);
    }),
  );

  // 17. POST /processes/:id/my-university/responsible-designations
  router.post(
    '/processes/:id/my-university/responsible-designations',
    asyncRoute(async (req, res) => {
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const { usuarioId, cargo, telefono, correo } = req.body ?? {};
      if (!usuarioId || typeof usuarioId !== 'string' || usuarioId.length !== 36 || !uuid.test(usuarioId)) {
        throw new ApiError(400, 'INVALID_INPUT', 'usuarioId must be a valid UUID');
      }
      if (cargo !== undefined) {
        if (typeof cargo !== 'string') {
          throw new ApiError(400, 'INVALID_INPUT', 'cargo must be a string');
        }
        const trimmedCargo = cargo.trim();
        if (
          trimmedCargo.length < 3 ||
          trimmedCargo.length > 100 ||
          !/[a-zA-ZáéíóúÁÉÍÓÚñÑ]/.test(trimmedCargo) ||
          !/[^0-9\s!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(trimmedCargo)
        ) {
          throw new ApiError(400, 'INVALID_INPUT', 'cargo is invalid');
        }
      }
      if (telefono !== undefined) {
        if (typeof telefono !== 'string') {
          throw new ApiError(400, 'INVALID_INPUT', 'telefono must be a string');
        }
        const trimmedTelefono = telefono.trim();
        const digitsCount = trimmedTelefono.replace(/\D/g, '').length;
        if (!/^[\d\s+\-()]{6,20}$/.test(trimmedTelefono) || digitsCount < 6) {
          throw new ApiError(400, 'INVALID_INPUT', 'telefono is invalid');
        }
      }
      if (correo !== undefined) {
        if (typeof correo !== 'string') {
          throw new ApiError(400, 'INVALID_INPUT', 'correo must be a string');
        }
        const trimmedCorreo = correo.trim();
        if (trimmedCorreo.length > 255 || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmedCorreo)) {
          throw new ApiError(400, 'INVALID_INPUT', 'correo is invalid');
        }
      }
      const result = await service.designateMyUniversityResponsible(
        requestToken(req),
        res.locals.requestId,
        id(req),
        {
          usuarioId: usuarioId.toLowerCase(),
          cargo: cargo !== undefined ? cargo.trim() : undefined,
          telefono: telefono !== undefined ? telefono.trim() : undefined,
          correo: correo !== undefined ? correo.trim() : undefined,
        },
      );
      send(res, result, 201);
    }),
  );


  // 18. POST /processes/:id/my-university/declaration-acceptances
  router.post(
    '/processes/:id/my-university/declaration-acceptances',
    asyncRoute(async (req, res) => {
      if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
      const { versionId, digest, acepto } = req.body ?? {};
      if (!versionId || typeof versionId !== 'string' || versionId.length !== 36 || !uuid.test(versionId)) {
        throw new ApiError(400, 'INVALID_INPUT', 'versionId must be a valid UUID');
      }
      if (!digest || typeof digest !== 'string' || !/^[0-9a-f]{64}$/i.test(digest)) {
        throw new ApiError(400, 'INVALID_INPUT', 'digest must be a 64-character hex string');
      }
      if (acepto !== true) {
        throw new ApiError(400, 'ACCEPTANCE_REQUIRED', 'acepto must be true');
      }
      const result = await service.acceptDeclaration(
        requestToken(req),
        res.locals.requestId,
        id(req),
        { versionId: versionId.toLowerCase(), digest, acepto },
      );
      send(res, result, 201);
    }),
  );

  // 19. GET /processes/:id/universities/:uniId/compliance
  router.get(
    '/processes/:id/universities/:uniId/compliance',
    asyncRoute(async (req, res) => {
      const uniId = req.params.uniId;
      if (!uniId || uniId.length !== 36 || !uuid.test(uniId)) {
        throw new ApiError(400, 'INVALID_ID', 'Invalid university ID');
      }
      const result = await service.getUniversityCompliance(
        requestToken(req),
        res.locals.requestId,
        id(req),
        uniId.toLowerCase(),
      );
      send(res, result);
    }),
  );

  // 20. GET /processes/:id/template
  router.get(
    '/processes/:id/template',
    asyncRoute(async (req, res) => {
      const procesoId = id(req);
      const categoriaId = typeof req.query.categoriaId === 'string' ? req.query.categoriaId : undefined;
      const result = await service.generateProcessTemplate(
        requestToken(req),
        res.locals.requestId,
        procesoId,
        categoriaId,
      );
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Template-Version', 'V1');
      res.setHeader('X-Config-Digest', result.configDigest);
      res.status(200).send(result.buffer);
    }),
  );

  // 20b. GET /processes/:id/categories/:categoryId/template
  router.get(
    '/processes/:id/categories/:categoryId/template',
    asyncRoute(async (req, res) => {
      const procesoId = id(req);
      const categoriaId = req.params.categoryId;
      const result = await service.generateProcessTemplate(
        requestToken(req),
        res.locals.requestId,
        procesoId,
        categoriaId,
      );
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Template-Version', 'V1');
      res.setHeader('X-Config-Digest', result.configDigest);
      res.status(200).send(result.buffer);
    }),
  );

  // 21. POST /processes/:id/my-university/uploads
  router.post(
    '/processes/:id/my-university/uploads',
    handleUpload,
    asyncRoute(async (req, res) => {
      if (!req.file) {
        throw new ApiError(400, 'INVALID_FILE', 'No se ha proporcionado ningún archivo con el campo file');
      }
      const categoriaId = req.body?.procesoCategoriaId || req.body?.categoriaId || (typeof req.query.categoriaId === 'string' ? req.query.categoriaId : undefined);
      const result = await service.uploadQuestionBatch(
        requestToken(req),
        res.locals.requestId,
        id(req),
        req.file,
        extractIdempotencyKey(req),
        categoriaId,
      );
      send(res, result, 201);
    }),
  );

  // 21b. POST /processes/:id/my-university/categories/:categoryId/uploads
  router.post(
    '/processes/:id/my-university/categories/:categoryId/uploads',
    handleUpload,
    asyncRoute(async (req, res) => {
      if (!req.file) {
        throw new ApiError(400, 'INVALID_FILE', 'No se ha proporcionado ningún archivo con el campo file');
      }
      const categoriaId = req.params.categoryId;
      const result = await service.uploadQuestionBatch(
        requestToken(req),
        res.locals.requestId,
        id(req),
        req.file,
        extractIdempotencyKey(req),
        categoriaId,
      );
      send(res, result, 201);
    }),
  );

  // 21c. POST /processes/:id/my-university/categories/:categoryId/declare-empty
  router.post(
    '/processes/:id/my-university/categories/:categoryId/declare-empty',
    asyncRoute(async (req, res) => {
      const categoriaId = req.params.categoryId;
      const result = await service.declareEmptyCategory(
        requestToken(req),
        res.locals.requestId,
        id(req),
        extractIdempotencyKey(req),
        categoriaId,
      );
      send(res, result, 201);
    }),
  );

  // 22. GET /processes/:id/uploads
  router.get(
    '/processes/:id/uploads',
    asyncRoute(async (req, res) => {
      const uniId = typeof req.query.universidadId === 'string' ? req.query.universidadId : undefined;
      if (uniId && (!uuid.test(uniId) || uniId.length !== 36)) {
        throw new ApiError(400, 'INVALID_ID', 'Invalid university ID');
      }
      const result = await service.listProcessUploads(
        requestToken(req),
        res.locals.requestId,
        id(req),
        uniId?.toLowerCase(),
      );
      send(res, result);
    }),
  );

  // 23. GET /processes/:id/uploads/:loteId
  router.get(
    '/processes/:id/uploads/:loteId',
    asyncRoute(async (req, res) => {
      const loteId = req.params.loteId;
      if (!loteId || loteId.length !== 36 || !uuid.test(loteId)) {
        throw new ApiError(400, 'INVALID_ID', 'Invalid lote ID');
      }
      const result = await service.getProcessUploadDetail(
        requestToken(req),
        res.locals.requestId,
        id(req),
        loteId.toLowerCase(),
      );
      send(res, result);
    }),
  );

  // 24. POST /processes/:id/my-university/correction-requests
  router.post(
    '/processes/:id/my-university/correction-requests',
    asyncRoute(async (req, res) => {
      const result = await service.createCorrectionRequest(
        requestToken(req),
        res.locals.requestId,
        id(req),
        req.body,
        extractIdempotencyKey(req),
      );
      send(res, result, 201);
    }),
  );

  // 25. GET /processes/:id/correction-requests
  router.get(
    '/processes/:id/correction-requests',
    asyncRoute(async (req, res) => {
      const uniId = typeof req.query.universidadId === 'string' ? req.query.universidadId : undefined;
      if (uniId && (!uuid.test(uniId) || uniId.length !== 36)) {
        throw new ApiError(400, 'INVALID_ID', 'Invalid university ID');
      }
      const estado = typeof req.query.estado === 'string' ? req.query.estado : undefined;
      const result = await service.listCorrectionRequests(
        requestToken(req),
        res.locals.requestId,
        id(req),
        uniId?.toLowerCase(),
        estado,
      );
      send(res, result);
    }),
  );

  // 26. POST /processes/:id/correction-requests/:reqId/resolution
  router.post(
    '/processes/:id/correction-requests/:reqId/resolution',
    asyncRoute(async (req, res) => {
      const reqId = req.params.reqId;
      if (!reqId || reqId.length !== 36 || !uuid.test(reqId)) {
        throw new ApiError(400, 'INVALID_ID', 'Invalid correction request ID');
      }
      const result = await service.resolveCorrectionRequest(
        requestToken(req),
        res.locals.requestId,
        id(req),
        reqId.toLowerCase(),
        req.body,
        extractIdempotencyKey(req),
      );
      send(res, result);
    }),
  );

}
