export interface AuditQueryFilters {
  procesoId?: string;
  actorId?: string;
  rol?: string;
  accion?: string;
  resultado?: 'SUCCESS' | 'DENIED' | 'FAILED';
  objetoTipo?: string;
  objetoId?: string;
  desde?: string; // ISO 8601
  hasta?: string; // ISO 8601
  requestId?: string;
  limit?: number; // 1..100, default 50
  cursor?: string; // base64 URL-safe encoding { ocurridoAt, id }
}

export interface AuditEventDto {
  id: string;
  actorId: string | null;
  actorNombre: string | null;
  actorDni: string | null;
  rolSnapshot: string;
  accion: string;
  procesoId: string | null;
  objetoTipo: string;
  objetoId: string | null;
  resultado: 'SUCCESS' | 'DENIED' | 'FAILED';
  ocurridoAt: string;
  requestId: string;
  detalleSeguro: Record<string, unknown>;
}

export interface AuditCursorPayload {
  ocurridoAt: string;
  id: string;
}

export interface AuditQueryResponse {
  data: AuditEventDto[];
  meta: {
    limit: number;
    nextCursor: string | null;
    hasMore: boolean;
    requestId: string;
  };
}

export interface AuditExportResult {
  buffer: Buffer;
  fileName: string;
  totalExported: number;
  limitReached: boolean;
}
