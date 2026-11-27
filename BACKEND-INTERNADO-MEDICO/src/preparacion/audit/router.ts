import express, { Request, Response, NextFunction } from 'express';
import { requestToken } from '../auth/router';
import type { AuthService } from '../auth/auth.service';
import type { AuditQueryService } from './audit-query.service';
import type { AuditExportService } from './audit-export.service';
import type { AuditQueryFilters } from './audit.types';

const asyncRoute = (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => { void fn(req, res).catch(next); };

export function createAuditRouter(
  queryService: AuditQueryService,
  exportService: AuditExportService,
  _auth: AuthService,
): express.Router {
  const router = express.Router();

  // Scope to /audit routes
  router.use((req, _res, next) => {
    if (!/^\/audit(?:\/|$)/.test(req.path)) return next('router');
    next();
  });

  const extractFilters = (req: Request): AuditQueryFilters => {
    const query = req.query as Record<string, string | undefined>;
    const filters: AuditQueryFilters = {};

    if (query.procesoId) filters.procesoId = query.procesoId;
    if (query.actorId) filters.actorId = query.actorId;
    if (query.rol) filters.rol = query.rol;
    if (query.accion) filters.accion = query.accion;
    if (query.resultado) filters.resultado = query.resultado as any;
    if (query.objetoTipo) filters.objetoTipo = query.objetoTipo;
    if (query.objetoId) filters.objetoId = query.objetoId;
    if (query.desde) filters.desde = query.desde;
    if (query.hasta) filters.hasta = query.hasta;
    if (query.requestId) filters.requestId = query.requestId;
    if (query.limit) filters.limit = Number(query.limit);
    if (query.cursor) filters.cursor = query.cursor;

    return filters;
  };

  // GET /audit/actions - Allowlist of canonical audit actions
  router.get('/audit/actions', asyncRoute(async (req: Request, res: Response) => {
    const token = requestToken(req);
    // Authenticate and authorize SUPERADMIN or ADMIN
    await _auth.resolve(token).then((actor) => {
      if (actor.type !== 'NORMAL') {
        const { ApiError } = require('../http/api-error');
        throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      }
      if (actor.user.rol_codigo !== 'SUPERADMIN' && actor.user.rol_codigo !== 'ADMIN') {
        const { ApiError } = require('../http/api-error');
        throw new ApiError(403, 'FORBIDDEN', 'Access denied to audit actions');
      }
    });

    const actions = queryService.getAvailableActions();
    res.json({
      data: actions,
      meta: { requestId: res.locals.requestId },
    });
  }));

  // GET /audit/export - Export up to 5,000 audit records as XLSX
  router.get('/audit/export', asyncRoute(async (req: Request, res: Response) => {
    const token = requestToken(req);
    const filters = extractFilters(req);
    const result = await exportService.exportXlsx(token, filters, res.locals.requestId);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('X-Total-Exported', String(result.totalExported));
    res.setHeader('X-Limit-Reached', String(result.limitReached));
    res.send(result.buffer);
  }));

  // GET /audit - Query audit logs with keyset pagination
  router.get('/audit', asyncRoute(async (req: Request, res: Response) => {
    const token = requestToken(req);
    const filters = extractFilters(req);
    const result = await queryService.list(token, filters, res.locals.requestId);

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json({
      data: result.data,
      meta: result.meta,
    });
  }));

  return router;
}
