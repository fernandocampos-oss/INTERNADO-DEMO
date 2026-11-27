import { randomUUID } from 'crypto';
import type { EntityManager } from 'typeorm';
import { CryptoService } from '../crypto/crypto.service';
import { ApiError } from '../http/errors';
import {
  UploadPreconditionsResult,
  validateUploadPreconditions,
} from './preconditions.service';

export interface AlternativeInput {
  posicion: number;
  texto: string;
}

export interface QuestionInput {
  codigoOriginal: string;
  categoriaId: string;
  enunciado: string;
  alternativas: AlternativeInput[];
  respuestaCorrecta?: string; // Only valid/required for Mode B
  posicion?: number;
}

export interface CreateQuestionBatchInput {
  procesoId: string;
  universidadId: string;
  usuarioId: string;
  procesoCategoriaId: string;
  archivoNombreOriginal: string;
  archivoSizeBytes: number | string;
  archivoSha256: Buffer;
  preguntas: QuestionInput[];
  now?: Date;
  loteAnteriorId?: string | null;
  solicitudId?: string | null;
}

export interface QuestionBatchResult {
  loteId: string;
  numeroVersion: number;
  conteoPreguntas: number;
  preguntaVersiones: Array<{
    codigoOriginal: string;
    preguntaId: string;
    preguntaVersionId: string;
    numeroVersion: number;
  }>;
}


export interface RevealedQuestion {
  preguntaVersionId: string;
  codigoOriginal: string;
  numeroVersion: number;
  categoriaId: string;
  enunciado: string;
  alternativas: Array<{
    posicion: number;
    texto: string;
  }>;
  respuestaCorrecta?: string;
}

export class QuestionsService {
  /**
   * Validates all domain preconditions for question uploads.
   */
  async validatePreconditions(
    manager: EntityManager,
    input: { procesoId: string; universidadId: string; usuarioId: string; now?: Date },
  ): Promise<UploadPreconditionsResult> {
    return validateUploadPreconditions(manager, input);
  }

  /**
   * Persists a question batch transactionally with application-level authenticated encryption.
   * Plaintext statements, alternatives, and answers are NEVER written to PostgreSQL.
   */
  async persistQuestionBatch(
    manager: EntityManager,
    cryptoService: CryptoService,
    input: CreateQuestionBatchInput,
  ): Promise<QuestionBatchResult> {
    const now = input.now ?? new Date();

    // 1. Validate domain preconditions
    const preconditions = await validateUploadPreconditions(manager, {
      procesoId: input.procesoId,
      universidadId: input.universidadId,
      usuarioId: input.usuarioId,
      now,
    });

    const { proceso, procesoUniversidad, designacion, aceptacion } = preconditions;

    if (!input.preguntas || input.preguntas.length === 0) {
      throw new ApiError(400, 'INVALID_INPUT', 'Questions list cannot be empty');
    }

    // 2. Load and validate categories for this process
    const activeCategories = await manager.query(
      `SELECT pc.id AS proceso_categoria_id, pc.categoria_id
       FROM preparacion.proceso_categoria pc
       WHERE pc.proceso_id = $1 AND pc.habilitada = true`,
      [input.procesoId],
    );

    const categoryMap = new Map<string, string>(); // categoria_id -> proceso_categoria_id
    let targetProcesoCategoria: any = null;
    for (const cat of activeCategories) {
      categoryMap.set(cat.categoria_id, cat.proceso_categoria_id);
      if (
        (input.procesoCategoriaId && (cat.proceso_categoria_id === input.procesoCategoriaId || cat.categoria_id === input.procesoCategoriaId)) ||
        (!input.procesoCategoriaId && input.preguntas && input.preguntas[0] && cat.categoria_id === input.preguntas[0].categoriaId)
      ) {
        targetProcesoCategoria = cat;
      }
    }

    if (!targetProcesoCategoria) {
      throw new ApiError(
        400,
        'INVALID_CATEGORY',
        `Process category ${input.procesoCategoriaId || (input.preguntas && input.preguntas[0]?.categoriaId)} is not active in process ${input.procesoId}`,
      );
    }
    input.procesoCategoriaId = targetProcesoCategoria.proceso_categoria_id;

    // Validate structural requirements on each question
    const expectedAlternativesCount = proceso.numero_alternativas;
    const isModeA = proceso.modo === 'A';

    for (const q of input.preguntas) {
      if (!q.codigoOriginal || !q.codigoOriginal.trim()) {
        throw new ApiError(400, 'INVALID_INPUT', 'Each question must have an original code');
      }

      if (q.categoriaId !== targetProcesoCategoria.categoria_id) {
        throw new ApiError(
          400,
          'INVALID_CATEGORY',
          `Question category ${q.categoriaId} does not match target category ${targetProcesoCategoria.categoria_id}`,
        );
      }

      if (!q.enunciado || !q.enunciado.trim()) {
        throw new ApiError(
          400,
          'INVALID_INPUT',
          `Question ${q.codigoOriginal} cannot have empty statement`,
        );
      }

      if (!q.alternativas || q.alternativas.length !== expectedAlternativesCount) {
        throw new ApiError(
          400,
          'INVALID_ALTERNATIVES_COUNT',
          `Question ${q.codigoOriginal} must have exactly ${expectedAlternativesCount} alternatives`,
        );
      }

      // Check unique positions 1..N
      const positions = new Set<number>();
      for (const alt of q.alternativas) {
        if (alt.posicion < 1 || alt.posicion > expectedAlternativesCount) {
          throw new ApiError(
            400,
            'INVALID_POSITION',
            `Alternative position ${alt.posicion} is out of bounds (1..${expectedAlternativesCount})`,
          );
        }
        if (positions.has(alt.posicion)) {
          throw new ApiError(
            400,
            'DUPLICATE_POSITION',
            `Duplicate alternative position ${alt.posicion} in question ${q.codigoOriginal}`,
          );
        }
        positions.add(alt.posicion);
        if (!alt.texto || !alt.texto.trim()) {
          throw new ApiError(
            400,
            'INVALID_INPUT',
            `Alternative text cannot be empty in question ${q.codigoOriginal}`,
          );
        }
      }

      // Mode A forbids correct answers; Mode B requires correct answer
      if (isModeA && q.respuestaCorrecta !== undefined && q.respuestaCorrecta !== null && q.respuestaCorrecta !== '') {
        throw new ApiError(
          400,
          'MODE_A_NO_ANSWERS',
          `Question ${q.codigoOriginal}: Mode A prohibits storing correct answers`,
        );
      }

      if (!isModeA && (!q.respuestaCorrecta || !q.respuestaCorrecta.trim())) {
        throw new ApiError(
          400,
          'MODE_B_REQUIRES_ANSWER',
          `Question ${q.codigoOriginal}: Mode B requires specifying the correct answer`,
        );
      }
    }

    // 3. Determine next version number for this university/process/category batch
    const versionRows = await manager.query(
      `SELECT COALESCE(MAX(numero_version), 0) + 1 AS next_ver
       FROM preparacion.lote_importacion
       WHERE proceso_universidad_id = $1 AND proceso_categoria_id = $2`,
      [procesoUniversidad.id, input.procesoCategoriaId],
    );
    const batchVersion = parseInt(versionRows[0].next_ver, 10);

    // 4. Insert lote_importacion
    const loteId = randomUUID();
    await manager.query(
      `INSERT INTO preparacion.lote_importacion (
        id, proceso_universidad_id, proceso_id, universidad_id,
        proceso_categoria_id, designacion_id, aceptacion_id, numero_version, estado,
        recibido_at, aceptado_at, conteo_preguntas,
        archivo_nombre_original, archivo_size_bytes, archivo_sha256,
        lote_anterior_id, solicitud_id, created_at, cargado_por
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
      [
        loteId,
        procesoUniversidad.id,
        input.procesoId,
        input.universidadId,
        input.procesoCategoriaId,
        designacion.id,
        aceptacion.id,
        batchVersion,
        'ACEPTADO',
        now,
        now,
        input.preguntas.length,
        input.archivoNombreOriginal,
        input.archivoSizeBytes.toString(),
        input.archivoSha256,
        input.loteAnteriorId ?? null,
        input.solicitudId ?? null,
        now,
        input.usuarioId,
      ],
    );

    // 5. Persist each question and question version with encrypted fields
    // Alternativa B: Every batch creates independent, brand-new question entities.
    // Replacement batches do not pair rows with historical batches.
    const persistedVersions: QuestionBatchResult['preguntaVersiones'] = [];

    for (const q of input.preguntas) {
      const preguntaId = randomUUID();
      await manager.query(
        `INSERT INTO preparacion.pregunta (
          id, proceso_universidad_id, proceso_id, universidad_id,
          codigo_original, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6)`,
        [preguntaId, procesoUniversidad.id, input.procesoId, input.universidadId, q.codigoOriginal, now],
      );

      const questionVersionNumber = 1;
      const preguntaVersionId = randomUUID();

      // Encrypt statement (enunciado)
      const protectedEnunciado = await cryptoService.protect(q.enunciado, {
        processId: input.procesoId,
        questionVersionId: preguntaVersionId,
        field: 'enunciado',
        purpose: 'QUESTION_CONTENT',
      });

      // Insert pregunta_version
      await manager.query(
        `INSERT INTO preparacion.pregunta_version (
          id, pregunta_id, lote_id, proceso_id, categoria_id,
          proceso_categoria_id, numero_version, enunciado_cifrado,
          enunciado_digest, key_id, key_version, crypto_version, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [
          preguntaVersionId,
          preguntaId,
          loteId,
          input.procesoId,
          q.categoriaId,
          input.procesoCategoriaId,
          questionVersionNumber,
          protectedEnunciado.ciphertext,
          protectedEnunciado.digest,
          protectedEnunciado.keyId,
          protectedEnunciado.keyVersion,
          protectedEnunciado.cryptoVersion,
          now,
        ],
      );

      // Encrypt and insert each alternative
      for (const alt of q.alternativas) {
        const alternativaId = randomUUID();
        const protectedAlt = await cryptoService.protect(alt.texto, {
          processId: input.procesoId,
          questionVersionId: preguntaVersionId,
          field: `alternativa_${alt.posicion}`,
          purpose: 'QUESTION_CONTENT',
        });

        await manager.query(
          `INSERT INTO preparacion.alternativa (
            id, pregunta_version_id, posicion, texto_cifrado,
            texto_digest, key_id, key_version, crypto_version, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            alternativaId,
            preguntaVersionId,
            alt.posicion,
            protectedAlt.ciphertext,
            protectedAlt.digest,
            protectedAlt.keyId,
            protectedAlt.keyVersion,
            protectedAlt.cryptoVersion,
            now,
          ],
        );
      }

      // If Mode B, encrypt and insert respuesta_protegida
      if (!isModeA && q.respuestaCorrecta) {
        const parsedPos = parseInt(q.respuestaCorrecta, 10);
        const answerPayload = !isNaN(parsedPos)
          ? JSON.stringify({ posicion: parsedPos })
          : q.respuestaCorrecta;
        const protectedAnswer = await cryptoService.protect(answerPayload, {
          processId: input.procesoId,
          questionVersionId: preguntaVersionId,
          field: 'respuesta',
          purpose: 'CORRECT_ANSWER',
        });

        await manager.query(
          `INSERT INTO preparacion.respuesta_protegida (
            pregunta_version_id, respuesta_cifrada, key_id,
            key_version, crypto_version, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            preguntaVersionId,
            protectedAnswer.ciphertext,
            protectedAnswer.keyId,
            protectedAnswer.keyVersion,
            protectedAnswer.cryptoVersion,
            now,
          ],
        );
      }

      persistedVersions.push({
        codigoOriginal: q.codigoOriginal,
        preguntaId,
        preguntaVersionId,
        numeroVersion: questionVersionNumber,
      });
    }

    // 6. Update active batch pointer on proceso_universidad_categoria
    const updateResult = await manager.query(
      `UPDATE preparacion.proceso_universidad_categoria
       SET lote_vigente_id = $1, estado = 'CARGADO', updated_at = $2, row_version = row_version + 1
       WHERE proceso_universidad_id = $3 AND proceso_categoria_id = $4`,
      [loteId, now, procesoUniversidad.id, input.procesoCategoriaId],
    );

    if (updateResult[1] === 0) {
      await manager.query(
        `INSERT INTO preparacion.proceso_universidad_categoria (
          id, proceso_id, universidad_id, proceso_universidad_id,
          proceso_categoria_id, lote_vigente_id, estado, habilitada, row_version, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1, $9, $10)`,
        [
          randomUUID(),
          input.procesoId,
          input.universidadId,
          procesoUniversidad.id,
          input.procesoCategoriaId,
          loteId,
          'CARGADO',
          true,
          now,
          now,
        ],
      );
    }

    // Touch proceso_universidad
    await manager.query(
      `UPDATE preparacion.proceso_universidad
       SET updated_at = $1, row_version = row_version + 1
       WHERE id = $2`,
      [now, procesoUniversidad.id],
    );

    return {
      loteId,
      numeroVersion: batchVersion,
      conteoPreguntas: input.preguntas.length,
      preguntaVersiones: persistedVersions,
    };

  }

  /**
   * Decrypts and reveals question content in-memory using an authorized KeyProvider.
   * Verifies SHA-256 digests and authenticated AAD context.
   */
  async revealQuestion(
    manager: EntityManager,
    cryptoService: CryptoService,
    preguntaVersionId: string,
  ): Promise<RevealedQuestion> {
    const versionRows = await manager.query(
      `SELECT pv.id, pv.proceso_id, pv.categoria_id, pv.numero_version,
              pv.enunciado_cifrado, pv.enunciado_digest, pv.key_id,
              pv.key_version, pv.crypto_version, p.codigo_original
       FROM preparacion.pregunta_version pv
       JOIN preparacion.pregunta p ON p.id = pv.pregunta_id
       WHERE pv.id = $1`,
      [preguntaVersionId],
    );

    if (!versionRows || versionRows.length === 0) {
      throw new ApiError(404, 'NOT_FOUND', 'Question version not found');
    }

    const pv = versionRows[0];

    // Decrypt statement
    const enunciado = await cryptoService.reveal(
      {
        ciphertext: pv.enunciado_cifrado,
        digest: pv.enunciado_digest,
        keyId: pv.key_id,
        keyVersion: pv.key_version,
        cryptoVersion: pv.crypto_version,
      },
      {
        processId: pv.proceso_id,
        questionVersionId: pv.id,
        field: 'enunciado',
        purpose: 'QUESTION_CONTENT',
      },
    );

    // Load and decrypt alternatives
    const altRows = await manager.query(
      `SELECT id, posicion, texto_cifrado, texto_digest, key_id, key_version, crypto_version
       FROM preparacion.alternativa
       WHERE pregunta_version_id = $1
       ORDER BY posicion ASC`,
      [preguntaVersionId],
    );

    const alternativas: RevealedQuestion['alternativas'] = [];
    for (const alt of altRows) {
      const texto = await cryptoService.reveal(
        {
          ciphertext: alt.texto_cifrado,
          digest: alt.texto_digest,
          keyId: alt.key_id,
          keyVersion: alt.key_version,
          cryptoVersion: alt.crypto_version,
        },
        {
          processId: pv.proceso_id,
          questionVersionId: pv.id,
          field: `alternativa_${alt.posicion}`,
          purpose: 'QUESTION_CONTENT',
        },
      );
      alternativas.push({
        posicion: alt.posicion,
        texto,
      });
    }

    // Check if protected answer exists (Mode B)
    let respuestaCorrecta: string | undefined;
    const answerRows = await manager.query(
      `SELECT respuesta_cifrada, key_id, key_version, crypto_version
       FROM preparacion.respuesta_protegida
       WHERE pregunta_version_id = $1`,
      [preguntaVersionId],
    );

    if (answerRows && answerRows.length > 0) {
      const ans = answerRows[0];
      const rawDecrypted = await cryptoService.reveal(
        {
          ciphertext: ans.respuesta_cifrada,
          digest: new Uint8Array(),
          keyId: ans.key_id,
          keyVersion: ans.key_version,
          cryptoVersion: ans.crypto_version,
        },
        {
          processId: pv.proceso_id,
          questionVersionId: pv.id,
          field: 'respuesta',
          purpose: 'CORRECT_ANSWER',
        },
      );
      try {
        const parsed = JSON.parse(rawDecrypted);
        if (typeof parsed === 'object' && parsed !== null && parsed.posicion !== undefined) {
          respuestaCorrecta = String(parsed.posicion);
        } else {
          respuestaCorrecta = rawDecrypted;
        }
      } catch {
        respuestaCorrecta = rawDecrypted;
      }
    }

    return {
      preguntaVersionId: pv.id,
      codigoOriginal: pv.codigo_original,
      numeroVersion: pv.numero_version,
      categoriaId: pv.categoria_id,
      enunciado,
      alternativas,
      respuestaCorrecta,
    };
  }
}
