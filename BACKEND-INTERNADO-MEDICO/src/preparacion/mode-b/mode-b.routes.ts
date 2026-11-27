import type express from 'express';
import { ApiError } from '../http/api-error';
import { ModeBService } from './mode-b.service';
import { requestToken } from '../auth/router';

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractToken(req: express.Request): string {
  const fromCookie = requestToken(req);
  if (fromCookie) return fromCookie;
  return req.headers.authorization?.replace(/^Bearer\s+/i, '') || '';
}

export function registerModeBRoutes(router: express.Router, service: ModeBService): void {
  // 1. GET /processes/:id/mode-b/readiness
  router.get('/processes/:id/mode-b/readiness', async (req, res, next) => {
    try {
      const processId = req.params.id;
      if (!uuidRegex.test(processId)) {
        throw new ApiError(400, 'INVALID_INPUT', 'Invalid process ID format');
      }
      const token = extractToken(req);
      const result = await service.getReadiness(token, res.locals.requestId, processId);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.status(200).json({
        data: result.data,
        meta: { requestId: res.locals.requestId },
      });
    } catch (err) {
      next(err);
    }
  });

  // 2. GET /processes/:id/protected-answers/:versionId (Strictly SUPERADMIN, Zero-Decrypt in lists)
  router.get('/processes/:id/protected-answers/:versionId', async (req, res, next) => {
    try {
      const { id: processId, versionId } = req.params;
      if (!uuidRegex.test(processId) || !uuidRegex.test(versionId)) {
        throw new ApiError(400, 'INVALID_INPUT', 'Invalid UUID format for processId or versionId');
      }
      const token = extractToken(req);
      const result = await service.revealProtectedAnswer(token, res.locals.requestId, processId, versionId);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.status(200).json({
        data: result.data,
        meta: { requestId: res.locals.requestId },
      });
    } catch (err) {
      next(err);
    }
  });
}
