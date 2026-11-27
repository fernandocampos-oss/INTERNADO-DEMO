import type { DataSource } from 'typeorm';
import * as XLSX from 'xlsx';
import { AuthService } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import { persistAudit, canonicalAuditActions } from '../services/audit-persistence';
import type { AuditEvent } from '../services/audit';
import type { AuditExportResult, AuditQueryFilters } from './audit.types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_ROLES = new Set(['ADMIN', 'UNIVERSIDAD', 'EXPERTO']);
const ALLOWED_RESULTADOS = new Set(['SUCCESS', 'DENIED', 'FAILED']);
const ALLOWED_ACTIONS = new Set(canonicalAuditActions);
const MAX_EXPORT_RECORDS = 5000;

export class AuditExportService {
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

  private sanitizeForSpreadsheet(val: unknown): string {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (/^[=+@\-\t\r]/.test(str)) {
      return `'${str}`;
    }
    return str;
  }

  private assertToken(token: string | undefined): string {
    if (!token) throw new ApiError(401, 'UNAUTHORIZED', 'Missing authorization token');
    return token;
  }

  async exportXlsx(
    token: string | undefined,
    filters: AuditQueryFilters,
    requestId: string,
  ): Promise<AuditExportResult> {
    const actor = await this.auth.resolve(this.assertToken(token));
    if (actor.type !== 'NORMAL') {
      throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    }

    if (actor.user.rol_codigo !== 'SUPERADMIN' && actor.user.rol_codigo !== 'ADMIN') {
      throw new ApiError(403, 'FORBIDDEN', 'Access denied to audit export');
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
      throw new ApiError(400, 'INVALID_FILTER', "Parameter 'accion' must be an allowed audit action");
    }

    const desdeDate = this.validateDate(filters.desde, 'desde');
    const hastaDate = this.validateDate(filters.hasta, 'hasta');

    // Build parameterized query (up to 5,001 rows to detect if limit is reached)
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

    params.push(MAX_EXPORT_RECORDS + 1);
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

    const limitReached = rawRows.length > MAX_EXPORT_RECORDS;
    const rows = limitReached ? rawRows.slice(0, MAX_EXPORT_RECORDS) : rawRows;

    const exportRows = rows.map((r: any) => ({
      'FECHA_HORA': r.ocurrido_at ? new Date(r.ocurrido_at).toISOString().replace('T', ' ').substring(0, 19) : '',
      'RESULTADO': this.sanitizeForSpreadsheet(r.resultado),
      'ACCION': this.sanitizeForSpreadsheet(r.accion),
      'ROL': this.sanitizeForSpreadsheet(r.rol_snapshot),
      'ACTOR_DNI': this.sanitizeForSpreadsheet(r.actor_dni ?? ''),
      'ACTOR_NOMBRE': this.sanitizeForSpreadsheet(r.actor_nombres ? `${r.actor_nombres} ${r.actor_apellidos}`.trim() : ''),
      'PROCESO_ID': this.sanitizeForSpreadsheet(r.proceso_id ?? ''),
      'OBJETO_TIPO': this.sanitizeForSpreadsheet(r.objeto_tipo ?? ''),
      'OBJETO_ID': this.sanitizeForSpreadsheet(r.objeto_id ?? ''),
      'REQUEST_ID': this.sanitizeForSpreadsheet(r.request_id ?? ''),
      'DETALLE_SEGURO': this.sanitizeForSpreadsheet(JSON.stringify(r.detalle_seguro ?? {})),
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportRows);

    worksheet['!cols'] = [
      { wch: 20 }, // FECHA_HORA
      { wch: 12 }, // RESULTADO
      { wch: 35 }, // ACCION
      { wch: 15 }, // ROL
      { wch: 12 }, // ACTOR_DNI
      { wch: 30 }, // ACTOR_NOMBRE
      { wch: 38 }, // PROCESO_ID
      { wch: 22 }, // OBJETO_TIPO
      { wch: 38 }, // OBJETO_ID
      { wch: 38 }, // REQUEST_ID
      { wch: 25 }, // DETALLE_SEGURO
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Auditoria');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    // Audit export action for ADMIN actor (SUPERADMIN produces 0 events)
    if (actor.user.rol_codigo === 'ADMIN') {
      try {
        await this.source.transaction(async (manager) => {
          const auditEvent: AuditEvent = {
            actor: { id: actor.user.id, role: actor.user.rol_codigo },
            action: 'audit.export',
            outcome: 'SUCCESS',
            requestId,
            processId: filters.procesoId,
            resourceType: 'auditoria',
            occurredAt: this.clock.now(),
          };
          await this.audit(manager, auditEvent);
        });
      } catch {
        // Audit recording failure must not break valid export response
      }
    }

    const timestampStr = this.clock.now().toISOString().replace(/[-:T]/g, '').substring(0, 14);
    const fileName = `auditoria_integridad_${timestampStr}.xlsx`;

    return {
      buffer,
      fileName,
      totalExported: exportRows.length,
      limitReached,
    };
  }
}
