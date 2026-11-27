import type { DataSource } from 'typeorm';
import { AuthService } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import { persistAudit, canonicalAuditActions } from '../services/audit-persistence';
import type { AuditEvent } from '../services/audit';
import type {
  AuditCursorPayload,
  AuditEventDto,
  AuditQueryFilters,
  AuditQueryResponse,
} from './audit.types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_ROLES = new Set(['ADMIN', 'UNIVERSIDAD', 'EXPERTO']);
const ALLOWED_RESULTADOS = new Set(['SUCCESS', 'DENIED', 'FAILED']);
const ALLOWED_ACTIONS = new Set(canonicalAuditActions);

export class AuditQueryService {
  constructor(
    private readonly source: DataSource,
    private readonly auth: AuthService,
    private readonly clock: Clock,
    private readonly audit: typeof persistAudit = persistAudit,
  ) {}

  private validateUuid(value: string | undefined, paramName: string): void {
    if (value !== undefined && !UUID_REGEX.test(value)) {
      throw new ApiError(400, 'INVALID_FILTER', `Parameter '${paramName}' must be a valid UUID`);
    }
  }

  private validateDate(value: string | undefined, paramName: string): Date | undefined {
    if (value === undefined) return undefined;
    const parsed = new Date(value);
    if (isNaN(parsed.getTime())) {
      throw new ApiError(400, 'INVALID_FILTER', `Parameter '${paramName}' must be a valid ISO 8601 date`);
    }
    return parsed;
  }

  private decodeCursor(cursor: string): AuditCursorPayload {
    try {
      const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
      const parsed = JSON.parse(decoded) as AuditCursorPayload;
      if (!parsed || typeof parsed.ocurridoAt !== 'string' || typeof parsed.id !== 'string') {
        throw new Error('Malformed cursor payload');
      }
      const date = new Date(parsed.ocurridoAt);
      if (isNaN(date.getTime()) || !UUID_REGEX.test(parsed.id)) {
        throw new Error('Invalid cursor attributes');
      }
      return parsed;
    } catch {
      throw new ApiError(400, 'INVALID_CURSOR', 'Invalid pagination cursor');
    }
  }

  private encodeCursor(payload: AuditCursorPayload): string {
    return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  }

  private assertToken(token: string | undefined): string {
    if (!token) throw new ApiError(401, 'UNAUTHORIZED', 'Missing authorization token');
    return token;
  }

  async list(
    token: string | undefined,
    filters: AuditQueryFilters,
    requestId: string,
  ): Promise<AuditQueryResponse> {
    const actor = await this.auth.resolve(this.assertToken(token));
    if (actor.type !== 'NORMAL') {
      throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    }

    if (actor.user.rol_codigo !== 'SUPERADMIN' && actor.user.rol_codigo !== 'ADMIN') {
      throw new ApiError(403, 'FORBIDDEN', 'Access denied to audit queries');
    }

    // Validate limit
    let limit = 50;
    if (filters.limit !== undefined) {
      if (typeof filters.limit !== 'number' || isNaN(filters.limit) || filters.limit < 1 || filters.limit > 100) {
        throw new ApiError(400, 'INVALID_FILTER', "Parameter 'limit' must be an integer between 1 and 100");
      }
      limit = Math.floor(filters.limit);
    }

    // Validate filters
    this.validateUuid(filters.procesoId, 'procesoId');
    this.validateUuid(filters.actorId, 'actorId');
    this.validateUuid(filters.objetoId, 'objetoId');
    this.validateUuid(filters.requestId, 'requestId');

    if (filters.rol !== undefined && !ALLOWED_ROLES.has(filters.rol)) {
      throw new ApiError(400, 'INVALID_FILTER', "Parameter 'rol' must be one of: ADMIN, UNIVERSIDAD, EXPERTO");
    }

    if (filters.resultado !== undefined && !ALLOWED_RESULTADOS.has(filters.resultado)) {
      throw new ApiError(400, 'INVALID_FILTER', "Parameter 'resultado' must be one of: SUCCESS, DENIED, FAILED");
    }

    if (filters.accion !== undefined && !ALLOWED_ACTIONS.has(filters.accion)) {
      throw new ApiError(400, 'INVALID_FILTER', `Parameter 'accion' must be an allowed audit action`);
    }

    const desdeDate = this.validateDate(filters.desde, 'desde');
    const hastaDate = this.validateDate(filters.hasta, 'hasta');

    let cursorPayload: AuditCursorPayload | undefined;
    if (filters.cursor) {
      cursorPayload = this.decodeCursor(filters.cursor);
    }

    // Build parameterized query
    const params: unknown[] = [];
    const whereClauses: string[] = [];

    if (filters.procesoId) {
      params.push(filters.procesoId);
      whereClauses.push(`ea.proceso_id = $${params.length}`);
    }

    if (filters.actorId) {
      params.push(filters.actorId);
      whereClauses.push(`ea.actor_id = $${params.length}`);
    }

    if (filters.rol) {
      params.push(filters.rol);
      whereClauses.push(`ea.rol_snapshot = $${params.length}`);
    }

    if (filters.accion) {
      params.push(filters.accion);
      whereClauses.push(`ea.accion = $${params.length}`);
    }

    if (filters.resultado) {
      params.push(filters.resultado);
      whereClauses.push(`ea.resultado = $${params.length}`);
    }

    if (filters.objetoTipo) {
      params.push(filters.objetoTipo);
      whereClauses.push(`ea.objeto_tipo = $${params.length}`);
    }

    if (filters.objetoId) {
      params.push(filters.objetoId);
      whereClauses.push(`ea.objeto_id = $${params.length}`);
    }

    if (filters.requestId) {
      params.push(filters.requestId);
      whereClauses.push(`ea.request_id = $${params.length}`);
    }

    if (desdeDate) {
      params.push(desdeDate);
      whereClauses.push(`ea.ocurrido_at >= $${params.length}`);
    }

    if (hastaDate) {
      params.push(hastaDate);
      whereClauses.push(`ea.ocurrido_at <= $${params.length}`);
    }

    if (cursorPayload) {
      params.push(new Date(cursorPayload.ocurridoAt));
      const fechaIdx = params.length;
      params.push(cursorPayload.id);
      const idIdx = params.length;
      whereClauses.push(`(ea.ocurrido_at < $${fechaIdx} OR (ea.ocurrido_at = $${fechaIdx} AND ea.id < $${idIdx}))`);
    }

    params.push(limit + 1);
    const limitIdx = params.length;

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const sql = `
      SELECT
        ea.id,
        ea.actor_id,
        ea.rol_snapshot,
        ea.accion,
        ea.proceso_id,
        ea.objeto_tipo,
        ea.objeto_id,
        ea.resultado,
        ea.ocurrido_at,
        ea.request_id,
        ea.detalle_seguro,
        ua.nombres AS actor_nombres,
        ua.apellidos AS actor_apellidos,
        ua.dni AS actor_dni
      FROM preparacion.evento_auditoria ea
      LEFT JOIN preparacion.usuario_aplicacion ua ON ea.actor_id = ua.id
      ${whereSql}
      ORDER BY ea.ocurrido_at DESC, ea.id DESC
      LIMIT $${limitIdx}
    `;

    const rawRows = await this.source.query(sql, params);

    const hasMore = rawRows.length > limit;
    const rows = hasMore ? rawRows.slice(0, limit) : rawRows;

    let nextCursor: string | null = null;
    if (hasMore && rows.length > 0) {
      const lastRow = rows[rows.length - 1];
      nextCursor = this.encodeCursor({
        ocurridoAt: new Date(lastRow.ocurrido_at).toISOString(),
        id: lastRow.id,
      });
    }

    const data: AuditEventDto[] = rows.map((r: any) => ({
      id: r.id,
      actorId: r.actor_id ?? null,
      actorNombre: r.actor_nombres ? `${r.actor_nombres} ${r.actor_apellidos}`.trim() : null,
      actorDni: r.actor_dni ?? null,
      rolSnapshot: r.rol_snapshot,
      accion: r.accion,
      procesoId: r.proceso_id ?? null,
      objetoTipo: r.objeto_tipo,
      objetoId: r.objeto_id ?? null,
      resultado: r.resultado,
      ocurridoAt: new Date(r.ocurrido_at).toISOString(),
      requestId: r.request_id,
      detalleSeguro: r.detalle_seguro ?? {},
    }));

    // Audit query action for ADMIN actor (SUPERADMIN produces 0 events)
    if (actor.user.rol_codigo === 'ADMIN') {
      try {
        await this.source.transaction(async (manager) => {
          const auditEvent: AuditEvent = {
            actor: { id: actor.user.id, role: actor.user.rol_codigo },
            action: 'audit.list',
            outcome: 'SUCCESS',
            requestId,
            processId: filters.procesoId,
            resourceType: 'auditoria',
            occurredAt: this.clock.now(),
          };
          await this.audit(manager, auditEvent);
        });
      } catch {
        // Audit recording failure must not break valid response read
      }
    }

    return {
      data,
      meta: {
        limit,
        nextCursor,
        hasMore,
        requestId,
      },
    };
  }

  getAvailableActions(): string[] {
    return canonicalAuditActions;
  }
}
