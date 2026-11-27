import type express from 'express';
import type { Request, Response, NextFunction } from 'express';
import type { ProcessesService } from '../processes.service';

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ProcessRouteHelpers {
  id: (req: Request) => string;
  overrideId: (req: Request) => string;
  expertId: (req: Request) => string;
  observacionId: (req: Request) => string;
  procesoCategoriaId: (req: Request) => string;
  questionId: (req: Request) => string;
  extractIdempotencyKey: (req: Request) => string | undefined;
  revision: (req: Request) => string;
  send: (res: Response, data: any, status?: number) => void;
  asyncRoute: (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => void;
  handleUpload: (req: Request, res: Response, next: NextFunction) => void;
  requestToken: (req: Request) => string;
}
