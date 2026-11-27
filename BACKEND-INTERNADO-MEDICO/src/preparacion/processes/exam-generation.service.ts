import type { DataSource, EntityManager } from 'typeorm';
import { randomUUID, createHash } from 'crypto';
import { AuthService } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import type { AuditEvent } from '../services/audit';
import { persistAudit } from '../services/audit-persistence';

export interface GenerationCategorySummaryDto {
  procesoCategoriaId: string;
  categoriaCodigo: string;
  categoriaNombre: string;
  orden: number;
  cuotaExamen: number;
  preguntasGeneradas: number;
  rangoNumeros: {
    inicio: number;
    fin: number;
  };
}

export interface ExamGenerationSummaryDto {
  examenId: string;
  procesoId: string;
  generadoPor: {
    id: string;
    nombres: string;
    apellidos: string;
    rol: string;
  };
  totalPreguntas: number;
  composicionDigest: string;
  generadoAt: string;
  categorias: GenerationCategorySummaryDto[];
}

import type { CryptoService } from '../crypto/crypto.service';
import { ModeBService } from '../mode-b/mode-b.service';

export class ExamGenerationService {
  constructor(
    private readonly source: DataSource,
    private readonly auth: AuthService,
    private readonly clock: Clock,
    private readonly audit: typeof persistAudit = persistAudit,
    private readonly cryptoService?: CryptoService,
  ) {}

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
      throw new ApiError(403, 'FORBIDDEN', 'Solo personal autorizado puede gestionar el cierre y generación del examen');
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

  async closeProcess(
    token: string | undefined,
    processId: string,
    requestId: string,
    expectedRevision?: string,
  ): Promise<{ data: { procesoId: string; estado: string; rowVersion: string } }> {
    return this.source.transaction(async (manager) => {
      const actor = await this.assertAdminOrSuperadmin(manager, token);

      const rows = await manager.query(
        'SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE',
        [processId],
      );
      if (!rows || rows.length === 0) {
        throw new ApiError(404, 'PROCESS_NOT_FOUND', 'Proceso no encontrado');
      }
      const proc = rows[0];

      if (expectedRevision && String(proc.row_version) !== expectedRevision) {
        throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      }

      if (proc.estado !== 'REVISION_EXAMEN') {
        throw new ApiError(
          409,
          'STAGE_CONFLICT',
          `No se puede cerrar un proceso que no se encuentre en etapa REVISION_EXAMEN (estado actual: ${proc.estado})`,
        );
      }

      if (proc.modo === 'B') {
        await ModeBService.assertModeBReadyForClose(manager, processId);
      }

      // 1. Verificar que no existan observaciones abiertas
      const openObs = await manager.query(
        `SELECT count(*)::int AS cnt
         FROM preparacion.observacion_pregunta
         WHERE proceso_id = $1 AND estado = 'ABIERTA'`,
        [processId],
      );
      if ((openObs[0]?.cnt ?? 0) > 0) {
        throw new ApiError(
          409,
          'PRECONDITION_FAILED',
          `Cannot close process with ${openObs[0].cnt} open observations`,
        );
      }

      // 2. Verificar que cada categoría cumpla exactamente con su cuota de preguntas efectivas
      const activeCats = await manager.query(
        `SELECT pc.id, pc.codigo_snapshot, pc.cuota_examen
         FROM preparacion.proceso_categoria pc
         WHERE pc.proceso_id = $1 AND pc.habilitada = true
         ORDER BY pc.orden ASC`,
        [processId],
      );

      const effectiveStats = await manager.query(
        `WITH descartadas AS (
           SELECT pregunta_descartada_id AS id
           FROM preparacion.sustitucion_pregunta
           WHERE proceso_id = $1
         ),
         reemplazos AS (
           SELECT sp.pregunta_reemplazo_id AS pregunta_id, sp.proceso_categoria_id
           FROM preparacion.sustitucion_pregunta sp
           WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
         ),
         confirmadas AS (
           SELECT sel.pregunta_id, sel.proceso_categoria_id
           FROM preparacion.seleccion_pregunta sel
           WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
         ),
         efectivas AS (
           SELECT * FROM confirmadas
           UNION ALL
           SELECT * FROM reemplazos
         )
         SELECT proceso_categoria_id, COUNT(*)::int AS cnt
         FROM efectivas
         GROUP BY proceso_categoria_id`,
        [processId],
      );

      const statsMap = new Map<string, number>();
      for (const s of effectiveStats) {
        statsMap.set(s.proceso_categoria_id, Number(s.cnt));
      }

      let totalEfectivas = 0;
      for (const cat of activeCats) {
        const count = statsMap.get(cat.id) ?? 0;
        totalEfectivas += count;
        if (count !== Number(cat.cuota_examen)) {
          throw new ApiError(
            409,
            'PRECONDITION_FAILED',
            `Category ${cat.codigo_snapshot} quota not met: expected ${cat.cuota_examen} effective questions, found ${count}`,
          );
        }
      }

      if (proc.total_preguntas && totalEfectivas !== Number(proc.total_preguntas)) {
        throw new ApiError(
          409,
          'PRECONDITION_FAILED',
          `Total effective questions (${totalEfectivas}) does not match required process total (${proc.total_preguntas})`,
        );
      }

      const now = this.clock.now();
      const nextRevision = String(BigInt(proc.row_version) + BigInt(1));

      // Actualizar estado del proceso a CERRADO
      await manager.query(
        `UPDATE preparacion.proceso_examen
         SET estado = 'CERRADO', row_version = $1, updated_at = $2
         WHERE id = $3`,
        [nextRevision, now, processId],
      );

      // Registrar historial de transición
      await manager.query(
        `INSERT INTO preparacion.transicion_proceso(id, proceso_id, desde, hasta, origen, actor_id, ocurrida_at, revision)
         VALUES($1, $2, $3, $4, $5, $6, $7, $8)`,
        [randomUUID(), processId, 'REVISION_EXAMEN', 'CERRADO', 'MANUAL', actor.user.id, now, nextRevision],
      );

      await this.logAuditIfRequired(
        { id: actor.user.id, role: actor.user.rol_codigo },
        'processes.close',
        processId,
        processId,
        requestId,
        manager,
      );

      return {
        data: {
          procesoId: processId,
          estado: 'CERRADO',
          rowVersion: nextRevision,
        },
      };
    });
  }

  async generateExam(
    token: string | undefined,
    processId: string,
    requestId: string,
    expectedRevision?: string,
  ): Promise<{ data: ExamGenerationSummaryDto }> {
    return this.source.transaction(async (manager) => {
      const actor = await this.assertAdminOrSuperadmin(manager, token);

      // Bloquear proceso en orden canónico
      const rows = await manager.query(
        'SELECT * FROM preparacion.proceso_examen WHERE id = $1 FOR UPDATE',
        [processId],
      );
      if (!rows || rows.length === 0) {
        throw new ApiError(404, 'PROCESS_NOT_FOUND', 'Proceso no encontrado');
      }
      const proc = rows[0];

      if (expectedRevision && String(proc.row_version) !== expectedRevision) {
        throw new ApiError(412, 'REVISION_MISMATCH', 'Revision is stale');
      }

      // Verificar que no haya sido generado previamente (idempotencia y unicidad estricta)
      const existingExam = await manager.query(
        'SELECT id FROM preparacion.examen_generado WHERE proceso_id = $1',
        [processId],
      );
      if (existingExam && existingExam.length > 0) {
        throw new ApiError(409, 'EXAM_ALREADY_GENERATED', 'El examen ya ha sido generado para este proceso');
      }

      if (proc.estado !== 'CERRADO') {
        throw new ApiError(
          409,
          'STAGE_CONFLICT',
          `El examen solo puede ser generado desde el estado CERRADO (estado actual: ${proc.estado})`,
        );
      }

      if (proc.modo === 'B') {
        if (!this.cryptoService) {
          throw new ApiError(500, 'CRYPTO_UNAVAILABLE', 'CryptoService is required for Mode B exam generation');
        }
        await ModeBService.assertModeBReadyForGeneration(manager, processId, this.cryptoService);
      }

      // Consultar categorías activas en orden
      const categories = await manager.query(
        `SELECT pc.id, pc.codigo_snapshot, pc.nombre_snapshot, pc.cuota_examen, pc.orden
         FROM preparacion.proceso_categoria pc
         WHERE pc.proceso_id = $1 AND pc.habilitada = true
         ORDER BY pc.orden ASC, pc.id ASC`,
        [processId],
      );

      // Consultar preguntas efectivas con metadatos completos
      const rawEffective = await manager.query(
        `WITH descartadas AS (
           SELECT pregunta_descartada_id AS id
           FROM preparacion.sustitucion_pregunta
           WHERE proceso_id = $1
         ),
         reemplazos AS (
           SELECT 
             sp.id AS sustitucion_id,
             sp.pregunta_reemplazo_id AS pregunta_id,
             sp.pregunta_reemplazo_version_id AS pregunta_version_id,
             sp.proceso_categoria_id,
             true AS es_reemplazo
           FROM preparacion.sustitucion_pregunta sp
           WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
         ),
         confirmadas AS (
           SELECT 
             NULL::uuid AS sustitucion_id,
             sel.pregunta_id,
             sel.pregunta_version_id,
             sel.proceso_categoria_id,
             false AS es_reemplazo
           FROM preparacion.seleccion_pregunta sel
           WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
         ),
         efectivas AS (
           SELECT * FROM confirmadas
           UNION ALL
           SELECT * FROM reemplazos
         )
         SELECT 
           e.sustitucion_id,
           e.pregunta_id,
           e.pregunta_version_id,
           e.proceso_categoria_id,
           e.es_reemplazo,
           p.universidad_id,
           p.codigo_original AS codigo_pregunta_snapshot,
           u.codigo AS codigo_universidad_snapshot,
           pc.codigo_snapshot AS categoria_codigo_snapshot,
           pc.nombre_snapshot AS categoria_nombre_snapshot,
           pc.orden AS categoria_orden
         FROM efectivas e
         JOIN preparacion.pregunta p ON p.id = e.pregunta_id
         JOIN preparacion.universidad u ON u.id = p.universidad_id
         JOIN preparacion.proceso_categoria pc ON pc.id = e.proceso_categoria_id
         ORDER BY pc.orden ASC, pc.id ASC`,
        [processId],
      );

      // Agrupar por categoría
      const questionsByCat = new Map<string, any[]>();
      for (const cat of categories) {
        questionsByCat.set(cat.id, []);
      }
      for (const q of rawEffective) {
        const list = questionsByCat.get(q.proceso_categoria_id);
        if (list) {
          list.push(q);
        }
      }

      // Ordenar determinísticamente cada categoría con SHA-256
      // SHA-256("EXAM_ORDER_V1|" + proceso_id.toLowerCase() + "|" + proceso_categoria_id.toLowerCase() + "|" + pregunta_version_id.toLowerCase())
      const finalOrderedQuestions: any[] = [];
      const categorySummaries: GenerationCategorySummaryDto[] = [];
      let currentNumber = 1;

      for (const cat of categories) {
        const catQuestions = questionsByCat.get(cat.id) || [];
        if (catQuestions.length !== Number(cat.cuota_examen)) {
          throw new ApiError(
            409,
            'PRECONDITION_FAILED',
            `Category ${cat.codigo_snapshot} quota not met: expected ${cat.cuota_examen}, found ${catQuestions.length}`,
          );
        }

        const scored = catQuestions.map((q) => {
          const hashInput = `EXAM_ORDER_V1|${processId.toLowerCase()}|${cat.id.toLowerCase()}|${q.pregunta_version_id.toLowerCase()}`;
          const hash = createHash('sha256').update(hashInput, 'utf8').digest('hex');
          return { ...q, sortHash: hash };
        });

        scored.sort((a, b) => {
          const cmp = a.sortHash.localeCompare(b.sortHash);
          if (cmp !== 0) return cmp;
          return a.pregunta_version_id.toLowerCase().localeCompare(b.pregunta_version_id.toLowerCase());
        });

        const startNum = currentNumber;
        for (const item of scored) {
          item.numero_final = currentNumber++;
          finalOrderedQuestions.push(item);
        }
        const endNum = currentNumber - 1;

        categorySummaries.push({
          procesoCategoriaId: cat.id,
          categoriaCodigo: cat.codigo_snapshot,
          categoriaNombre: cat.nombre_snapshot,
          orden: cat.orden,
          cuotaExamen: Number(cat.cuota_examen),
          preguntasGeneradas: scored.length,
          rangoNumeros: {
            inicio: startNum,
            fin: endNum,
          },
        });
      }

      // Calcular el digest canónico de la composición final
      const digestPayload = finalOrderedQuestions
        .map(
          (q) =>
            `${q.numero_final}|${q.pregunta_version_id.toLowerCase()}|${q.proceso_categoria_id.toLowerCase()}`,
        )
        .join('\n');
      const composicionDigest = createHash('sha256').update(digestPayload, 'utf8').digest('hex');

      const now = this.clock.now();
      const examenId = randomUUID();

      // Insertar examen_generado
      await manager.query(
        `INSERT INTO preparacion.examen_generado (
           id, proceso_id, generado_por, total_preguntas, composicion_digest, generado_at, row_version
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          examenId,
          processId,
          actor.user.id,
          finalOrderedQuestions.length,
          composicionDigest,
          now,
          1,
        ],
      );

      // Insertar todas las preguntas del examen (examen_pregunta)
      for (const q of finalOrderedQuestions) {
        await manager.query(
          `INSERT INTO preparacion.examen_pregunta (
             id, examen_id, numero_final, pregunta_version_id, universidad_id,
             proceso_categoria_id, codigo_universidad_snapshot, codigo_pregunta_snapshot,
             categoria_codigo_snapshot, categoria_nombre_snapshot, es_reemplazo,
             sustitucion_id, created_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
          [
            randomUUID(),
            examenId,
            q.numero_final,
            q.pregunta_version_id,
            q.universidad_id,
            q.proceso_categoria_id,
            q.codigo_universidad_snapshot,
            q.codigo_pregunta_snapshot,
            q.categoria_codigo_snapshot,
            q.categoria_nombre_snapshot,
            q.es_reemplazo,
            q.sustitucion_id ?? null,
            now,
          ],
        );
      }

      // Actualizar estado del proceso a GENERADO
      const nextRevision = String(BigInt(proc.row_version) + BigInt(1));
      await manager.query(
        `UPDATE preparacion.proceso_examen
         SET estado = 'GENERADO', row_version = $1, updated_at = $2
         WHERE id = $3`,
        [nextRevision, now, processId],
      );

      // Registrar historial de transición
      await manager.query(
        `INSERT INTO preparacion.transicion_proceso(id, proceso_id, desde, hasta, origen, actor_id, ocurrida_at, revision)
         VALUES($1, $2, $3, $4, $5, $6, $7, $8)`,
        [randomUUID(), processId, 'CERRADO', 'GENERADO', 'MANUAL', actor.user.id, now, nextRevision],
      );

      await this.logAuditIfRequired(
        { id: actor.user.id, role: actor.user.rol_codigo },
        'processes.generate',
        processId,
        examenId,
        requestId,
        manager,
      );

      return {
        data: {
          examenId,
          procesoId: processId,
          generadoPor: {
            id: actor.user.id,
            nombres: actor.user.nombres,
            apellidos: actor.user.apellidos,
            rol: actor.user.rol_codigo,
          },
          totalPreguntas: finalOrderedQuestions.length,
          composicionDigest,
          generadoAt: now.toISOString(),
          categorias: categorySummaries,
        },
      };
    });
  }

  async getGenerationSummary(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<{ data: ExamGenerationSummaryDto }> {
    return this.source.transaction(async (manager) => {
      const actor = await this.assertAdminOrSuperadmin(manager, token);

      const examRows = await manager.query(
        `SELECT eg.id, eg.proceso_id, eg.generado_por, eg.total_preguntas, eg.composicion_digest, eg.generado_at,
                u.nombres, u.apellidos, u.rol_codigo
         FROM preparacion.examen_generado eg
         JOIN preparacion.usuario_aplicacion u ON u.id = eg.generado_por
         WHERE eg.proceso_id = $1`,
        [processId],
      );

      if (!examRows || examRows.length === 0) {
        throw new ApiError(404, 'EXAM_NOT_FOUND', 'No se ha generado el examen para este proceso');
      }
      const eg = examRows[0];

      const catStats = await manager.query(
        `SELECT pc.id AS proceso_categoria_id, pc.codigo_snapshot AS categoria_codigo,
                pc.nombre_snapshot AS categoria_nombre, pc.orden, pc.cuota_examen,
                COUNT(ep.id)::int AS preguntas_generadas,
                MIN(ep.numero_final)::int AS min_numero,
                MAX(ep.numero_final)::int AS max_numero
         FROM preparacion.proceso_categoria pc
         JOIN preparacion.examen_pregunta ep ON ep.proceso_categoria_id = pc.id AND ep.examen_id = $1
         WHERE pc.proceso_id = $2
         GROUP BY pc.id, pc.codigo_snapshot, pc.nombre_snapshot, pc.orden, pc.cuota_examen
         ORDER BY pc.orden ASC`,
        [eg.id, processId],
      );

      const categories: GenerationCategorySummaryDto[] = catStats.map((c: any) => ({
        procesoCategoriaId: c.proceso_categoria_id,
        categoriaCodigo: c.categoria_codigo,
        categoriaNombre: c.categoria_nombre,
        orden: c.orden,
        cuotaExamen: Number(c.cuota_examen),
        preguntasGeneradas: Number(c.preguntas_generadas),
        rangoNumeros: {
          inicio: Number(c.min_numero),
          fin: Number(c.max_numero),
        },
      }));

      await this.logAuditIfRequired(
        { id: actor.user.id, role: actor.user.rol_codigo },
        'processes.generation_summary.read',
        processId,
        eg.id,
        requestId,
        manager,
      );

      return {
        data: {
          examenId: eg.id,
          procesoId: eg.proceso_id,
          generadoPor: {
            id: eg.generado_por,
            nombres: eg.nombres,
            apellidos: eg.apellidos,
            rol: eg.rol_codigo,
          },
          totalPreguntas: Number(eg.total_preguntas),
          composicionDigest: eg.composicion_digest,
          generadoAt: new Date(eg.generado_at).toISOString(),
          categorias: categories,
        },
      };
    });
  }
}
