import express, { Request, Response, NextFunction } from 'express';
import type { AuthService } from './auth.service';
import { profile } from './auth.service';
import type { LoginLimiter } from './login-limiter';
import { AuthAuthorization } from './authorization';
import { ApiError } from '../http/api-error';

export const sessionCookieName = 'preparacion_session';
export const sessionCookiePath = '/';
export function cookieOptions(secure: boolean) {
  return { httpOnly: true, secure, sameSite: 'lax' as const, path: sessionCookiePath };
}
export function requestToken(request: Request): string {
  const matches = (request.headers.cookie ?? '').split(';').map(part => part.trim()).filter(part => part.startsWith(sessionCookieName + '='));
  return matches.length === 1 ? matches[0].slice(sessionCookieName.length + 1) : '';
}
const asyncRoute = (handler: (request: Request, response: Response) => Promise<void>) =>
  (request: Request, response: Response, next: NextFunction) => { void handler(request, response).catch(next); };

export function createAuthRouter(auth: AuthService, limiter: LoginLimiter): express.Router {
  const router = express.Router();
  const authorization = new AuthAuthorization();
  const cookies = cookieOptions(auth.config.secureCookie);
  // Exact Origin is required even for login/logout. No CORS wildcard or forwarded identity headers.
  const origin = (request: Request, _response: Response, next: NextFunction) => {
    if (!auth.config.origins.includes(request.headers.origin ?? '') || request.headers['sec-fetch-site'] === 'cross-site') {
      return next(new ApiError(403, 'ORIGIN_DENIED', 'Origin not allowed'));
    }
    next();
  };
  const json = express.json({ limit: '4kb', strict: true, inflate: false });
  const body = (request: Request, keys: string[]) => {
    if (!request.is('application/json')) throw new ApiError(415, 'JSON_REQUIRED', 'JSON request required');
    if (!request.body || Array.isArray(request.body) || typeof request.body !== 'object' ||
      Object.keys(request.body).length !== keys.length || keys.some(key => typeof request.body[key] !== 'string')) {
      throw new ApiError(400, 'INVALID_INPUT', 'Invalid request format');
    }
  };
  // Middleware explicitly continues only after server session resolution succeeds.
  const session = (action: string, normalOnly = false) => (req: Request, res: Response, next: NextFunction) => {
    const run = async () => {
      const identity = await auth.resolve(requestToken(req));
      if (normalOnly && identity.type !== 'NORMAL') throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
      if (!authorization.isAllowed({ actor: { id: identity.user.id, role: identity.user.rol_codigo }, action })) {
        throw new ApiError(403, 'FORBIDDEN', 'Action not allowed');
      }
      res.locals.identity = identity;
      next();
    };
    void run().catch(next);
  };

  router.post('/sessions', origin, json, asyncRoute(async (req, res) => {
    body(req, ['dni', 'password']);
    if (!/^\d{8}$/.test(req.body.dni) || !auth.passwords.validInput(req.body.password)) {
      throw new ApiError(400, 'INVALID_INPUT', 'Invalid request format');
    }
    let allowed: boolean;
    try { allowed = await limiter.consume(req.body.dni, req.socket.remoteAddress ?? 'unknown'); }
    catch { throw new ApiError(503, 'AUTH_UNAVAILABLE', 'Authentication temporarily unavailable'); }
    if (!allowed) {
      const windowMinutes = Math.ceil((auth.config?.rateWindowSeconds ?? 900) / 60);
      throw new ApiError(
        429,
        'RATE_LIMITED',
        `Ha superado el número máximo de intentos permitidos para el DNI ${req.body.dni}. Por seguridad, su acceso ha sido bloqueado temporalmente por ${windowMinutes} minutos.`,
      );
    }
    const result = await auth.login(req.body.dni, req.body.password, res.locals.requestId);
    if (typeof limiter.reset === 'function') {
      await limiter.reset(req.body.dni);
    }
    res.cookie(sessionCookieName, result.token, { ...cookies, expires: result.expiresAt });
    res.status(200).json({ data: result.data, meta: { requestId: res.locals.requestId } });
  }));
  router.get('/me', session('auth.me', true), asyncRoute(async (_req, res) => {
    res.json({ data: profile(res.locals.identity.user), meta: { requestId: res.locals.requestId } });
  }));
  router.post('/password-change', origin, json, session('auth.password-change'), asyncRoute(async (req, res) => {
    body(req, ['actual', 'nueva']);
    if (!auth.passwords.validInput(req.body.actual)) throw new ApiError(400, 'INVALID_INPUT', 'Invalid request format');
    await auth.changePassword(requestToken(req), req.body.actual, req.body.nueva, res.locals.requestId);
    res.clearCookie(sessionCookieName, cookies);
    res.status(204).end();
  }));
  router.delete('/session', origin, asyncRoute(async (req, res) => {
    await auth.logout(requestToken(req), res.locals.requestId);
    res.clearCookie(sessionCookieName, cookies);
    res.status(204).end();
  }));
  return router;
}
