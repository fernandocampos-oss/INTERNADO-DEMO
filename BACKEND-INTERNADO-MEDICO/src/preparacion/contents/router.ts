import express, { Request, Response, NextFunction } from 'express';
import { requestToken } from '../auth/router';
import type { AuthService } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import { ContentsService, ContentInput } from './contents.service';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const asyncRoute = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => {
  void fn(req, res).catch(next);
};

export function createContentsRouter(service: ContentsService, auth: AuthService): express.Router {
  const router = express.Router();

  router.use((req, _res, next) => {
    if (!/^\/contents(?:\/|$)/.test(req.path)) return next('router');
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

  router.use(express.json({ limit: '64kb', strict: true, inflate: false }));

  const id = (req: Request) => {
    if (req.params.id.length !== 36 || !uuid.test(req.params.id)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid content ID');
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

  const optionalRevision = (req: Request): string | undefined => {
    const header = req.headers['if-match'];
    if (header === undefined) return undefined;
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

  const body = (req: Request, allowed: string[], required: string[] = []): ContentInput => {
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
      if (typeof entry !== 'string') {
        throw new ApiError(400, 'INVALID_INPUT', 'Field must be a string');
      }
      if (!entry.trim() && key !== 'revision') {
        throw new ApiError(400, 'INVALID_INPUT', 'Field cannot be empty');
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

  router.get('/contents', asyncRoute(async (req, res) => {
    if (Object.keys(req.query).some((k) => !['limit', 'cursor', 'habilitado', 'codigo', 'tipo'].includes(k))) {
      throw new ApiError(400, 'INVALID_FILTER', 'Invalid filter');
    }
    const { limit = '20', cursor, habilitado, codigo, tipo } = req.query;
    if (
      typeof limit !== 'string' ||
      !/^[0-9]+$/.test(limit) ||
      +limit < 1 ||
      +limit > 100 ||
      (cursor !== undefined && (typeof cursor !== 'string' || cursor.length !== 36 || !uuid.test(cursor))) ||
      (habilitado !== undefined && !['true', 'false'].includes(habilitado as string)) ||
      (codigo !== undefined && (typeof codigo !== 'string' || !codigo.trim() || codigo.length > 64)) ||
      (tipo !== undefined && (typeof tipo !== 'string' || !['DECLARACION', 'INSTRUCCIONES', 'INFORMATIVO'].includes(tipo.toUpperCase())))
    ) {
      throw new ApiError(400, 'INVALID_FILTER', 'Invalid filter');
    }
    send(
      res,
      await service.list(
        requestToken(req),
        res.locals.requestId,
        +limit,
        cursor as string | undefined,
        tipo ? (tipo as string).toUpperCase() : undefined,
        habilitado === undefined ? undefined : habilitado === 'true',
        codigo as string | undefined,
      ),
    );
  }));

  router.post('/contents', asyncRoute(async (req, res) => {
    const input = body(req, ['codigo', 'tipo', 'nombre'], ['codigo', 'tipo']);
    send(
      res,
      await service.create(requestToken(req), res.locals.requestId, {
        codigo: input.codigo!,
        tipo: input.tipo!,
        nombre: input.nombre,
      }),
      201,
    );
  }));

  router.get('/contents/:id', asyncRoute(async (req, res) => {
    send(res, await service.get(requestToken(req), res.locals.requestId, id(req)));
  }));

  router.patch('/contents/:id', asyncRoute(async (req, res) => {
    const input = body(req, ['nombre', 'revision']);
    if (input.nombre === undefined) {
      throw new ApiError(400, 'INVALID_INPUT', 'At least one field is required');
    }
    send(res, await service.patch(requestToken(req), res.locals.requestId, id(req), input, revision(req)));
  }));

  router.put('/contents/:id/enabled', asyncRoute(async (req, res) => {
    const input = body(req, ['enabled', 'motivo', 'revision'], ['enabled']);
    send(
      res,
      await service.enabled(
        requestToken(req),
        res.locals.requestId,
        id(req),
        { enabled: input.enabled!, motivo: input.motivo },
        revision(req),
      ),
    );
  }));

  router.post('/contents/:id/versions', asyncRoute(async (req, res) => {
    const input = body(req, ['texto', 'revision'], ['texto']);
    const rev = optionalRevision(req);
    send(
      res,
      await service.publishVersion(requestToken(req), res.locals.requestId, id(req), { texto: input.texto! }, rev),
      201,
    );
  }));

  router.get('/contents/:id/versions', asyncRoute(async (req, res) => {
    const { limit = '50' } = req.query;
    if (typeof limit !== 'string' || !/^[0-9]+$/.test(limit) || +limit < 1 || +limit > 100) {
      throw new ApiError(400, 'INVALID_FILTER', 'Invalid limit');
    }
    send(res, await service.listVersions(requestToken(req), res.locals.requestId, id(req), +limit));
  }));

  router.get('/contents/:id/versions/:v', asyncRoute(async (req, res) => {
    const vRef = req.params.v;
    if (!vRef || (!/^\d+$/.test(vRef) && (vRef.length !== 36 || !uuid.test(vRef)))) {
      throw new ApiError(400, 'INVALID_VERSION_REFERENCE', 'Version must be a positive integer number or a UUID');
    }
    send(res, await service.getVersion(requestToken(req), res.locals.requestId, id(req), vRef));
  }));

  return router;
}
