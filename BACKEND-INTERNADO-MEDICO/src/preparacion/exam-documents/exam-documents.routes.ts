import type express from 'express';
import { ApiError } from '../http/api-error';
import { ExamDocumentsService } from './exam-documents.service';
import { requestToken } from '../auth/router';

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractToken(req: express.Request): string {
  const fromCookie = requestToken(req);
  if (fromCookie) return fromCookie;
  return req.headers.authorization?.replace(/^Bearer\s+/i, '') || '';
}

export function registerExamDocumentsRoutes(router: express.Router, service: ExamDocumentsService): void {
  // 1. GET /processes/:id/exam/document
  router.get('/processes/:id/exam/document', async (req, res, next) => {
    try {
      const processId = req.params.id;
      if (!uuidRegex.test(processId)) {
        throw new ApiError(400, 'INVALID_INPUT', 'Invalid process ID format');
      }
      const token = extractToken(req);
      const result = await service.getExamDocument(token, processId, res.locals.requestId);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
      res.setHeader('X-Payload-SHA256', result.sha256);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.status(200).send(result.buffer);
    } catch (err) {
      next(err);
    }
  });

  router.get('/processes/:id/exam/document/docx', async (req, res, next) => {
    try {
      const processId = req.params.id;
      if (!uuidRegex.test(processId)) throw new ApiError(400, 'INVALID_INPUT', 'Invalid process ID format');
      const result = await service.getExamDocument(extractToken(req), processId, res.locals.requestId, 'docx');
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
      res.setHeader('X-Payload-SHA256', result.sha256);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.status(200).send(result.buffer);
    } catch (err) {
      next(err);
    }
  });

  // 2. GET /processes/:id/exam/answer-key (Strictly SUPERADMIN, Mode B only)
  router.get('/processes/:id/exam/answer-key', async (req, res, next) => {
    try {
      const processId = req.params.id;
      if (!uuidRegex.test(processId)) {
        throw new ApiError(400, 'INVALID_INPUT', 'Invalid process ID format');
      }
      const token = extractToken(req);
      const result = await service.getExamAnswerKey(token, processId, res.locals.requestId);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
      res.setHeader('X-Payload-SHA256', result.sha256);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.status(200).send(result.buffer);
    } catch (err) {
      next(err);
    }
  });
}
