import type { EntityManager } from 'typeorm';
import { ApiError } from '../../http/api-error';
import { evaluateReceptionReadiness } from './process-readiness.helpers';
import { ModeBService } from '../../mode-b/mode-b.service';

export async function validateTransitionPreconditions(
  manager: EntityManager,
  current: any,
  destino: string,
  now: Date,
): Promise<{ newConfigFrozenAt: any; newSeleccionStartedAt: any }> {
  const id = current.id;
  const estadoActual = current.estado;

  if (destino === 'BORRADOR') {
    throw new ApiError(409, 'INVALID_TRANSITION', 'Cannot transition back to BORRADOR');
  }

  let newConfigFrozenAt = current.config_frozen_at;
  let newSeleccionStartedAt = current.seleccion_started_at;

  if (estadoActual === 'BORRADOR' && destino === 'RECEPCION_PREGUNTAS') {

    const readiness = await evaluateReceptionReadiness(manager, id, current);
    if (!readiness.ready) {
      const failedNonDecl = readiness.checks.find((c) => c.code !== 'DECLARACION_JURADA' && !c.completed);
      if (failedNonDecl) {
        throw new ApiError(409, 'PRECONDITION_FAILED', failedNonDecl.message);
      }
      const declCheck = readiness.checks.find((c) => c.code === 'DECLARACION_JURADA');
      if (declCheck && !declCheck.completed) {
        throw new ApiError(
          409,
          'DECLARATION_NOT_CONFIGURED',
          'No puede habilitar la recepción porque falta fijar la Declaración Jurada del proceso.',
        );
      }
      const failedCheck = readiness.checks.find((c) => !c.completed);
      throw new ApiError(
        409,
        'PRECONDITION_FAILED',
        failedCheck ? failedCheck.message : 'No se cumplen todos los requisitos para habilitar la recepción.',
      );
    }

    newConfigFrozenAt = now;
    await ensureProcessUniversityCategories(manager, id);
  } else if (estadoActual === 'RECEPCION_PREGUNTAS' && destino === 'SELECCION_EXPERTOS') {
    // Precondition 0: In Mode B, every question in accepted batches must have a protected answer
    if (current.modo === 'B') {
      const missingAnswers = await manager.query(
        `SELECT count(*)::int AS cnt
         FROM preparacion.pregunta_version pv
         JOIN preparacion.lote_importacion li ON li.id = pv.lote_id
         LEFT JOIN preparacion.respuesta_protegida rp ON rp.pregunta_version_id = pv.id
         WHERE pv.proceso_id = $1 AND li.estado = 'ACEPTADO' AND rp.pregunta_version_id IS NULL`,
        [id],
      );
      if ((missingAnswers[0]?.cnt ?? 0) > 0) {
        throw new ApiError(
          409,
          'MISSING_PROTECTED_ANSWERS',
          `Cannot enter selection in Mode B with ${missingAnswers[0].cnt} questions missing protected answers`,
        );
      }
    }

    // Precondition 1: Individual university upload check (relaxed: transition depends on Precondition 4 global bank coverage)
    // Universities may submit partial batches or omit categories as long as global bank covers exam quota.

    // Precondition 2: No pending or approved correction requests exist
    const pendingCorrections = await manager.query(
      'SELECT count(*)::int AS cnt FROM preparacion.solicitud_correccion ' +
        'WHERE proceso_id = $1 AND estado IN (\'PENDIENTE\', \'APROBADA\')',
      [id],
    );
    if ((pendingCorrections[0]?.cnt ?? 0) > 0) {
      throw new ApiError(
        409,
        'PRECONDITION_FAILED',
        'Cannot enter selection with pending or approved correction requests',
      );
    }

    // Precondition 2b: Active titular responsible must have accepted the official Sworn Declaration
    const missingAcceptances = await manager.query(
      'SELECT pu.codigo_snapshot ' +
        'FROM preparacion.proceso_universidad pu ' +
        'JOIN preparacion.proceso_contenido pc ' +
        '  ON pc.proceso_id = pu.proceso_id AND pc.tipo = \'DECLARACION\' AND pc.vigente_hasta IS NULL ' +
        'LEFT JOIN preparacion.designacion_responsable dr ' +
        '  ON dr.proceso_universidad_id = pu.id AND dr.finalizado_at IS NULL ' +
        'LEFT JOIN preparacion.aceptacion_declaracion ad ' +
        '  ON ad.designacion_id = dr.id AND ad.contenido_version_id = pc.contenido_version_id ' +
        'WHERE pu.proceso_id = $1 AND pu.habilitada = true ' +
        '  AND (dr.id IS NULL OR ad.id IS NULL)',
      [id],
    );
    if (missingAcceptances.length > 0) {
      throw new ApiError(
        409,
        'PRECONDITION_FAILED',
        `Todas las universidades participantes deben contar con responsable oficial y aceptación vigente de la Declaración Jurada (${missingAcceptances.map((m: any) => m.codigo_snapshot).join(', ')} pendientes)`,
      );
    }

    // Precondition 3: Categories must have at least one enabled assigned expert
    const activeCats = await manager.query(
      'SELECT pc.id, pc.categoria_id, pc.codigo_snapshot, pc.cuota_examen ' +
        'FROM preparacion.proceso_categoria pc ' +
        'WHERE pc.proceso_id = $1 AND pc.habilitada = true ORDER BY pc.orden ASC',
      [id],
    );
    if (activeCats.length === 0) {
      throw new ApiError(409, 'PRECONDITION_FAILED', 'Process must have at least one active category');
    }

    for (const cat of activeCats) {
      const expertsCount = await manager.query(
        'SELECT count(*)::int AS cnt FROM preparacion.experto_categoria ec ' +
          'JOIN preparacion.proceso_experto pe ON pe.id = ec.proceso_experto_id ' +
          'JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id ' +
          'WHERE ec.proceso_id = $1 AND ec.proceso_categoria_id = $2 ' +
          'AND ec.habilitado = true AND pe.habilitado = true AND u.habilitado = true',
        [id, cat.id],
      );
      if ((expertsCount[0]?.cnt ?? 0) < 1) {
        throw new ApiError(
          409,
          'PRECONDITION_FAILED',
          `Category ${cat.codigo_snapshot} has no assigned enabled experts`,
        );
      }

      // Precondition 4: Valid bank questions must cover cuota_examen
      const bankCount = await manager.query(
        'SELECT count(pv.id)::int AS cnt FROM preparacion.proceso_universidad_categoria puc ' +
          'INNER JOIN preparacion.lote_importacion li ON li.id = puc.lote_vigente_id AND li.estado = \'ACEPTADO\' ' +
          'INNER JOIN preparacion.pregunta_version pv ON pv.lote_id = li.id ' +
          'WHERE puc.proceso_id = $1 AND puc.habilitada = true AND pv.proceso_categoria_id = $2',
        [id, cat.id],
      );
      const validQuestions = bankCount[0]?.cnt ?? 0;
      if (validQuestions < Number(cat.cuota_examen)) {
        throw new ApiError(
          409,
          'PRECONDITION_FAILED',
          `Category ${cat.codigo_snapshot} bank questions (${validQuestions}) cannot cover exam quota (${cat.cuota_examen})`,
        );
      }
    }

    // Precondition 5: Reception stage must be operationally closed
    const activeOverride = await manager.query(
      'SELECT accion FROM preparacion.override_etapa WHERE proceso_id = $1 AND etapa = \'RECEPCION\' AND revocado_at IS NULL ORDER BY desde DESC LIMIT 1',
      [id],
    );
    let recepcionAbierta = false;
    if (activeOverride.length > 0) {
      recepcionAbierta = activeOverride[0].accion === 'ABRIR';
    } else if (current.recepcion_inicio && current.recepcion_fin) {
      const start = new Date(current.recepcion_inicio).getTime();
      const end = new Date(current.recepcion_fin).getTime();
      const curTime = now.getTime();
      recepcionAbierta = curTime >= start && curTime < end;
    }

    if (recepcionAbierta) {
      throw new ApiError(
        409,
        'STAGE_STILL_OPEN',
        'No se puede avanzar a la selección por Comité Ad Hoc mientras la etapa de recepción de preguntas continúe operativamente abierta.',
      );
    }

    if (!newSeleccionStartedAt) {
      newSeleccionStartedAt = now;
    }
  } else if (estadoActual === 'SELECCION_EXPERTOS' && destino === 'REVISION_EXAMEN') {
    // Precondition 1: Zero active pending reservations (estado = 'RESERVADA')
    const pendingReservations = await manager.query(
      'SELECT count(*)::int AS cnt FROM preparacion.seleccion_pregunta WHERE proceso_id = $1 AND estado = $2',
      [id, 'RESERVADA'],
    );
    if ((pendingReservations[0]?.cnt ?? 0) > 0) {
      throw new ApiError(
        409,
        'PRECONDITION_FAILED',
        `Cannot advance to REVISION_EXAMEN with ${pendingReservations[0].cnt} pending reservations`,
      );
    }

    // Precondition 2: Each category must have confirmed questions exactly equal to cuota_examen
    const cats = await manager.query(
      'SELECT pc.id, pc.codigo_snapshot, pc.cuota_examen ' +
        'FROM preparacion.proceso_categoria pc ' +
        'WHERE pc.proceso_id = $1 AND pc.habilitada = true ORDER BY pc.orden ASC',
      [id],
    );

    let totalConfirmed = 0;
    for (const cat of cats) {
      const confCount = await manager.query(
        'SELECT count(*)::int AS cnt FROM preparacion.seleccion_pregunta ' +
          'WHERE proceso_id = $1 AND proceso_categoria_id = $2 AND estado = $3',
        [id, cat.id, 'CONFIRMADA'],
      );
      const confirmed = confCount[0]?.cnt ?? 0;
      totalConfirmed += confirmed;
      if (confirmed !== Number(cat.cuota_examen)) {
        throw new ApiError(
          409,
          'PRECONDITION_FAILED',
          `Category ${cat.codigo_snapshot} quota not met: expected ${cat.cuota_examen} confirmed, found ${confirmed}`,
        );
      }
    }

    // Precondition 3: Total confirmed questions must match process total_preguntas
    if (current.total_preguntas && totalConfirmed !== Number(current.total_preguntas)) {
      throw new ApiError(
        409,
        'PRECONDITION_FAILED',
        `Total confirmed questions (${totalConfirmed}) does not match required process total (${current.total_preguntas})`,
      );
    }
  } else if (estadoActual === 'REVISION_EXAMEN' && destino === 'CERRADO') {
    // Precondition 0: In Mode B, verify 100% of effective questions have a protected answer
    if (current.modo === 'B') {
      await ModeBService.assertModeBReadyForClose(manager, id);
    }

    // Precondition 1: Zero open observations
    const openObservations = await manager.query(
      `SELECT count(*)::int AS cnt
       FROM preparacion.observacion_pregunta
       WHERE proceso_id = $1 AND estado = 'ABIERTA'`,
      [id],
    );
    if ((openObservations[0]?.cnt ?? 0) > 0) {
      throw new ApiError(
        409,
        'PRECONDITION_FAILED',
        `Cannot close process with ${openObservations[0].cnt} open observations`,
      );
    }

    // Precondition 2: Each category must have effective questions exactly equal to cuota_examen
    const cats = await manager.query(
      `SELECT pc.id, pc.codigo_snapshot, pc.cuota_examen
       FROM preparacion.proceso_categoria pc
       WHERE pc.proceso_id = $1 AND pc.habilitada = true
       ORDER BY pc.orden ASC`,
      [id],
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
       SELECT proceso_categoria_id, COUNT(*)::int AS efectivas
       FROM efectivas
       GROUP BY proceso_categoria_id`,
      [id],
    );

    const statsMap = new Map<string, number>();
    for (const s of effectiveStats) {
      statsMap.set(s.proceso_categoria_id, Number(s.efectivas));
    }

    let totalEfectivas = 0;
    for (const cat of cats) {
      const efectivas = statsMap.get(cat.id) ?? 0;
      totalEfectivas += efectivas;
      if (efectivas !== Number(cat.cuota_examen)) {
        throw new ApiError(
          409,
          'PRECONDITION_FAILED',
          `Category ${cat.codigo_snapshot} quota not met: expected ${cat.cuota_examen} effective questions, found ${efectivas}`,
        );
      }
    }

    // Precondition 3: Total effective questions must match process total_preguntas
    if (current.total_preguntas && totalEfectivas !== Number(current.total_preguntas)) {
      throw new ApiError(
        409,
        'PRECONDITION_FAILED',
        `Total effective questions (${totalEfectivas}) does not match required process total (${current.total_preguntas})`,
      );
    }
  } else if (estadoActual === 'CERRADO' && destino === 'GENERADO') {
    const existingExam = await manager.query(
      'SELECT id FROM preparacion.examen_generado WHERE proceso_id = $1',
      [id],
    );
    if (!existingExam || existingExam.length === 0) {
      throw new ApiError(
        409,
        'EXAM_NOT_COMPOSED',
        'Exam composition and final question generation must be executed to transition to GENERADO',
      );
    }
  } else {
    throw new ApiError(409, 'INVALID_TRANSITION', `Invalid state transition from ${estadoActual} to ${destino}`);
  }

  return { newConfigFrozenAt, newSeleccionStartedAt };
}

export async function ensureProcessUniversityCategories(manager: EntityManager, procesoId: string): Promise<void> {
  await manager.query(`
    INSERT INTO preparacion.proceso_universidad_categoria (
      id, proceso_id, universidad_id, proceso_universidad_id,
      proceso_categoria_id, estado, habilitada, row_version, created_at, updated_at
    )
    SELECT
      gen_random_uuid(),
      pu.proceso_id,
      pu.universidad_id,
      pu.id,
      pc.id,
      'PENDIENTE',
      (pu.habilitada AND pc.habilitada),
      1,
      NOW(),
      NOW()
    FROM preparacion.proceso_universidad pu
    CROSS JOIN preparacion.proceso_categoria pc
    LEFT JOIN preparacion.proceso_universidad_categoria puc
      ON puc.proceso_universidad_id = pu.id AND puc.proceso_categoria_id = pc.id
    WHERE pu.proceso_id = $1 AND pc.proceso_id = $1 AND puc.id IS NULL
    ON CONFLICT (proceso_universidad_id, proceso_categoria_id) DO NOTHING
  `, [procesoId]);
}

