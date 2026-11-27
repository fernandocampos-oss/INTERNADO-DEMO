import type { DataSource, EntityManager } from 'typeorm';
import { AuthService } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import { CryptoService } from '../crypto/crypto.service';
import {
  ModeBCategoryReadinessDto,
  ModeBReadinessDto,
  ProtectedAnswerRevealDto,
  positionToLetter,
} from './mode-b.types';

export class ModeBService {
  constructor(
    private readonly source: DataSource,
    private readonly auth: AuthService,
    private readonly clock: Clock,
    private readonly cryptoService: CryptoService,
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
      throw new ApiError(403, 'FORBIDDEN', 'Solo personal administrativo autorizado puede consultar el estado de Modo B');
    }
    return actor;
  }

  private async assertSuperadminOnly(manager: EntityManager, token: string | undefined) {
    const actor = await this.auth.resolveInTransaction(manager, this.assertToken(token));
    if (actor.type !== 'NORMAL') {
      throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    }
    if (actor.user.rol_codigo !== 'SUPERADMIN') {
      throw new ApiError(403, 'SOLUTION_ACCESS_DENIED', 'Acceso denegado: solo SUPERADMIN puede consultar respuestas protegidas');
    }
    return actor;
  }

  async getReadiness(
    token: string | undefined,
    requestId: string,
    processId: string,
  ): Promise<{ data: ModeBReadinessDto }> {
    return this.source.transaction(async (manager) => {
      await this.assertAdminOrSuperadmin(manager, token);

      const pRows = await manager.query(
        'SELECT id, modo, estado, total_preguntas FROM preparacion.proceso_examen WHERE id = $1',
        [processId],
      );
      if (!pRows || pRows.length === 0) {
        throw new ApiError(404, 'PROCESS_NOT_FOUND', 'Proceso no encontrado');
      }
      const proc = pRows[0];

      if (proc.modo !== 'B') {
        throw new ApiError(
          409,
          'MODE_B_NOT_ENABLED',
          'El diagnóstico de Modo B solo aplica a procesos configurados en Modo B',
        );
      }

      // Categories
      const categories = await manager.query(
        `SELECT pc.id, pc.codigo_snapshot AS codigo, pc.nombre_snapshot AS nombre, pc.cuota_examen, pc.orden
         FROM preparacion.proceso_categoria pc
         WHERE pc.proceso_id = $1 AND pc.habilitada = true
         ORDER BY pc.orden ASC, pc.id ASC`,
        [processId],
      );

      // Check stage to determine question population
      const inSelectionOrLater = [
        'SELECCION_EXPERTOS',
        'REVISION_EXAMEN',
        'CERRADO',
        'GENERADO',
      ].includes(proc.estado);

      let answersPerCategory: { proceso_categoria_id: string; total_efectivas: number; total_con_respuesta: number }[] = [];

      if (inSelectionOrLater) {
        // Query effective questions (confirmed + replacements - discarded)
        const qRows = await manager.query(
          `WITH descartadas AS (
             SELECT pregunta_descartada_id AS id
             FROM preparacion.sustitucion_pregunta
             WHERE proceso_id = $1
           ),
           reemplazos AS (
             SELECT 
               sp.pregunta_reemplazo_version_id AS pregunta_version_id,
               sp.proceso_categoria_id
             FROM preparacion.sustitucion_pregunta sp
             WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
           ),
           confirmadas AS (
             SELECT 
               sel.pregunta_version_id,
               sel.proceso_categoria_id
             FROM preparacion.seleccion_pregunta sel
             WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
           ),
           efectivas AS (
             SELECT * FROM confirmadas
             UNION ALL
             SELECT * FROM reemplazos
           )
           SELECT 
             e.proceso_categoria_id,
             count(*)::int AS total_efectivas,
             count(rp.pregunta_version_id)::int AS total_con_respuesta
           FROM efectivas e
           LEFT JOIN preparacion.respuesta_protegida rp ON rp.pregunta_version_id = e.pregunta_version_id
           GROUP BY e.proceso_categoria_id`,
          [processId],
        );
        answersPerCategory = qRows;
      } else {
        // In BORRADOR or RECEPCION: count from accepted batches
        const bRows = await manager.query(
          `SELECT 
             pv.proceso_categoria_id,
             count(*)::int AS total_efectivas,
             count(rp.pregunta_version_id)::int AS total_con_respuesta
           FROM preparacion.pregunta_version pv
           JOIN preparacion.lote_importacion li ON li.id = pv.lote_id
           LEFT JOIN preparacion.respuesta_protegida rp ON rp.pregunta_version_id = pv.id
           WHERE pv.proceso_id = $1 AND li.estado = 'ACEPTADO'
           GROUP BY pv.proceso_categoria_id`,
          [processId],
        );
        answersPerCategory = bRows;
      }

      const map = new Map<string, { total_efectivas: number; total_con_respuesta: number }>();
      for (const row of answersPerCategory) {
        map.set(row.proceso_categoria_id, {
          total_efectivas: row.total_efectivas,
          total_con_respuesta: row.total_con_respuesta,
        });
      }

      let grandTotalRequeridas = 0;
      let grandTotalEfectivas = 0;
      let grandTotalRespuestas = 0;
      let allReady = true;

      const categoryDtos: ModeBCategoryReadinessDto[] = categories.map((cat: any) => {
        const stats = map.get(cat.id) ?? { total_efectivas: 0, total_con_respuesta: 0 };
        const cuota = cat.cuota_examen;
        const efectivas = stats.total_efectivas;
        const conResp = stats.total_con_respuesta;
        const faltantes = efectivas - conResp;
        const catReady = efectivas >= cuota && faltantes === 0;

        grandTotalRequeridas += cuota;
        grandTotalEfectivas += efectivas;
        grandTotalRespuestas += conResp;
        if (!catReady) allReady = false;

        return {
          procesoCategoriaId: cat.id,
          codigo: cat.codigo,
          nombre: cat.nombre,
          cuota,
          preguntasEfectivas: efectivas,
          respuestasProtegidas: conResp,
          faltantes: Math.max(0, faltantes),
          ready: catReady,
        };
      });

      const totalFaltantes = Math.max(0, grandTotalEfectivas - grandTotalRespuestas);
      if (grandTotalEfectivas < grandTotalRequeridas) {
        allReady = false;
      }

      return {
        data: {
          procesoId: processId,
          modo: 'B',
          ready: allReady,
          totalRequeridas: grandTotalRequeridas,
          preguntasEfectivas: grandTotalEfectivas,
          respuestasProtegidas: grandTotalRespuestas,
          faltantes: totalFaltantes,
          categorias: categoryDtos,
        },
      };
    });
  }

  /**
   * Static/shared gate check to enforce Mode B answer completeness before closing.
   */
  static async assertModeBReadyForClose(manager: EntityManager, processId: string): Promise<void> {
    const missing = await manager.query(
      `WITH descartadas AS (
         SELECT pregunta_descartada_id AS id
         FROM preparacion.sustitucion_pregunta
         WHERE proceso_id = $1
       ),
       reemplazos AS (
         SELECT 
           sp.pregunta_reemplazo_version_id AS pregunta_version_id,
           sp.proceso_categoria_id
         FROM preparacion.sustitucion_pregunta sp
         WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
       ),
       confirmadas AS (
         SELECT 
           sel.pregunta_version_id,
           sel.proceso_categoria_id
         FROM preparacion.seleccion_pregunta sel
         WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
       ),
       efectivas AS (
         SELECT * FROM confirmadas
         UNION ALL
         SELECT * FROM reemplazos
       )
       SELECT count(*)::int AS cnt
       FROM efectivas e
       LEFT JOIN preparacion.respuesta_protegida rp ON rp.pregunta_version_id = e.pregunta_version_id
       WHERE rp.pregunta_version_id IS NULL`,
      [processId],
    );

    const cnt = missing[0]?.cnt ?? 0;
    if (cnt > 0) {
      throw new ApiError(
        409,
        'MISSING_PROTECTED_ANSWERS',
        `No se puede cerrar el proceso en Modo B: existen ${cnt} preguntas efectivas sin respuesta protegida`,
      );
    }
  }

  /**
   * Static/shared gate check to enforce that all answers are decryptable before final exam generation.
   */
  static async assertModeBReadyForGeneration(
    manager: EntityManager,
    processId: string,
    cryptoService: CryptoService,
  ): Promise<void> {
    await ModeBService.assertModeBReadyForClose(manager, processId);

    // Verify cryptographic integrity of all effective questions' answers
    const answers = await manager.query(
      `WITH descartadas AS (
         SELECT pregunta_descartada_id AS id
         FROM preparacion.sustitucion_pregunta
         WHERE proceso_id = $1
       ),
       reemplazos AS (
         SELECT 
           sp.pregunta_reemplazo_version_id AS pregunta_version_id
         FROM preparacion.sustitucion_pregunta sp
         WHERE sp.proceso_id = $1 AND sp.pregunta_reemplazo_id NOT IN (SELECT id FROM descartadas)
       ),
       confirmadas AS (
         SELECT 
           sel.pregunta_version_id
         FROM preparacion.seleccion_pregunta sel
         WHERE sel.proceso_id = $1 AND sel.estado = 'CONFIRMADA' AND sel.pregunta_id NOT IN (SELECT id FROM descartadas)
       ),
       efectivas AS (
         SELECT * FROM confirmadas
         UNION ALL
         SELECT * FROM reemplazos
       )
       SELECT 
         rp.pregunta_version_id,
         rp.respuesta_cifrada,
         rp.key_id,
         rp.key_version,
         rp.crypto_version
       FROM efectivas e
       JOIN preparacion.respuesta_protegida rp ON rp.pregunta_version_id = e.pregunta_version_id`,
      [processId],
    );

    for (const ans of answers) {
      try {
        const decrypted = await cryptoService.reveal(
          {
            ciphertext: ans.respuesta_cifrada,
            digest: Buffer.alloc(0),
            keyId: ans.key_id,
            keyVersion: ans.key_version,
            cryptoVersion: ans.crypto_version,
          },
          {
            processId,
            questionVersionId: ans.pregunta_version_id,
            field: 'respuesta',
            purpose: 'CORRECT_ANSWER',
          },
        );

        let pos = 0;
        try {
          const parsed = JSON.parse(decrypted);
          pos = typeof parsed === 'object' && parsed !== null ? parsed.posicion : parseInt(decrypted, 10);
        } catch {
          pos = parseInt(decrypted, 10);
        }

        if (!pos || pos < 1) {
          throw new Error('Invalid answer payload format');
        }
      } catch (err: any) {
        if (err.code === 'CRYPTO_UNAVAILABLE') {
          throw err;
        }
        throw new ApiError(
          500,
          'CRYPTO_ERROR',
          `Fallo al verificar descifrado de respuesta protegida para la pregunta ${ans.pregunta_version_id}: ${err.message}`,
        );
      }
    }
  }

  /**
   * Point reveal of exactly ONE protected answer. Strictly restricted to SUPERADMIN.
   * Generates ZERO rows in evento_auditoria per central security policy.
   */
  async revealProtectedAnswer(
    token: string | undefined,
    requestId: string,
    processId: string,
    questionVersionId: string,
  ): Promise<{ data: ProtectedAnswerRevealDto }> {
    return this.source.transaction(async (manager) => {
      await this.assertSuperadminOnly(manager, token);

      const pRows = await manager.query(
        'SELECT id, modo FROM preparacion.proceso_examen WHERE id = $1',
        [processId],
      );
      if (!pRows || pRows.length === 0) {
        throw new ApiError(404, 'PROCESS_NOT_FOUND', 'Proceso no encontrado');
      }
      if (pRows[0].modo !== 'B') {
        throw new ApiError(409, 'MODE_B_NOT_ENABLED', 'La consulta de respuestas solo aplica a procesos en Modo B');
      }

      // Ensure questionVersion belongs to this process and is valid
      const vRows = await manager.query(
        `SELECT pv.id, pv.proceso_id
         FROM preparacion.pregunta_version pv
         WHERE pv.id = $1 AND pv.proceso_id = $2`,
        [questionVersionId, processId],
      );
      if (!vRows || vRows.length === 0) {
        throw new ApiError(404, 'QUESTION_NOT_FOUND', 'La versión de pregunta especificada no pertenece al proceso indicado');
      }

      // Query protected answer
      const aRows = await manager.query(
        `SELECT rp.pregunta_version_id, rp.respuesta_cifrada, rp.key_id, rp.key_version, rp.crypto_version
         FROM preparacion.respuesta_protegida rp
         WHERE rp.pregunta_version_id = $1`,
        [questionVersionId],
      );
      if (!aRows || aRows.length === 0) {
        throw new ApiError(404, 'ANSWER_NOT_FOUND', 'No existe respuesta protegida registrada para esta pregunta');
      }

      const ans = aRows[0];
      const decrypted = await this.cryptoService.reveal(
        {
          ciphertext: ans.respuesta_cifrada,
          digest: Buffer.alloc(0),
          keyId: ans.key_id,
          keyVersion: ans.key_version,
          cryptoVersion: ans.crypto_version,
        },
        {
          processId,
          questionVersionId,
          field: 'respuesta',
          purpose: 'CORRECT_ANSWER',
        },
      );

      let posicion = 0;
      try {
        const parsed = JSON.parse(decrypted);
        posicion = typeof parsed === 'object' && parsed !== null ? parsed.posicion : parseInt(decrypted, 10);
      } catch {
        posicion = parseInt(decrypted, 10);
      }

      return {
        data: {
          versionId: questionVersionId,
          posicion,
          letra: positionToLetter(posicion),
        },
      };
    });
  }
}
