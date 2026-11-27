import type { DataSource, EntityManager } from 'typeorm';
import * as XLSX from 'xlsx';
import { AuthService } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import type { AuditEvent } from '../services/audit';
import { persistAudit } from '../services/audit-persistence';
import { CryptoService, FailClosedKeyProvider } from '../crypto';
import { ProtectedContent } from '../crypto/crypto.types';
import { AnswerTemplateRow, buildAnswerKeyTemplate } from './answer-key-template';

export interface TraceabilityItemDto {
  numeroFinal: number;
  preguntaVersionId: string;
  preguntaVersionNumero: number;
  loteSha256: string;
  codigoPreguntaSnapshot: string;
  categoria: {
    id: string;
    codigo: string;
    nombre: string;
    orden: number;
  };
  universidad: {
    id: string;
    codigo: string;
    nombre: string;
  };
  lote: {
    id: string;
    numeroVersion: number | null;
    archivoNombre: string;
    cargadoPor: {
      id: string;
      nombres: string;
      apellidos: string;
      numeroDocumento?: string;
    } | null;
    cargadoAt: string;
  };
  esReemplazo: boolean;
  seleccion: {
    experto: {
      id: string;
      nombres: string;
      apellidos: string;
    } | null;
    confirmadaAt: string | null;
  } | null;
  sustitucion: {
    id: string;
    motivo: string;
    sustituidoPor: {
      id: string;
      nombres: string;
      apellidos: string;
    };
    sustituidoAt: string;
    preguntaDescartadaCodigo?: string | null;
  } | null;
  totalObservaciones: number;
}

export interface SelectionHistoryDto {
  id: string;
  estado: 'RESERVADA' | 'LIBERADA' | 'CONFIRMADA';
  experto: { id: string; nombres: string; apellidos: string };
  reservadaAt: string;
  confirmadaAt: string | null;
  liberadaAt: string | null;
}

export interface QuestionLineageDto extends TraceabilityItemDto {
  historialSelecciones: SelectionHistoryDto[];
  procesoId: string;
  examenId: string;
  observaciones: Array<{
    id: string;
    motivo: string;
    estado: string;
    creadoPor: {
      id: string;
      nombres: string;
      apellidos: string;
      rol: string;
    };
    creadoEn: string;
    resueltoPor: {
      id: string;
      nombres: string;
      apellidos: string;
    } | null;
    resolucionMotivo: string | null;
    resueltoEn: string | null;
  }>;
  eventosAuditoria: Array<{
    id: string;
    accion: string;
    ocurridoAt: string;
    resultado: string;
    rol: string;
    actor: {
      nombres: string;
      apellidos: string;
    } | null;
  }>;
}

export interface TraceabilityFilter {
  categoriaId?: string;
  universidadId?: string;
  search?: string;
}

export class TraceabilityService {
  constructor(
    private readonly source: DataSource,
    private readonly auth: AuthService,
    private readonly clock: Clock,
    private readonly audit: typeof persistAudit = persistAudit,
    private readonly cryptoService: CryptoService = new CryptoService(new FailClosedKeyProvider()),
  ) {}

  async exportAnswerKeyTemplate(token: string | undefined, processId: string, requestId: string): Promise<{ buffer: Buffer; fileName: string }> {
    return this.source.transaction(async manager => {
      const actor = await this.assertAdminOrSuperadmin(manager, token);
      const processes = await manager.query('SELECT estado, modo, anio FROM preparacion.proceso_examen WHERE id=$1', [processId]);
      if (!processes.length) throw new ApiError(404, 'PROCESS_NOT_FOUND', 'Proceso no encontrado');
      const process = processes[0];
      if (process.modo !== 'A') throw new ApiError(409, 'MODE_CONFLICT', 'Esta plantilla solo está disponible en Modo A');
      if (process.estado !== 'GENERADO') throw new ApiError(409, 'STAGE_CONFLICT', 'La plantilla requiere un examen generado');
      const exams = await manager.query('SELECT id, total_preguntas FROM preparacion.examen_generado WHERE proceso_id=$1', [processId]);
      if (!exams.length) throw new ApiError(404, 'EXAM_NOT_FOUND', 'No se encontró la composición sellada');
      const exam = exams[0];
      // All joins are many-to-one from the sealed item. No selection history, bank or answer lookup.
      const rows: Array<Omit<AnswerTemplateRow, 'enunciado'> & ProtectedContent> = await manager.query(`
        SELECT ep.numero_final AS "numeroFinal", ep.categoria_nombre_snapshot AS especialidad,
          ep.codigo_universidad_snapshot || ' — ' || u.nombre AS universidad,
          li.archivo_nombre_original AS archivo, ep.codigo_pregunta_snapshot AS "codigoSnapshot",
          pv.pregunta_id AS "preguntaId", pv.id AS "versionId", li.id AS "loteId",
          pv.numero_version AS "versionPregunta", li.numero_version AS "versionLote",
          encode(li.archivo_sha256, 'hex') AS "archivoHash", ep.es_reemplazo AS "esReemplazo",
          pv.enunciado_cifrado AS ciphertext, pv.enunciado_digest AS digest,
          pv.key_id AS "keyId", pv.key_version AS "keyVersion", pv.crypto_version AS "cryptoVersion"
        FROM preparacion.examen_pregunta ep
        JOIN preparacion.pregunta_version pv ON pv.id=ep.pregunta_version_id
        JOIN preparacion.lote_importacion li ON li.id=pv.lote_id
        JOIN preparacion.universidad u ON u.id=ep.universidad_id
        WHERE ep.examen_id=$1 ORDER BY ep.numero_final ASC`, [exam.id]);
      if (rows.length !== Number(exam.total_preguntas)) throw new ApiError(409, 'COMPOSITION_INCOMPLETE', 'No se pudo identificar toda la composición sellada');
      const items: AnswerTemplateRow[] = [];
      for (const row of rows) {
        const numFinal = Number(row.numeroFinal);
        if (!Number.isInteger(numFinal) || numFinal <= 0) {
          throw new ApiError(400, 'INVALID_NUMBER', 'El número final debe ser un entero positivo');
        }
        const enunciado = await this.cryptoService.reveal(row, {
          processId, questionVersionId: row.versionId, field: 'enunciado', purpose: 'QUESTION_CONTENT',
        });
        items.push({ numeroFinal: row.numeroFinal, especialidad: row.especialidad, universidad: row.universidad,
          archivo: row.archivo, codigoSnapshot: row.codigoSnapshot, preguntaId: row.preguntaId, versionId: row.versionId,
          loteId: row.loteId, versionPregunta: row.versionPregunta, versionLote: row.versionLote,
          archivoHash: row.archivoHash, esReemplazo: row.esReemplazo, enunciado });
      }
      const buffer = buildAnswerKeyTemplate(Number(process.anio), items);
      await this.logAuditIfRequired({ id: actor.user.id, role: actor.user.rol_codigo },
        'processes.traceability.answer_key_template.download', processId, exam.id, requestId, manager);
      return { buffer, fileName: `plantilla-clave-respuestas-${process.anio}.xlsx` };
    });
  }

  private assertToken(token: string | undefined): string {
    if (!token) throw new ApiError(401, 'UNAUTHORIZED', 'Missing authorization token');
    return token;
  }

  private async assertAdminOrSuperadmin(manager: EntityManager, token: string | undefined) {
    const actor = await this.auth.resolveInTransaction(manager, this.assertToken(token));
    if (actor.type !== 'NORMAL') {
      throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    }
    if (actor.user.rol_codigo !== 'ADMIN' && actor.user.rol_codigo !== 'SUPERADMIN') {
      throw new ApiError(403, 'FORBIDDEN', 'Acceso restringido a administradores y personal de auditoría');
    }
    return actor;
  }

  private async logAuditIfRequired(
    actor: { id: string; role: any },
    action: string,
    processId: string,
    resourceId: string,
    requestId: string,
    manager: EntityManager,
  ): Promise<void> {
    if (actor.role === 'SUPERADMIN') return;
    const event: AuditEvent = {
      actor,
      action,
      outcome: 'SUCCESS',
      requestId,
      resourceId,
      processId,
      occurredAt: this.clock.now(),
    };
    await this.audit(manager, event);
  }

  private sanitizeForSpreadsheet(val: any): any {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.startsWith('=') || trimmed.startsWith('+') || trimmed.startsWith('-') || trimmed.startsWith('@')) {
        return `'${val}`;
      }
    }
    return val;
  }

  async getTraceabilityMap(
    token: string | undefined,
    processId: string,
    requestId: string,
    filter?: TraceabilityFilter,
  ): Promise<{ data: TraceabilityItemDto[]; total: number }> {
    return this.source.transaction(async (manager) => {
      const actor = await this.assertAdminOrSuperadmin(manager, token);

      const examRows = await manager.query(
        'SELECT id FROM preparacion.examen_generado WHERE proceso_id = $1',
        [processId],
      );
      if (!examRows || examRows.length === 0) {
        throw new ApiError(404, 'EXAM_NOT_FOUND', 'No se ha generado el examen final para este proceso');
      }
      const examenId = examRows[0].id;

      let query = `
        SELECT 
          ep.numero_final,
          ep.pregunta_version_id,
          pv.numero_version AS pregunta_version_numero,
          ep.codigo_pregunta_snapshot,
          ep.es_reemplazo,
          ep.created_at,
          -- Categoria
          pc.id AS cat_id,
          ep.categoria_codigo_snapshot AS cat_codigo,
          ep.categoria_nombre_snapshot AS cat_nombre,
          pc.orden AS cat_orden,
          -- Universidad
          u.id AS uni_id,
          ep.codigo_universidad_snapshot AS uni_codigo,
          u.nombre AS uni_nombre,
          -- Lote y Carga
          li.id AS lote_id,
          li.numero_version AS lote_version,
          li.archivo_nombre_original AS lote_archivo,
          li.archivo_sha256 AS lote_sha256,
          li.recibido_at AS lote_recibido_at,
          u_cargador.id AS cargador_id,
          u_cargador.nombres AS cargador_nombres,
          u_cargador.apellidos AS cargador_apellidos,
          u_cargador.dni AS cargador_doc,
          -- Seleccion inicial
          sp_sel.id AS seleccion_id,
          sp_sel.confirmada_at AS seleccion_confirmada_at,
          u_exp.id AS experto_id,
          u_exp.nombres AS experto_nombres,
          u_exp.apellidos AS experto_apellidos,
          -- Sustitucion
          sust.id AS sust_id,
          sust.motivo AS sust_motivo,
          sust.sustituido_at AS sust_at,
          u_sust.id AS sust_autor_id,
          u_sust.nombres AS sust_autor_nombres,
          u_sust.apellidos AS sust_autor_apellidos,
          p_desc.codigo_original AS sust_descartada_codigo,
          -- Observaciones
          (SELECT count(*)::int FROM preparacion.observacion_pregunta op 
           WHERE op.pregunta_id = pv.pregunta_id AND op.proceso_id = $1) AS total_observaciones
        FROM preparacion.examen_pregunta ep
        JOIN preparacion.proceso_categoria pc ON pc.id = ep.proceso_categoria_id
        JOIN preparacion.universidad u ON u.id = ep.universidad_id
        JOIN preparacion.pregunta_version pv ON pv.id = ep.pregunta_version_id
        JOIN preparacion.lote_importacion li ON li.id = pv.lote_id
        LEFT JOIN preparacion.usuario_aplicacion u_cargador ON u_cargador.id = li.cargado_por
        -- Only the definitive direct selection belongs in the main row. The partial
        -- unique index uq_seleccion_pregunta_version_activa guarantees at most one.
        -- Replacements derive their origin from ep.sustitucion_id, not selection history.
        LEFT JOIN preparacion.seleccion_pregunta sp_sel
          ON sp_sel.pregunta_version_id = ep.pregunta_version_id
         AND sp_sel.proceso_id = $1 AND sp_sel.estado = 'CONFIRMADA'
         AND ep.es_reemplazo = false
        LEFT JOIN preparacion.proceso_experto pe_sel ON pe_sel.id = sp_sel.proceso_experto_id
        LEFT JOIN preparacion.usuario_aplicacion u_exp ON u_exp.id = pe_sel.usuario_id
        LEFT JOIN preparacion.sustitucion_pregunta sust ON sust.id = ep.sustitucion_id
        LEFT JOIN preparacion.usuario_aplicacion u_sust ON u_sust.id = sust.sustituido_por
        LEFT JOIN preparacion.pregunta p_desc ON p_desc.id = sust.pregunta_descartada_id
        WHERE ep.examen_id = $2
      `;

      const params: any[] = [processId, examenId];

      if (filter?.categoriaId) {
        params.push(filter.categoriaId);
        query += ` AND ep.proceso_categoria_id = $${params.length}`;
      }
      if (filter?.universidadId) {
        params.push(filter.universidadId);
        query += ` AND ep.universidad_id = $${params.length}`;
      }
      if (filter?.search && filter.search.trim()) {
        const term = filter.search.trim().toLowerCase();
        params.push(`%${term}%`);
        const searchIdx = params.length;
        params.push(term);
        const exactIdx = params.length;
        query += ` AND (
          LOWER(ep.codigo_pregunta_snapshot) LIKE $${searchIdx} OR
          LOWER(ep.categoria_nombre_snapshot) LIKE $${searchIdx} OR
          LOWER(u.nombre) LIKE $${searchIdx} OR
          LOWER(ep.codigo_universidad_snapshot) LIKE $${searchIdx} OR
          ep.numero_final::text = $${exactIdx}
        )`;
      }

      query += ` ORDER BY ep.numero_final ASC`;

      const rows = await manager.query(query, params);

      const items: TraceabilityItemDto[] = rows.map((r: any) => ({
        numeroFinal: Number(r.numero_final),
        preguntaVersionId: r.pregunta_version_id,
        preguntaVersionNumero: Number(r.pregunta_version_numero),
        loteSha256: r.lote_sha256 ? Buffer.from(r.lote_sha256).toString('hex') : '',
        codigoPreguntaSnapshot: r.codigo_pregunta_snapshot,
        categoria: {
          id: r.cat_id,
          codigo: r.cat_codigo,
          nombre: r.cat_nombre,
          orden: Number(r.cat_orden),
        },
        universidad: {
          id: r.uni_id,
          codigo: r.uni_codigo,
          nombre: r.uni_nombre,
        },
        lote: {
          id: r.lote_id,
          numeroVersion: r.lote_version ? Number(r.lote_version) : null,
          archivoNombre: r.lote_archivo,
          cargadoPor: r.cargador_id
            ? {
                id: r.cargador_id,
                nombres: r.cargador_nombres,
                apellidos: r.cargador_apellidos,
                numeroDocumento: r.cargador_doc,
              }
            : null,
          cargadoAt: r.lote_recibido_at ? new Date(r.lote_recibido_at).toISOString() : '',
        },
        esReemplazo: Boolean(r.es_reemplazo),
        seleccion: r.seleccion_id
          ? {
              experto: r.experto_id
                ? {
                    id: r.experto_id,
                    nombres: r.experto_nombres,
                    apellidos: r.experto_apellidos,
                  }
                : null,
              confirmadaAt: r.seleccion_confirmada_at ? new Date(r.seleccion_confirmada_at).toISOString() : null,
            }
          : null,
        sustitucion: r.sust_id
          ? {
              id: r.sust_id,
              motivo: r.sust_motivo,
              sustituidoPor: {
                id: r.sust_autor_id,
                nombres: r.sust_autor_nombres,
                apellidos: r.sust_autor_apellidos,
              },
              sustituidoAt: new Date(r.sust_at).toISOString(),
              preguntaDescartadaCodigo: r.sust_descartada_codigo,
            }
          : null,
        totalObservaciones: Number(r.total_observaciones),
      }));

      await this.logAuditIfRequired(
        { id: actor.user.id, role: actor.user.rol_codigo },
        'processes.traceability.list',
        processId,
        processId,
        requestId,
        manager,
      );

      return { data: items, total: items.length };
    });
  }

  async getQuestionLineage(
    token: string | undefined,
    processId: string,
    numeroFinal: number,
    requestId: string,
  ): Promise<{ data: QuestionLineageDto }> {
    return this.source.transaction(async (manager) => {
      const actor = await this.assertAdminOrSuperadmin(manager, token);

      const examRows = await manager.query(
        'SELECT id FROM preparacion.examen_generado WHERE proceso_id = $1',
        [processId],
      );
      if (!examRows || examRows.length === 0) {
        throw new ApiError(404, 'EXAM_NOT_FOUND', 'No se ha generado el examen final para este proceso');
      }
      const examenId = examRows[0].id;

      const itemRows = await manager.query(
        `SELECT 
          ep.id AS examen_pregunta_id,
          ep.numero_final,
          ep.pregunta_version_id,
          pv.numero_version AS pregunta_version_numero,
          ep.codigo_pregunta_snapshot,
          ep.es_reemplazo,
          ep.created_at,
          -- Categoria
          pc.id AS cat_id,
          ep.categoria_codigo_snapshot AS cat_codigo,
          ep.categoria_nombre_snapshot AS cat_nombre,
          pc.orden AS cat_orden,
          -- Universidad
          u.id AS uni_id,
          ep.codigo_universidad_snapshot AS uni_codigo,
          u.nombre AS uni_nombre,
          -- Lote y Carga
          li.id AS lote_id,
          li.numero_version AS lote_version,
          li.archivo_nombre_original AS lote_archivo,
          li.archivo_sha256 AS lote_sha256,
          li.recibido_at AS lote_recibido_at,
          u_cargador.id AS cargador_id,
          u_cargador.nombres AS cargador_nombres,
          u_cargador.apellidos AS cargador_apellidos,
          u_cargador.dni AS cargador_doc,
          -- Seleccion inicial
          sp_sel.id AS seleccion_id,
          sp_sel.confirmada_at AS seleccion_confirmada_at,
          u_exp.id AS experto_id,
          u_exp.nombres AS experto_nombres,
          u_exp.apellidos AS experto_apellidos,
          -- Sustitucion
          sust.id AS sust_id,
          sust.motivo AS sust_motivo,
          sust.sustituido_at AS sust_at,
          u_sust.id AS sust_autor_id,
          u_sust.nombres AS sust_autor_nombres,
          u_sust.apellidos AS sust_autor_apellidos,
          p_desc.codigo_original AS sust_descartada_codigo,
          -- Pregunta base
          pv.pregunta_id
        FROM preparacion.examen_pregunta ep
        JOIN preparacion.proceso_categoria pc ON pc.id = ep.proceso_categoria_id
        JOIN preparacion.universidad u ON u.id = ep.universidad_id
        JOIN preparacion.pregunta_version pv ON pv.id = ep.pregunta_version_id
        JOIN preparacion.lote_importacion li ON li.id = pv.lote_id
        LEFT JOIN preparacion.usuario_aplicacion u_cargador ON u_cargador.id = li.cargado_por
        -- Only the definitive direct selection belongs in the main row. The partial
        -- unique index uq_seleccion_pregunta_version_activa guarantees at most one.
        -- Replacements derive their origin from ep.sustitucion_id, not selection history.
        LEFT JOIN preparacion.seleccion_pregunta sp_sel
          ON sp_sel.pregunta_version_id = ep.pregunta_version_id
         AND sp_sel.proceso_id = $1 AND sp_sel.estado = 'CONFIRMADA'
         AND ep.es_reemplazo = false
        LEFT JOIN preparacion.proceso_experto pe_sel ON pe_sel.id = sp_sel.proceso_experto_id
        LEFT JOIN preparacion.usuario_aplicacion u_exp ON u_exp.id = pe_sel.usuario_id
        LEFT JOIN preparacion.sustitucion_pregunta sust ON sust.id = ep.sustitucion_id
        LEFT JOIN preparacion.usuario_aplicacion u_sust ON u_sust.id = sust.sustituido_por
        LEFT JOIN preparacion.pregunta p_desc ON p_desc.id = sust.pregunta_descartada_id
        WHERE ep.examen_id = $2 AND ep.numero_final = $3`,
        [processId, examenId, numeroFinal],
      );

      if (!itemRows || itemRows.length === 0) {
        throw new ApiError(404, 'QUESTION_NOT_FOUND', `No se encontró la pregunta número ${numeroFinal} en el examen generado`);
      }
      const r = itemRows[0];

      // All reservation cycles remain available independently of the main row.
      const historyRows = await manager.query(
        `SELECT sel.id, sel.estado, sel.reservada_at, sel.confirmada_at, sel.liberada_at,
                u.id AS experto_id, u.nombres, u.apellidos
         FROM preparacion.seleccion_pregunta sel
         JOIN preparacion.proceso_experto pe ON pe.id = sel.proceso_experto_id
         JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id
         WHERE sel.proceso_id = $1 AND sel.pregunta_version_id = $2
         ORDER BY sel.reservada_at ASC, sel.id ASC`,
        [processId, r.pregunta_version_id],
      );
      const historialSelecciones: SelectionHistoryDto[] = historyRows.map((s: any) => ({
        id: s.id,
        estado: s.estado,
        experto: { id: s.experto_id, nombres: s.nombres, apellidos: s.apellidos },
        reservadaAt: new Date(s.reservada_at).toISOString(),
        confirmadaAt: s.confirmada_at ? new Date(s.confirmada_at).toISOString() : null,
        liberadaAt: s.liberada_at ? new Date(s.liberada_at).toISOString() : null,
      }));


      // Consultar historial de observaciones de la pregunta
      const obsRows = await manager.query(
        `SELECT 
          op.id, op.motivo, op.estado, op.created_at,
          u_crea.id AS creador_id, u_crea.nombres AS creador_nombres, u_crea.apellidos AS creador_apellidos,
          u_crea.rol_codigo AS creador_rol,
          u_res.id AS resolutor_id, u_res.nombres AS resolutor_nombres, u_res.apellidos AS resolutor_apellidos,
          op.resolucion_motivo, op.resuelto_at
        FROM preparacion.observacion_pregunta op
        JOIN preparacion.usuario_aplicacion u_crea ON u_crea.id = op.creado_por
        LEFT JOIN preparacion.usuario_aplicacion u_res ON u_res.id = op.resuelto_por
        WHERE op.pregunta_id = $1 AND op.proceso_id = $2
        ORDER BY op.created_at ASC`,
        [r.pregunta_id, processId],
      );

      const observaciones = obsRows.map((o: any) => ({
        id: o.id,
        motivo: o.motivo,
        estado: o.estado,
        creadoPor: {
          id: o.creador_id,
          nombres: o.creador_nombres,
          apellidos: o.creador_apellidos,
          rol: o.creador_rol,
        },
        creadoEn: new Date(o.created_at).toISOString(),
        resueltoPor: o.resolutor_id
          ? {
              id: o.resolutor_id,
              nombres: o.resolutor_nombres,
              apellidos: o.resolutor_apellidos,
            }
          : null,
        resolucionMotivo: o.resolucion_motivo,
        resueltoEn: o.resuelto_at ? new Date(o.resuelto_at).toISOString() : null,
      }));

      // Consultar eventos de auditoría asociados a esta pregunta / versión
      const auditRows = await manager.query(
        `SELECT 
          ea.id, ea.accion, ea.ocurrido_at, ea.resultado, ea.rol_snapshot,
          u.nombres, u.apellidos
        FROM preparacion.evento_auditoria ea
        LEFT JOIN preparacion.usuario_aplicacion u ON u.id = ea.actor_id
        WHERE ea.objeto_id IN ($1, $2)
           OR (ea.proceso_id = $3 AND ea.objeto_id = $1)
        ORDER BY ea.ocurrido_at ASC`,
        [r.pregunta_id, r.pregunta_version_id, processId],
      );

      const eventosAuditoria = auditRows.map((a: any) => ({
        id: a.id,
        accion: a.accion,
        ocurridoAt: new Date(a.ocurrido_at).toISOString(),
        resultado: a.resultado,
        rol: a.rol_snapshot,
        actor: a.nombres ? { nombres: a.nombres, apellidos: a.apellidos } : null,
      }));

      const shaHex = r.lote_sha256 ? Buffer.from(r.lote_sha256).toString('hex') : '';

      await this.logAuditIfRequired(
        { id: actor.user.id, role: actor.user.rol_codigo },
        'processes.traceability.read',
        processId,
        r.examen_pregunta_id,
        requestId,
        manager,
      );

      return {
        data: {
          procesoId: processId,
          examenId,
          numeroFinal: Number(r.numero_final),
          preguntaVersionId: r.pregunta_version_id,
          preguntaVersionNumero: Number(r.pregunta_version_numero),
          codigoPreguntaSnapshot: r.codigo_pregunta_snapshot,
          categoria: {
            id: r.cat_id,
            codigo: r.cat_codigo,
            nombre: r.cat_nombre,
            orden: Number(r.cat_orden),
          },
          universidad: {
            id: r.uni_id,
            codigo: r.uni_codigo,
            nombre: r.uni_nombre,
          },
          lote: {
            id: r.lote_id,
            numeroVersion: r.lote_version ? Number(r.lote_version) : null,
            archivoNombre: r.lote_archivo,
            cargadoPor: r.cargador_id
              ? {
                  id: r.cargador_id,
                  nombres: r.cargador_nombres,
                  apellidos: r.cargador_apellidos,
                  numeroDocumento: r.cargador_doc,
                }
              : null,
            cargadoAt: r.lote_recibido_at ? new Date(r.lote_recibido_at).toISOString() : '',
          },
          loteSha256: shaHex,
          esReemplazo: Boolean(r.es_reemplazo),
          seleccion: r.seleccion_id
            ? {
                experto: r.experto_id
                  ? {
                      id: r.experto_id,
                      nombres: r.experto_nombres,
                      apellidos: r.experto_apellidos,
                    }
                  : null,
                confirmadaAt: r.seleccion_confirmada_at ? new Date(r.seleccion_confirmada_at).toISOString() : null,
              }
            : null,
          sustitucion: r.sust_id
            ? {
                id: r.sust_id,
                motivo: r.sust_motivo,
                sustituidoPor: {
                  id: r.sust_autor_id,
                  nombres: r.sust_autor_nombres,
                  apellidos: r.sust_autor_apellidos,
                },
                sustituidoAt: new Date(r.sust_at).toISOString(),
                preguntaDescartadaCodigo: r.sust_descartada_codigo,
              }
            : null,
          totalObservaciones: observaciones.length,
          observaciones,
          eventosAuditoria,
          historialSelecciones,
        },
      };
    });
  }

  async exportTraceabilityXlsx(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const { data: items } = await this.getTraceabilityMap(token, processId, requestId);

    // Preparar filas con sanitización anti-formula-injection
    const rows = items.map((item) => ({
      'N° Final': item.numeroFinal,
      'Categoría': this.sanitizeForSpreadsheet(`${item.categoria.codigo} - ${item.categoria.nombre}`),
      'Código Pregunta': this.sanitizeForSpreadsheet(item.codigoPreguntaSnapshot),
      'Universidad': this.sanitizeForSpreadsheet(`${item.universidad.codigo} - ${item.universidad.nombre}`),
      'N° Lote': item.lote.numeroVersion ?? '',
      'Cargado Por': this.sanitizeForSpreadsheet(
        item.lote.cargadoPor
          ? `${item.lote.cargadoPor.nombres} ${item.lote.cargadoPor.apellidos}`
          : 'Actor histórico no disponible',
      ),
      'Fecha Carga': item.lote.cargadoAt ? item.lote.cargadoAt.substring(0, 19).replace('T', ' ') : '',
      'Es Reemplazo': item.esReemplazo ? 'SÍ' : 'NO',
      'Miembro Selección': this.sanitizeForSpreadsheet(
        item.seleccion?.experto
          ? `${item.seleccion.experto.nombres} ${item.seleccion.experto.apellidos}`
          : 'N/A',
      ),
      'Fecha Confirmación': item.seleccion?.confirmadaAt
        ? item.seleccion.confirmadaAt.substring(0, 19).replace('T', ' ')
        : 'N/A',
      'Motivo Sustitución': this.sanitizeForSpreadsheet(item.sustitucion?.motivo || 'N/A'),
      'Sustituido Por': this.sanitizeForSpreadsheet(
        item.sustitucion
          ? `${item.sustitucion.sustituidoPor.nombres} ${item.sustitucion.sustituidoPor.apellidos}`
          : 'N/A',
      ),
      'Fecha Sustitución': item.sustitucion?.sustituidoAt
        ? item.sustitucion.sustituidoAt.substring(0, 19).replace('T', ' ')
        : 'N/A',
      'Total Observaciones': item.totalObservaciones,
      'Archivo de Origen': this.sanitizeForSpreadsheet(item.lote.archivoNombre),
      'Versión del Lote': item.lote.numeroVersion ?? '',
      'Hash SHA-256 del Archivo de Origen': item.loteSha256,
      'ID de Lote': item.lote.id,
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);

    // Ajustar ancho de columnas
    worksheet['!cols'] = [
      { wch: 10 }, // N° Final
      { wch: 30 }, // Categoría
      { wch: 20 }, // Código Pregunta
      { wch: 35 }, // Universidad
      { wch: 10 }, // N° Lote
      { wch: 30 }, // Cargado Por
      { wch: 22 }, // Fecha Carga
      { wch: 14 }, // Es Reemplazo
      { wch: 30 }, // Experto Selección
      { wch: 22 }, // Fecha Confirmación
      { wch: 40 }, // Motivo Sustitución
      { wch: 30 }, // Sustituido Por
      { wch: 22 }, // Fecha Sustitución
      { wch: 20 }, // Total Observaciones
      { wch: 40 }, // Archivo de Origen
      { wch: 18 }, // Version del lote
      { wch: 66 }, // SHA-256
      { wch: 38 }, // ID del lote
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Trazabilidad Examen');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    // Auditar exportación
    await this.source.transaction(async (manager) => {
      const actor = await this.assertAdminOrSuperadmin(manager, token);
      await this.logAuditIfRequired(
        { id: actor.user.id, role: actor.user.rol_codigo },
        'processes.traceability.export',
        processId,
        processId,
        requestId,
        manager,
      );
    });

    return {
      buffer,
      fileName: `trazabilidad-examen-${processId}.xlsx`,
    };
  }
}
