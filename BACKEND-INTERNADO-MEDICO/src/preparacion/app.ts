import express from 'express';
import { randomUUID } from 'crypto';
import { createUsersRouter } from './users/router';
import type { UsersService } from './users/users.service';
import { createAuthRouter } from './auth/router';
import type { AuthService } from './auth/auth.service';
import type { LoginLimiter } from './auth/login-limiter';
import { createUniversitiesRouter } from './universities/router';
import type { UniversitiesService } from './universities/universities.service';
import { createContentsRouter } from './contents/router';
import type { ContentsService } from './contents/contents.service';
import { createCategoriesRouter } from './categories/router';
import type { CategoriesService } from './categories/categories.service';
import { createProcessesRouter } from './processes/router';
import type { ProcessesService } from './processes/processes.service';
import { createAuditRouter } from './audit/router';
import type { AuditQueryService } from './audit/audit-query.service';
import type { AuditExportService } from './audit/audit-export.service';
import { createErrorHandler, TechnicalLogger, technicalLogger } from './http/errors';
import { Clock, SystemClock } from './services/clock';
import {
  createCorsHandler,
  createRateLimiters,
  createSecurityHeaders,
  readSecurityConfig,
  SecurityConfig,
} from './http/security';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface PreparacionAppOptions {
  users?: UsersService;
  universities?: UniversitiesService;
  contents?: ContentsService;
  categories?: CategoriesService;
  processes?: ProcessesService;
  audit?: { query: AuditQueryService; export: AuditExportService };
  auth?: { service: AuthService; limiter: LoginLimiter };
  databaseReady?: () => Promise<boolean>;
  readinessCheck?: () => Promise<{ ready: boolean; reasons: string[] }>;
  clock?: Clock;
  logger?: TechnicalLogger;
  securityConfig?: SecurityConfig;
  standalone?: boolean;
}

export function createPreparacionRouter(options: PreparacionAppOptions = {}): express.Router {
  const clock = options.clock ?? new SystemClock();
  const databaseReady = options.databaseReady ?? (async () => false);
  const secConfig = options.securityConfig ?? readSecurityConfig();
  const logger = options.logger ?? technicalLogger;

  const router = express.Router();

  // Request ID extraction and validation (Anti-spoofing) scoped strictly to /api/preparacion/v1
  router.use((request, response, next) => {
    const incoming = request.headers['x-request-id'];
    const isValid = typeof incoming === 'string' && UUID_REGEX.test(incoming);
    response.locals.requestId = isValid ? incoming : randomUUID();
    response.setHeader('X-Request-ID', response.locals.requestId);
    next();
  });

  // Security Headers & CORS scoped strictly to /api/preparacion/v1
  router.use(createSecurityHeaders(secConfig));
  router.use(createCorsHandler(secConfig));

  // Rate Limiting
  const rateLimiters = createRateLimiters(secConfig);
  router.use(rateLimiters.global);

  // Structured Technical Request Logging
  router.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const durationMs = Date.now() - start;
      logger.log?.({
        timestamp: clock.now().toISOString(),
        level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
        requestId: res.locals.requestId,
        route: req.baseUrl + req.path,
        method: req.method,
        status: res.statusCode,
        durationMs,
      });
    });
    next();
  });

  // GET /health - Liveness probe (verifies process is alive and responsive)
  // Pure Node liveness: zero dependency on PostgreSQL, migrations, KMS or external services
  router.get('/health', (_request, response) => {
    response.status(200).json({
      data: {
        status: 'ok',
        checkedAt: clock.now().toISOString(),
      },
      meta: { requestId: response.locals.requestId },
    });
  });

  // GET /ready - Readiness probe (checks DB, migrations, crypto)
  router.get('/ready', async (_request, response, next) => {
    try {
      if (options.readinessCheck) {
        const result = await options.readinessCheck();
        if (result.ready) {
          response.status(200).json({
            status: 'ready',
            meta: { requestId: response.locals.requestId },
          });
        } else {
          response.status(503).json({
            status: 'degraded',
            reasons: result.reasons,
            meta: { requestId: response.locals.requestId },
          });
        }
        return;
      }

      // Default readiness check using databaseReady probe
      let isDbReady = false;
      try {
        isDbReady = await databaseReady();
      } catch {
        isDbReady = false;
      }

      if (isDbReady) {
        response.status(200).json({
          status: 'ready',
          meta: { requestId: response.locals.requestId },
        });
      } else {
        response.status(503).json({
          status: 'degraded',
          reasons: ['DATABASE_UNAVAILABLE'],
          meta: { requestId: response.locals.requestId },
        });
      }
    } catch (err) {
      next(err);
    }
  });

  // Specific rate-limited sensitive endpoints
  router.use('/auth/login', rateLimiters.login);
  router.use('/processes/:id/exam/document', rateLimiters.downloads);
  router.use('/processes/:id/exam/answer-key', rateLimiters.downloads);
  router.use('/processes/:id/traceability/export', rateLimiters.downloads);
  router.use('/processes/:id/traceability/answer-key-template', rateLimiters.downloads);
  router.use('/audit/export', rateLimiters.downloads);

  // Mount Feature Routers
  if (options.auth) router.use('/auth', createAuthRouter(options.auth.service, options.auth.limiter));
  if (options.users && options.auth) router.use(createUsersRouter(options.users, options.auth.service));
  if (options.universities && options.auth) router.use(createUniversitiesRouter(options.universities, options.auth.service));
  if (options.contents && options.auth) router.use(createContentsRouter(options.contents, options.auth.service));
  if (options.categories && options.auth) router.use(createCategoriesRouter(options.categories, options.auth.service));
  if (options.processes && options.auth) router.use(createProcessesRouter(options.processes, options.auth.service));
  if (options.audit && options.auth) router.use(createAuditRouter(options.audit.query, options.audit.export, options.auth.service));

  // 404 handler strictly for /api/preparacion/v1 sub-routes
  router.use((_request, response) => {
    response.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Route not found' },
      meta: { requestId: response.locals.requestId },
    });
  });

  // Standardized error handler for /api/preparacion/v1
  router.use(createErrorHandler(logger));

  return router;
}

export function createPreparacionApp(options: PreparacionAppOptions = {}): express.Express {
  const app = express();
  const logger = options.logger ?? technicalLogger;

  app.disable('x-powered-by');

  const router = createPreparacionRouter(options);
  app.use('/api/preparacion/v1', router);

  if (options.standalone !== false) {
    // Top-level 404 handler for standalone server/tests
    app.use((_request, response) => {
      response.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Route not found' },
        meta: { requestId: response.locals.requestId },
      });
    });

    // Standardized error handler
    app.use(createErrorHandler(logger));
  }

  return app;
}