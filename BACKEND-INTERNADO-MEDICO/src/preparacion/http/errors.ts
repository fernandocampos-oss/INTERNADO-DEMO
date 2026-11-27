import type { ErrorRequestHandler } from 'express';
import { ApiError } from './api-error';
export { ApiError } from './api-error';

export type TechnicalEvent = 'HTTP_UNEXPECTED_ERROR' | 'START_FAILED' | 'SHUTDOWN_FAILED';

export interface TechnicalLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  requestId?: string;
  actorId?: string;
  processId?: string;
  route?: string;
  method?: string;
  status?: number;
  durationMs?: number;
  errorCode?: string;
  message?: string;
}

export interface TechnicalLogger {
  error(event: TechnicalEvent, requestId?: string): void;
  log?(entry: TechnicalLogEntry): void;
}

// Allowlisted events and server-generated UUID only. No bodies, URLs, actors or errors.
export const technicalLogger: TechnicalLogger = {
  error: (event, requestId) => console.error(JSON.stringify({ event, ...(requestId ? { requestId } : {}) })),
  log: (entry) => console.log(JSON.stringify(entry)),
};

export function createErrorHandler(logger: TechnicalLogger): ErrorRequestHandler {
  return (_error, _request, response, next) => {
    const requestId = response.locals.requestId as string;
    if (!response.headersSent) {
      const parsing = _error?.type;
      const known = _error instanceof ApiError ? _error :
        parsing === 'entity.parse.failed' ? new ApiError(400, 'INVALID_JSON', 'Invalid JSON') :
        parsing === 'entity.too.large' ? new ApiError(413, 'BODY_TOO_LARGE', 'Request body too large') :
        ['encoding.unsupported', 'charset.unsupported'].includes(parsing) ? new ApiError(415, 'UNSUPPORTED_ENCODING', 'Unsupported encoding') : undefined;
      if (known) {
        response.status(known.status).json({
          error: {
            code: known.code,
            message: known.message,
            ...(known.details !== undefined ? { details: known.details } : {}),
          },
          meta: { requestId },
        });
        return;
      }
    }
    logger.error('HTTP_UNEXPECTED_ERROR', requestId);
    if (response.headersSent) {
      // Do not forward the original error to Express's default stack-reporting handler.
      response.destroy();
      return;
    }
    response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' }, meta: { requestId } });
  };
}
