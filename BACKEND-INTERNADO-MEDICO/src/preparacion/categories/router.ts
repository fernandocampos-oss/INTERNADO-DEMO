import express, { Request, Response, NextFunction } from 'express';
import { requestToken } from '../auth/router';
import type { AuthService } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import { CategoriesService, CategoryInput } from './categories.service';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const asyncRoute = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => {
  void fn(req, res).catch(next);
};

export function createCategoriesRouter(service: CategoriesService, auth: AuthService): express.Router {
  const router = express.Router();

  router.use((req, _res, next) => {
    if (!/^\/categories(?:\/|$)/.test(req.path)) return next('router');
    next();
  });

  router.use((req, _res, next) => {
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      (!auth.config.origins.includes(req.headers.origin ?? '') || req.headers['sec-fetch-site'] === 'cross-site')
    ) {
      return next(new ApiError(403, 'ORIGIN_DENIED', 'Origin not allowed'));
    }
    next();
  });

  router.use(express.json({ limit: '4kb', strict: true, inflate: false }));

  const id = (req: Request) => {
    if (req.params.id.length !== 36 || !uuid.test(req.params.id)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid category ID');
    }
    return req.params.id.toLowerCase();
  };

  const revision = (req: Request): string => {
    const header = req.headers['if-match'];
    if (header === undefined) throw new ApiError(428, 'REVISION_REQUIRED', 'If-Match required');
    if (typeof header !== 'string' || !/^(?:"[1-9][0-9]*"|[1-9][0-9]*)$/.test(header)) {
      throw new ApiError(400, 'INVALID_REVISION', 'Invalid revision');
    }
    const value = header.replace(/"/g, '');
    if (BigInt(value) > BigInt('9223372036854775807')) throw new ApiError(400, 'INVALID_REVISION', 'Invalid revision');
    if (req.body?.revision !== undefined && req.body.revision !== value) {
      throw new ApiError(400, 'INVALID_REVISION', 'Revision must match header');
    }
    return value;
  };

  const body = (req: Request, allowed: string[], required: string[] = []): CategoryInput => {
    if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
    const value = req.body;
    if (
      !value ||
      Array.isArray(value) ||
      typeof value !== 'object' ||
      Object.keys(value).some((k) => !allowed.includes(k)) ||
      required.some((k) => value[k] === undefined)
    ) {
      throw new ApiError(400, 'INVALID_INPUT', 'Invalid request fields');
    }
    for (const [key, entry] of Object.entries(value)) {
      if (key === 'enabled') {
        if (typeof entry !== 'boolean') throw new ApiError(400, 'INVALID_INPUT', 'Invalid enabled value');
        continue;
      }
      if (typeof entry !== 'string' || !entry.trim() || entry.length > 255) {
        throw new ApiError(400, 'INVALID_INPUT', 'Invalid field format');
      }
    }
    return value;
  };

  const send = (res: Response, data: any, status = 200) => {
    const rev = data.revision;
    if (rev) res.setHeader('ETag', '"' + rev + '"');
    res.status(status).json({
      data,
      meta: {
        requestId: res.locals.requestId,
        ...(rev ? { revision: rev } : {}),
      },
    });
  };

  router.get(
    '/categories',
    asyncRoute(async (req, res) => {
      if (Object.keys(req.query).some((k) => !['limit', 'cursor', 'habilitada', 'codigo'].includes(k))) {
        throw new ApiError(400, 'INVALID_FILTER', 'Invalid filter');
      }
      const { limit = '20', cursor, habilitada, codigo } = req.query;
      if (
        typeof limit !== 'string' ||
        !/^[0-9]+$/.test(limit) ||
        +limit < 1 ||
        +limit > 100 ||
        (cursor !== undefined && (typeof cursor !== 'string' || cursor.length !== 36 || !uuid.test(cursor))) ||
        (habilitada !== undefined && !['true', 'false'].includes(habilitada as string)) ||
        (codigo !== undefined && (typeof codigo !== 'string' || !codigo.trim() || codigo.length > 64))
      ) {
        throw new ApiError(400, 'INVALID_FILTER', 'Invalid filter format');
      }
      const result = await service.list(
        requestToken(req),
        res.locals.requestId,
        +limit,
        cursor,
        habilitada === undefined ? undefined : habilitada === 'true',
        codigo,
      );
      send(res, result);
    }),
  );

  router.post(
    '/categories',
    asyncRoute(async (req, res) => {
      const input = body(req, ['codigo', 'nombre'], ['codigo', 'nombre']);
      const result = await service.create(requestToken(req), res.locals.requestId, {
        codigo: input.codigo!,
        nombre: input.nombre!,
      });
      send(res, result, 201);
    }),
  );

  router.get(
    '/categories/:id',
    asyncRoute(async (req, res) => {
      const result = await service.get(requestToken(req), res.locals.requestId, id(req));
      send(res, result);
    }),
  );

  router.patch(
    '/categories/:id',
    asyncRoute(async (req, res) => {
      const rev = revision(req);
      const input = body(req, ['nombre', 'enabled', 'revision']);
      if (input.nombre === undefined && input.enabled === undefined) {
        throw new ApiError(400, 'INVALID_INPUT', 'At least one field to update is required');
      }
      const result = await service.patch(requestToken(req), res.locals.requestId, id(req), input, rev);
      send(res, result);
    }),
  );

  return router;
}
