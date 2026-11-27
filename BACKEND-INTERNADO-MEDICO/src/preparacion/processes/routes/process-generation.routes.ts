import type express from 'express';
import type { ProcessesService } from '../processes.service';
import type { ProcessRouteHelpers } from './route-helpers';

export function registerProcessGenerationRoutes(
  router: express.Router,
  service: ProcessesService,
  helpers: ProcessRouteHelpers,
): void {
  const { id, send, asyncRoute, requestToken } = helpers;

  // POST /processes/:id/close: Cierre formal del proceso en REVISION_EXAMEN -> CERRADO
  router.post(
    '/processes/:id/close',
    asyncRoute(async (req, res) => {
      const headerRevision = req.headers['if-match']?.toString().replace(/"/g, '');
      const expectedRev = req.body?.revision || headerRevision;
      const result = await service.closeExamProcess(
        requestToken(req),
        id(req),
        res.locals.requestId,
        expectedRev,
      );
      send(res, result.data);
    }),
  );

  // POST /processes/:id/generate: Generación y composición determinística del examen CERRADO -> GENERADO
  router.post(
    '/processes/:id/generate',
    asyncRoute(async (req, res) => {
      const headerRevision = req.headers['if-match']?.toString().replace(/"/g, '');
      const expectedRev = req.body?.revision || headerRevision;
      const result = await service.generateExam(
        requestToken(req),
        id(req),
        res.locals.requestId,
        expectedRev,
      );
      send(res, result.data, 201);
    }),
  );

  // GET /processes/:id/generation-summary: Consulta de metadatos de composición e integridad
  router.get(
    '/processes/:id/generation-summary',
    asyncRoute(async (req, res) => {
      const result = await service.getGenerationSummary(
        requestToken(req),
        id(req),
        res.locals.requestId,
      );
      send(res, result.data);
    }),
  );
}
