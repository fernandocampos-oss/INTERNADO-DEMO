import type { EntityManager } from 'typeorm';
import { ApiError } from '../http/errors';

export interface ValidatePreconditionsInput {
  procesoId: string;
  universidadId: string;
  usuarioId: string;
  now?: Date;
}

export interface UploadPreconditionsResult {
  proceso: {
    id: string;
    nombre: string;
    anio: number;
    estado: string;
    modo: 'A' | 'B';
    total_preguntas: number;
    numero_alternativas: number;
    recepcion_inicio: Date | null;
    recepcion_fin: Date | null;
  };
  procesoUniversidad: {
    id: string;
    proceso_id: string;
    universidad_id: string;
    habilitada: boolean;
  };
  designacion: {
    id: string;
    proceso_universidad_id: string;
    usuario_id: string;
    finalizado_at: Date | null;
  };
  aceptacion: {
    id: string;
    designacion_id: string;
    contenido_version_id: string;
    aceptada_at: Date;
  };
  contenidoVersionId: string;
}

/**
 * Validates domain preconditions before an institution can upload/persist question batches:
 * 1. Process is in question reception stage and reception window/gate is open.
 * 2. University is an active, enabled participant in this process.
 * 3. The acting user is the designated, active titular responsible belonging to the university.
 * 4. The active titular responsible has accepted the current official Sworn Declaration version.
 */
export async function validateUploadPreconditions(
  manager: EntityManager,
  input: ValidatePreconditionsInput,
): Promise<UploadPreconditionsResult> {
  const now = input.now ?? new Date();

  // 1. Process exists and is in RECEPCION_PREGUNTAS
  const processRows = await manager.query(
    `SELECT id, nombre, anio, estado, modo, total_preguntas, numero_alternativas,
            recepcion_inicio, recepcion_fin
     FROM preparacion.proceso_examen
     WHERE id = $1 FOR SHARE`,
    [input.procesoId],
  );

  if (!processRows || processRows.length === 0) {
    throw new ApiError(404, 'NOT_FOUND', 'Process not found');
  }

  const proceso = processRows[0];

  if (proceso.estado !== 'RECEPCION_PREGUNTAS') {
    throw new ApiError(
      409,
      'STAGE_NOT_ACTIVE',
      `Process is in stage ${proceso.estado}. Question reception is only permitted during RECEPCION_PREGUNTAS`,
    );
  }

  // Check stage gate (overrides and date interval)
  const overrideRows = await manager.query(
    `SELECT accion FROM preparacion.override_etapa
     WHERE proceso_id = $1 AND etapa = 'RECEPCION' AND revocado_at IS NULL
     ORDER BY desde DESC LIMIT 1`,
    [input.procesoId],
  );

  let stageGateOpen = false;
  if (overrideRows.length > 0) {
    stageGateOpen = overrideRows[0].accion === 'ABRIR';
  } else if (proceso.recepcion_inicio && proceso.recepcion_fin) {
    const start = new Date(proceso.recepcion_inicio).getTime();
    const end = new Date(proceso.recepcion_fin).getTime();
    const current = now.getTime();
    stageGateOpen = current >= start && current < end;
  }

  if (!stageGateOpen) {
    throw new ApiError(409, 'STAGE_GATE_CLOSED', 'Question reception window is currently closed');
  }

  // 2. University is an active participant in this process
  const uniRows = await manager.query(
    `SELECT id, proceso_id, universidad_id, habilitada
     FROM preparacion.proceso_universidad
     WHERE proceso_id = $1 AND universidad_id = $2`,
    [input.procesoId, input.universidadId],
  );

  if (!uniRows || uniRows.length === 0 || !uniRows[0].habilitada) {
    throw new ApiError(
      403,
      'UNIVERSITY_NOT_PARTICIPATING',
      'University is not an active participant in this process',
    );
  }

  const procesoUniversidad = uniRows[0];

  // 3. Titular responsible: must be active designation and match input.usuarioId
  const designationRows = await manager.query(
    `SELECT d.id, d.proceso_universidad_id, d.usuario_id, d.finalizado_at
     FROM preparacion.designacion_responsable d
     WHERE d.proceso_universidad_id = $1 AND d.finalizado_at IS NULL`,
    [procesoUniversidad.id],
  );

  if (!designationRows || designationRows.length === 0) {
    throw new ApiError(
      403,
      'NO_ACTIVE_RESPONSIBLE',
      'University has no active titular responsible designated for this process',
    );
  }

  const designacion = designationRows[0];

  if (designacion.usuario_id !== input.usuarioId) {
    throw new ApiError(
      403,
      'NOT_TITULAR_RESPONSIBLE',
      'Authenticated user is not the active titular responsible for this university',
    );
  }

  // Verify the titular user is enabled and belongs to this university
  const userCheckRows = await manager.query(
    `SELECT u.habilitado, uu.universidad_id
     FROM preparacion.usuario_aplicacion u
     JOIN preparacion.usuario_universidad uu ON uu.usuario_id = u.id
     WHERE u.id = $1`,
    [input.usuarioId],
  );

  if (
    !userCheckRows ||
    userCheckRows.length === 0 ||
    !userCheckRows[0].habilitado ||
    userCheckRows[0].universidad_id !== input.universidadId
  ) {
    throw new ApiError(
      403,
      'RESPONSIBLE_DISABLED',
      'Titular responsible is disabled or does not belong to this university',
    );
  }

  // 4. Official Sworn Declaration must be accepted by the active titular responsible
  const officialContentRows = await manager.query(
    `SELECT contenido_version_id
     FROM preparacion.proceso_contenido
     WHERE proceso_id = $1 AND tipo = 'DECLARACION' AND vigente_hasta IS NULL`,
    [input.procesoId],
  );

  if (!officialContentRows || officialContentRows.length === 0) {
    throw new ApiError(
      409,
      'DECLARACION_NOT_CONFIGURED',
      'Process has no official Sworn Declaration version configured',
    );
  }

  const officialVersionId = officialContentRows[0].contenido_version_id;

  const acceptanceRows = await manager.query(
    `SELECT id, designacion_id, contenido_version_id, aceptada_at
     FROM preparacion.aceptacion_declaracion
     WHERE designacion_id = $1 AND contenido_version_id = $2`,
    [designacion.id, officialVersionId],
  );

  if (!acceptanceRows || acceptanceRows.length === 0) {
    throw new ApiError(
      409,
      'DECLARACION_NOT_ACCEPTED',
      'Active titular responsible has not accepted the official Sworn Declaration for this process',
    );
  }

  const aceptacion = acceptanceRows[0];

  return {
    proceso,
    procesoUniversidad,
    designacion,
    aceptacion,
    contenidoVersionId: officialVersionId,
  };
}
