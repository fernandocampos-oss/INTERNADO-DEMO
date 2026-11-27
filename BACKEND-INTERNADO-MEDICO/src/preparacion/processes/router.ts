import { registerProcessLifecycleRoutes } from './routes/process-lifecycle.routes';
import { registerProcessReceptionRoutes } from './routes/process-reception.routes';
import { registerProcessDashboardRoutes } from './routes/process-dashboard.routes';
import { registerProcessExpertsRoutes } from './routes/process-experts.routes';
import { registerProcessSelectionRoutes } from './routes/process-selection.routes';
import { registerProcessReviewRoutes } from './routes/process-review.routes';
import { registerProcessGenerationRoutes } from './routes/process-generation.routes';
import { registerProcessTraceabilityRoutes } from './routes/process-traceability.routes';
import { registerModeBRoutes } from '../mode-b/mode-b.routes';
import { registerExamDocumentsRoutes } from '../exam-documents/exam-documents.routes';
import type { ProcessRouteHelpers } from './routes/route-helpers';
import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { requestToken } from '../auth/router';
import type { AuthService } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import { ProcessesService } from './processes.service';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const asyncRoute = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => {
  void fn(req, res).catch(next);
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
});

const handleUpload = (req: Request, res: Response, next: NextFunction) => {
  upload.single('file')(req, res, (err: any) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new ApiError(413, 'FILE_TOO_LARGE', 'El tamaño del archivo excede el límite permitido de 5 MB'));
      }
      return next(new ApiError(400, 'INVALID_FILE', err.message || 'Error al procesar el archivo subido'));
    }
    next();
  });
};


export function createProcessesRouter(service: ProcessesService, auth: AuthService): express.Router {
  const router = express.Router();

  router.use((req, _res, next) => {
    if (!/^\/processes(?:\/|$)/.test(req.path)) return next('router');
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

  router.use(express.json({ limit: '16kb', strict: true, inflate: false }));

  const id = (req: Request) => {
    if (req.params.id.length !== 36 || !uuid.test(req.params.id)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid process ID');
    }
    return req.params.id.toLowerCase();
  };

  const extractIdempotencyKey = (req: Request): string | undefined => {
    const raw = req.header('Idempotency-Key') || req.header('idempotency-key');
    if (raw === undefined || raw === null) return undefined;
    const key = String(raw).trim();
    if (key.length === 0 || key.length > 128) {
      throw new ApiError(400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key must be non-empty and at most 128 characters');
    }
    return key;
  };


  const overrideId = (req: Request) => {
    if (!req.params.overrideId || req.params.overrideId.length !== 36 || !uuid.test(req.params.overrideId)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid override ID');
    }
    return req.params.overrideId.toLowerCase();
  };

  const expertId = (req: Request) => {
    if (!req.params.expertId || req.params.expertId.length !== 36 || !uuid.test(req.params.expertId)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid expert ID');
    }
    return req.params.expertId.toLowerCase();
  };

  const observacionId = (req: Request) => {
    if (!req.params.observacionId || req.params.observacionId.length !== 36 || !uuid.test(req.params.observacionId)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid observation ID');
    }
    return req.params.observacionId.toLowerCase();
  };

  const procesoCategoriaId = (req: Request) => {
    if (!req.params.procesoCategoriaId || req.params.procesoCategoriaId.length !== 36 || !uuid.test(req.params.procesoCategoriaId)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid process category ID');
    }
    return req.params.procesoCategoriaId.toLowerCase();
  };

  const questionId = (req: Request) => {
    if (!req.params.questionId || req.params.questionId.length !== 36 || !uuid.test(req.params.questionId)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid question ID');
    }
    return req.params.questionId.toLowerCase();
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

  const send = (res: Response, data: any, status = 200) => {
    const rev = data ? data.revision : undefined;
    if (rev) res.setHeader('ETag', '"' + rev + '"');
    res.status(status).json({
      data,
      meta: {
        requestId: res.locals.requestId,
        ...(rev ? { revision: rev } : {}),
      },
    });
  };


  const helpers: ProcessRouteHelpers = {
    id,
    overrideId,
    expertId,
    observacionId,
    procesoCategoriaId,
    questionId,
    extractIdempotencyKey,
    revision,
    send,
    asyncRoute,
    handleUpload,
    requestToken,
  };

  registerProcessLifecycleRoutes(router, service, helpers);
  registerProcessReceptionRoutes(router, service, helpers);
  registerProcessDashboardRoutes(router, service, helpers);
  registerProcessExpertsRoutes(router, service, helpers);
  registerProcessSelectionRoutes(router, service, helpers);
  registerProcessReviewRoutes(router, service, helpers);
  registerProcessGenerationRoutes(router, service, helpers);
  registerProcessTraceabilityRoutes(router, service, helpers);
  registerModeBRoutes(router, service.modeBService);
  registerExamDocumentsRoutes(router, service.examDocumentsService);

  return router;
}
