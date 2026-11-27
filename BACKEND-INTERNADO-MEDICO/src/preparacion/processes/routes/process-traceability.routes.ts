import type express from 'express';
import { ApiError } from '../../http/api-error';
import type { ProcessesService } from '../processes.service';
import type { ProcessRouteHelpers } from './route-helpers';

export function registerProcessTraceabilityRoutes(
  router: express.Router,
  service: ProcessesService,
  helpers: ProcessRouteHelpers,
): void {
  const { id, send, asyncRoute, requestToken } = helpers;

  router.get('/processes/:id/traceability/answer-key-template', asyncRoute(async (req, res) => {
    const { buffer, fileName } = await service.exportAnswerKeyTemplate(requestToken(req), id(req), res.locals.requestId);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.status(200).send(buffer);
  }));

  // GET /processes/:id/traceability/export: Exportación oficial XLSX con protección anti-inyección
  // Debe declararse ANTES de /:numeroFinal para evitar colisión de ruta
  router.get(
    '/processes/:id/traceability/export',
    asyncRoute(async (req, res) => {
      const { buffer, fileName } = await service.exportTraceabilityXlsx(
        requestToken(req),
        id(req),
        res.locals.requestId,
      );
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.status(200).send(buffer);
    }),
  );

  // GET /processes/:id/traceability: Mapa completo de trazabilidad administrativa
  router.get(
    '/processes/:id/traceability',
    asyncRoute(async (req, res) => {
      const categoriaId = typeof req.query.categoriaId === 'string' ? req.query.categoriaId : undefined;
      const universidadId = typeof req.query.universidadId === 'string' ? req.query.universidadId : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;

      const result = await service.getTraceabilityMap(
        requestToken(req),
        id(req),
        res.locals.requestId,
        { categoriaId, universidadId, search },
      );
      res.status(200).json({
        data: result.data,
        total: result.total,
        meta: {
          requestId: res.locals.requestId,
        },
      });
    }),
  );

  // GET /processes/:id/traceability/:numeroFinal: Linaje forense exhaustivo de una pregunta
  router.get(
    '/processes/:id/traceability/:numeroFinal',
    asyncRoute(async (req, res) => {
      const rawNum = parseInt(req.params.numeroFinal, 10);
      if (isNaN(rawNum) || rawNum <= 0) {
        throw new ApiError(400, 'INVALID_NUMBER', 'El número final debe ser un entero positivo');
      }

      const result = await service.getQuestionLineage(
        requestToken(req),
        id(req),
        rawNum,
        res.locals.requestId,
      );
      send(res, result.data);
    }),
  );
}
