import express, { Request, Response, NextFunction } from 'express';
import { requestToken } from '../auth/router';
import type { AuthService } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import { UsersService, UserInput } from './users.service';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const asyncRoute = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => { void fn(req,res).catch(next); };
export function createUsersRouter(service: UsersService, auth: AuthService): express.Router {
  const router = express.Router();
  // Keep this router's parsers/Origin checks scoped to its own resources.
  // Unknown API routes must reach the application's 404 handler.
  router.use((req, _res, next) => {
    if (req.path !== '/me/profile' && !/^\/users(?:\/|$)/.test(req.path)) return next('router');
    next();
  });
  router.use((req, _res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      (!auth.config.origins.includes(req.headers.origin ?? '') || req.headers['sec-fetch-site'] === 'cross-site')) return next(new ApiError(403, 'ORIGIN_DENIED', 'Origin not allowed'));
    next();
  });
  router.use(express.json({ limit: '4kb', strict: true, inflate: false }));
  const id = (req: Request) => { if (req.params.id.length !== 36 || !uuid.test(req.params.id)) throw new ApiError(400, 'INVALID_ID', 'Invalid user ID'); return req.params.id.toLowerCase(); };
  const revision = (req: Request): string => {
    const header = req.headers['if-match'];
    if (header === undefined) throw new ApiError(428, 'REVISION_REQUIRED', 'If-Match required');
    if (typeof header !== 'string' || !/^(?:"[1-9][0-9]*"|[1-9][0-9]*)$/.test(header)) throw new ApiError(400, 'INVALID_REVISION', 'Invalid revision');
    const value = header.replace(/"/g, '');
    if (BigInt(value) > BigInt('9223372036854775807')) throw new ApiError(400, 'INVALID_REVISION', 'Invalid revision');
    if (req.body?.revision !== undefined && req.body.revision !== value) throw new ApiError(400, 'INVALID_REVISION', 'Revision must match header');
    return value;
  };
  const body = (req: Request, allowed: string[], required: string[] = []): UserInput => {
    if (!req.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
    const value = req.body;
    if (!value || Array.isArray(value) || typeof value !== 'object' || Object.keys(value).some(k=>!allowed.includes(k)) || required.some(k=>value[k]===undefined)) {
      throw new ApiError(400, 'INVALID_INPUT', 'Invalid request fields');
    }
    for (const [key, entry] of Object.entries(value)) {
      if (key === 'enabled') { if (typeof entry !== 'boolean') throw new ApiError(400,'INVALID_INPUT','Invalid enabled value'); continue; }
      if (entry === null && ['cargo','telefono','correoInstitucional'].includes(key)) continue;
      if (typeof entry !== 'string' || !entry.trim() || entry.length > (key === 'motivo' ? 500 : 200)) throw new ApiError(400,'INVALID_INPUT','Invalid field format');
    }
    if (value.dni !== undefined && (value.dni.length !== 8 || !/^[0-9]{8}$/.test(value.dni))) throw new ApiError(400,'INVALID_INPUT','Invalid DNI format');
    if (value.correoInstitucional != null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.correoInstitucional)) throw new ApiError(400,'INVALID_INPUT','Invalid contact format');
    return value;
  };
  const send = (res: Response, data: any, status = 200) => {
    const revision = data.revision ?? data.usuario?.revision;
    if (revision) res.setHeader('ETag', '"' + revision + '"');
    res.status(status).json({ data, meta: { requestId: res.locals.requestId, ...(revision ? { revision } : {}) } });
  };
  router.get('/users', asyncRoute(async (req,res) => {
    if (Object.keys(req.query).some(k=>!['limit','cursor','rol','habilitado'].includes(k))) throw new ApiError(400,'INVALID_FILTER','Invalid filter');
    const { limit='20', cursor, rol, habilitado } = req.query;
    if (typeof limit !== 'string' || !/^[0-9]+$/.test(limit) || +limit<1 || +limit>100 ||
      (cursor !== undefined && (typeof cursor !== 'string' || cursor.length !== 36 || !uuid.test(cursor))) ||
      (rol !== undefined && (typeof rol !== 'string' || !['SUPERADMIN','ADMIN','UNIVERSIDAD','EXPERTO'].includes(rol))) ||
      (habilitado !== undefined && !['true','false'].includes(habilitado as string))) throw new ApiError(400,'INVALID_FILTER','Invalid filter');
    send(res,await service.list(requestToken(req),res.locals.requestId,+limit,cursor as string|undefined,rol as string|undefined,habilitado===undefined?undefined:habilitado==='true'));
  }));
  router.post('/users', asyncRoute(async(req,res)=>{
    const input=body(req,['dni','nombres','apellidos','rol','cargo','telefono','correoInstitucional','universidadId'],['dni','nombres','apellidos','rol']);
    if (req.body.universidadId!==undefined && req.body.rol!=='UNIVERSIDAD') throw new ApiError(400,'INVALID_INPUT','Membership is not editable');
    send(res,await service.create(requestToken(req),res.locals.requestId,input),201);
  }));
  router.get('/users/:id',asyncRoute(async(req,res)=>send(res,await service.get(requestToken(req),res.locals.requestId,id(req)))));
  router.patch('/users/:id',asyncRoute(async(req,res)=>{
    const input=body(req,['nombres','apellidos','cargo','telefono','correoInstitucional','revision']);
    send(res,await service.patch(requestToken(req),res.locals.requestId,id(req),input,revision(req)));
  }));
  router.put('/users/:id/superadmin',asyncRoute(async(req,res)=>{
    send(res,await service.promoteToSuperadmin(requestToken(req),res.locals.requestId,id(req),revision(req)));
  }));
  router.put('/users/:id/enabled',asyncRoute(async(req,res)=>{
    const input=body(req,['enabled','motivo','revision'],['enabled','motivo']);
    send(res,await service.enabled(requestToken(req),res.locals.requestId,id(req),input,revision(req)));
  }));
  router.post('/users/:id/password-resets',asyncRoute(async(req,res)=>{
    body(req,['motivo','revision'],['motivo']);
    send(res,await service.reset(requestToken(req),res.locals.requestId,id(req),revision(req)));
  }));
  router.patch('/me/profile',asyncRoute(async(req,res)=>{
    const input=body(req,['cargo','telefono','correoInstitucional','revision']);
    send(res,await service.patch(requestToken(req),res.locals.requestId,undefined,input,revision(req),true));
  }));
  return router;
}
