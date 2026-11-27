import type { DataSource, EntityManager } from 'typeorm';
import { createHash } from 'crypto';
import { AuthService } from '../auth/auth.service';
import { ApiError } from '../http/api-error';
import type { Clock } from '../services/clock';
import type { AuditEvent } from '../services/audit';
import { persistAudit } from '../services/audit-persistence';
import type { CryptoService } from '../crypto/crypto.service';
import { DocxGeneratorService } from './docx-generator.service';
import { PdfGeneratorService } from './pdf-generator.service';
import {
  AnswerKeyItem,
  DocumentQuestion,
  ExamDocumentMetadata,
  GeneratedDocumentResult,
  positionToLetter,
} from './exam-documents.types';

export class ExamDocumentsService {
  constructor(
    private readonly source: DataSource,
    private readonly auth: AuthService,
    private readonly clock: Clock,
    private readonly cryptoService: CryptoService,
    private readonly pdfGenerator: PdfGeneratorService = new PdfGeneratorService(),
    private readonly audit: typeof persistAudit = persistAudit,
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
      throw new ApiError(403, 'FORBIDDEN', 'Solo personal autorizado puede descargar documentos del examen');
    }
    return actor;
  }

  private async assertSuperadminOnly(manager: EntityManager, token: string | undefined) {
    const actor = await this.auth.resolveInTransaction(manager, this.assertToken(token));
    if (actor.type !== 'NORMAL') {
      throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Password change required');
    }
    if (actor.user.rol_codigo !== 'SUPERADMIN') {
      throw new ApiError(403, 'SOLUTION_ACCESS_DENIED', 'Acceso denegado: solo SUPERADMIN puede descargar la clave de respuestas');
    }
    return actor;
  }

  /**
   * Exports the Cuadernillo de Examen (postulantes) in PDF or editable DOCX.
   * STRICT CONFIDENTIALITY:
   * - ZERO correct answers indicated.
   * - ZERO university names or codes included.
   * - Generated directly from the immutable examen_generado composition.
   */
  async getExamDocument(
    token: string | undefined,
    processId: string,
    requestId: string,
    format: 'pdf' | 'docx' = 'pdf',
  ): Promise<GeneratedDocumentResult> {
    return this.source.transaction(async (manager) => {
      const actor = await this.assertAdminOrSuperadmin(manager, token);

      const pRows = await manager.query(
        'SELECT id, nombre, anio, estado, total_preguntas FROM preparacion.proceso_examen WHERE id = $1',
        [processId],
      );
      if (!pRows || pRows.length === 0) {
        throw new ApiError(404, 'PROCESS_NOT_FOUND', 'Proceso no encontrado');
      }
      const proc = pRows[0];

      if (proc.estado !== 'GENERADO') {
        throw new ApiError(
          409,
          'STAGE_CONFLICT',
          `El cuadernillo del examen solo puede descargarse en estado GENERADO (estado actual: ${proc.estado})`,
        );
      }

      const egRows = await manager.query(
        `SELECT id, proceso_id, total_preguntas, composicion_digest, generado_at
         FROM preparacion.examen_generado
         WHERE proceso_id = $1`,
        [processId],
      );
      if (!egRows || egRows.length === 0) {
        throw new ApiError(404, 'EXAM_NOT_FOUND', 'No se encontró la composición del examen generado');
      }
      const eg = egRows[0];

      // Fetch all exam questions ordered strictly by numero_final
      const qRows = await manager.query(
        `SELECT 
           ep.id,
           ep.numero_final,
           ep.pregunta_version_id,
           ep.categoria_codigo_snapshot,
           ep.categoria_nombre_snapshot,
           pv.enunciado_cifrado,
           pv.enunciado_digest,
           pv.key_id,
           pv.key_version,
           pv.crypto_version
         FROM preparacion.examen_pregunta ep
         JOIN preparacion.pregunta_version pv ON pv.id = ep.pregunta_version_id
         WHERE ep.examen_id = $1
         ORDER BY ep.numero_final ASC`,
        [eg.id],
      );

      const questions: DocumentQuestion[] = [];

      for (const q of qRows) {
        // Decrypt question stem
        const enunciado = await this.cryptoService.reveal(
          {
            ciphertext: q.enunciado_cifrado,
            digest: q.enunciado_digest,
            keyId: q.key_id,
            keyVersion: q.key_version,
            cryptoVersion: q.crypto_version,
          },
          {
            processId,
            questionVersionId: q.pregunta_version_id,
            field: 'enunciado',
            purpose: 'QUESTION_CONTENT',
          },
        );

        // Fetch alternatives in positional order
        const altRows = await manager.query(
          `SELECT posicion, texto_cifrado, texto_digest, key_id, key_version, crypto_version
           FROM preparacion.alternativa
           WHERE pregunta_version_id = $1
           ORDER BY posicion ASC`,
          [q.pregunta_version_id],
        );

        const alternativas = [];
        for (const alt of altRows) {
          const texto = await this.cryptoService.reveal(
            {
              ciphertext: alt.texto_cifrado,
              digest: alt.texto_digest,
              keyId: alt.key_id,
              keyVersion: alt.key_version,
              cryptoVersion: alt.crypto_version,
            },
            {
              processId,
              questionVersionId: q.pregunta_version_id,
              field: `alternativa_${alt.posicion}`,
              purpose: 'QUESTION_CONTENT',
            },
          );

          alternativas.push({
            posicion: alt.posicion,
            letra: positionToLetter(alt.posicion),
            texto,
          });
        }

        questions.push({
          numeroFinal: q.numero_final,
          categoriaCodigo: q.categoria_codigo_snapshot,
          categoriaNombre: q.categoria_nombre_snapshot,
          enunciado,
          alternativas,
        });
      }

      const metadata: ExamDocumentMetadata = {
        anio: proc.anio ? Number(proc.anio) : undefined,
        procesoId: proc.id,
        procesoCodigo: proc.anio ? String(proc.anio) : proc.id,
        procesoNombre: proc.nombre,
        examenId: eg.id,
        totalPreguntas: Number(eg.total_preguntas),
        composicionDigest: eg.composicion_digest,
        generadoAt: eg.generado_at instanceof Date ? eg.generado_at.toISOString() : String(eg.generado_at),
      };

      const buffer = format === 'docx'
        ? await new DocxGeneratorService().generateCuadernilloDocx(metadata, questions)
        : await this.pdfGenerator.generateCuadernilloPdf(metadata, questions);
      const sha256 = createHash('sha256').update(new Uint8Array(buffer)).digest('hex');
      const fileName = `cuadernillo-examen-${proc.anio || 'oficial'}.${format}`;

      // Preserve PDF download audit; DOCX is a read-only editable export.
      if (format === 'pdf' && actor.user.rol_codigo !== 'SUPERADMIN') {
        const event: AuditEvent = {
          actor: { id: actor.user.id, role: actor.user.rol_codigo },
          action: 'processes.exam.document.download',
          outcome: 'SUCCESS',
          requestId,
          resourceId: eg.id,
          processId,
          occurredAt: this.clock.now(),
        };
        await this.audit(manager, event);
      }

      return { buffer, fileName, sha256 };
    });
  }

  /**
   * Generates the Clave de Respuestas (Solucionario) in PDF.
   * STRICT ACCESS & SECURITY:
   * - Exclusively available to SUPERADMIN.
   * - Only available for Mode B processes in GENERADO stage.
   * - Generates 0 rows in evento_auditoria.
   */
  async getExamAnswerKey(
    token: string | undefined,
    processId: string,
    requestId: string,
  ): Promise<GeneratedDocumentResult> {
    return this.source.transaction(async (manager) => {
      // 1. Strictly SUPERADMIN check
      await this.assertSuperadminOnly(manager, token);

      // 2. Process check
      const pRows = await manager.query(
        'SELECT id, nombre, anio, modo, estado, total_preguntas FROM preparacion.proceso_examen WHERE id = $1',
        [processId],
      );
      if (!pRows || pRows.length === 0) {
        throw new ApiError(404, 'PROCESS_NOT_FOUND', 'Proceso no encontrado');
      }
      const proc = pRows[0];

      if (proc.modo !== 'B') {
        throw new ApiError(
          409,
          'MODE_B_REQUIRED',
          'La clave de respuestas solo está disponible para procesos configurados en Modo B',
        );
      }

      if (proc.estado !== 'GENERADO') {
        throw new ApiError(
          409,
          'STAGE_CONFLICT',
          `La clave de respuestas solo puede descargarse una vez generado el examen (estado actual: ${proc.estado})`,
        );
      }

      const egRows = await manager.query(
        `SELECT id, proceso_id, total_preguntas, composicion_digest, generado_at
         FROM preparacion.examen_generado
         WHERE proceso_id = $1`,
        [processId],
      );
      if (!egRows || egRows.length === 0) {
        throw new ApiError(404, 'EXAM_NOT_FOUND', 'No se encontró la composición del examen generado');
      }
      const eg = egRows[0];

      // Query answers bound to examen_pregunta
      const ansRows = await manager.query(
        `SELECT 
           ep.numero_final,
           ep.categoria_codigo_snapshot,
           ep.categoria_nombre_snapshot,
           ep.pregunta_version_id,
           rp.respuesta_cifrada,
           rp.key_id,
           rp.key_version,
           rp.crypto_version
         FROM preparacion.examen_pregunta ep
         JOIN preparacion.respuesta_protegida rp ON rp.pregunta_version_id = ep.pregunta_version_id
         WHERE ep.examen_id = $1
         ORDER BY ep.numero_final ASC`,
        [eg.id],
      );

      const items: AnswerKeyItem[] = [];

      for (const row of ansRows) {
        const decrypted = await this.cryptoService.reveal(
          {
            ciphertext: row.respuesta_cifrada,
            digest: new Uint8Array(),
            keyId: row.key_id,
            keyVersion: row.key_version,
            cryptoVersion: row.crypto_version,
          },
          {
            processId,
            questionVersionId: row.pregunta_version_id,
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

        items.push({
          numeroFinal: row.numero_final,
          categoriaCodigo: row.categoria_codigo_snapshot,
          categoriaNombre: row.categoria_nombre_snapshot,
          posicion,
          letra: positionToLetter(posicion),
        });
      }

      const metadata: ExamDocumentMetadata = {
        procesoId: proc.id,
        procesoCodigo: proc.anio ? String(proc.anio) : proc.id,
        procesoNombre: proc.nombre,
        examenId: eg.id,
        totalPreguntas: Number(eg.total_preguntas),
        composicionDigest: eg.composicion_digest,
        generadoAt: eg.generado_at instanceof Date ? eg.generado_at.toISOString() : String(eg.generado_at),
      };

      const buffer = await this.pdfGenerator.generateAnswerKeyPdf(metadata, items);
      const sha256 = createHash('sha256').update(new Uint8Array(buffer)).digest('hex');
      const fileName = `clave-respuestas-${proc.anio || proc.id}.pdf`;

      // SUPERADMIN generates ZERO audit rows per central policy

      return { buffer, fileName, sha256 };
    });
  }
}