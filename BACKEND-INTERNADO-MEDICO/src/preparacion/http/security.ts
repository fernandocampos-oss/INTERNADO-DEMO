import type { Request, Response, NextFunction, RequestHandler } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface SecurityConfig {
  allowedOrigins?: string[];
  enableHsts?: boolean;
  rateLimitDisabled?: boolean;
  rateLimitGlobalMax?: number;
  rateLimitLoginMax?: number;
  rateLimitDownloadsMax?: number;
}

export function readSecurityConfig(env: NodeJS.ProcessEnv = process.env): SecurityConfig {
  const isProd = env.NODE_ENV === 'production';
  const isTest = env.NODE_ENV === 'test';

  const defaultInstitutionalOrigins = [
    'http://localhost:4200',
    'http://127.0.0.1:4200',
    'https://appsqa.essalud.gob.pe',
    'https://apps.essalud.gob.pe',
  ];

  let allowedOrigins: string[];
  if (env.PREPARACION_ALLOWED_ORIGINS) {
    const configured = env.PREPARACION_ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
    allowedOrigins = Array.from(new Set([...configured, ...defaultInstitutionalOrigins]));
  } else {
    allowedOrigins = defaultInstitutionalOrigins;
  }

  return {
    allowedOrigins,
    enableHsts: isProd && env.ENABLE_HSTS === 'true',
    rateLimitDisabled: env.DISABLE_RATE_LIMIT === 'true' || (!isProd && env.ENABLE_RATE_LIMIT !== 'true'),
    rateLimitGlobalMax: Number(env.PREPARACION_RATE_LIMIT_GLOBAL) || 120,
    rateLimitLoginMax: Number(env.PREPARACION_RATE_LIMIT_LOGIN) || 5,
    rateLimitDownloadsMax: Number(env.PREPARACION_RATE_LIMIT_DOWNLOADS) || 6,
  };
}

export function createSecurityHeaders(config: SecurityConfig): RequestHandler {
  const helmetMiddleware = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    xContentTypeOptions: true,
    xFrameOptions: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: config.enableHsts
      ? { maxAge: 31536000, includeSubDomains: true, preload: false }
      : false,
  });

  return (req: Request, res: Response, next: NextFunction) => {
    helmetMiddleware(req, res, () => {
      // Ensure universal no-store cache control for preparation API
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      next();
    });
  };
}

export function createCorsHandler(config: SecurityConfig): RequestHandler {
  const allowed = new Set(config.allowedOrigins ?? []);

  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;

    if (origin && allowed.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, If-Match, X-Request-ID, Idempotency-Key',
      );
      res.setHeader(
        'Access-Control-Expose-Headers',
        'ETag, X-Request-ID, X-Total-Exported, X-Limit-Reached',
      );
    }

    if (req.method === 'OPTIONS') {
      if (origin && !allowed.has(origin)) {
        res.status(403).end();
        return;
      }
      res.status(204).end();
      return;
    }

    next();
  };
}

/**
 * Rate Limiting Configuration Note (Architecture & Production Readiness):
 * The default in-memory store in `express-rate-limit` tracks IP windows in process memory.
 * This is effective and self-contained for single-replica instances, containerized workloads,
 * dev, test, and QA environments.
 * In a multi-node / multi-replica production cluster behind a load balancer, rate limits
 * must be enforced either at the reverse proxy / API Gateway layer (e.g., NGINX, Traefik, AWS WAF)
 * or via an external distributed store (such as Redis with `rate-limit-redis`).
 */
export function createRateLimiters(config: SecurityConfig) {
  if (config.rateLimitDisabled) {
    const passThrough: RequestHandler = (_req, _res, next) => next();
    return {
      global: passThrough,
      login: passThrough,
      downloads: passThrough,
    };
  }

  const standardResponse = (message: string, code: string) => (req: Request, res: Response) => {
    res.status(429).json({
      error: { code, message },
      meta: { requestId: res.locals.requestId },
    });
  };

  const globalLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: config.rateLimitGlobalMax ?? 120,
    standardHeaders: true,
    legacyHeaders: false,
    handler: standardResponse('Too many requests, please try again later', 'TOO_MANY_REQUESTS'),
  });

  const loginLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: config.rateLimitLoginMax ?? 5,
    standardHeaders: true,
    legacyHeaders: false,
    handler: standardResponse('Too many login attempts, please try again later', 'TOO_MANY_LOGIN_ATTEMPTS'),
  });

  const downloadsLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: config.rateLimitDownloadsMax ?? 6,
    standardHeaders: true,
    legacyHeaders: false,
    handler: standardResponse('Download rate limit exceeded, please try again later', 'DOWNLOAD_RATE_EXCEEDED'),
  });

  return {
    global: globalLimiter,
    login: loginLimiter,
    downloads: downloadsLimiter,
  };
}
