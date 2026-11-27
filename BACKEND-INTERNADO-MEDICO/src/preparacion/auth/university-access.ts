import type { EntityManager } from 'typeorm';

export interface UniversityClosure {
  procesoId: string;
  motivo: 'ENTREGA_COMPLETA' | 'RECEPCION_FINALIZADA';
  recibidas: number;
  esperadas: number;
}

export const ARCHIVED_PROCESS_SUFFIX = ' [ELIMINADO]';

export async function universityClosure(manager: EntityManager, userId: string, now: Date): Promise<UniversityClosure | null> {
  const processes: Array<{
    id: string;
    estado: string;
    recepcion_fin: Date | null;
    created_at: Date;
    updated_at: Date;
    override_accion: string | null;
    recepcion_transitioned_at: Date | null;
  }> = await manager.query(
    `SELECT p.id, p.estado, p.recepcion_fin, p.created_at, p.updated_at,
       (SELECT o.accion FROM preparacion.override_etapa o
        WHERE o.proceso_id=p.id AND o.etapa='RECEPCION' AND o.revocado_at IS NULL
        ORDER BY o.desde DESC LIMIT 1) AS override_accion,
       (SELECT MAX(tp.ocurrida_at) FROM preparacion.transicion_proceso tp
        WHERE tp.proceso_id=p.id AND tp.desde='RECEPCION_PREGUNTAS') AS recepcion_transitioned_at
     FROM preparacion.usuario_universidad uu
     JOIN preparacion.proceso_universidad pu ON pu.universidad_id=uu.universidad_id AND pu.habilitada=true
     JOIN preparacion.proceso_examen p ON p.id=pu.proceso_id
     WHERE uu.usuario_id=$1 AND p.estado<>'BORRADOR'
       AND RIGHT(p.nombre, 12) <> $2
     ORDER BY p.created_at DESC`,
    [userId, ARCHIVED_PROCESS_SUFFIX]
  );

  if (!processes.length) return null;

  // Consultar auditoría y estado del usuario para determinar si fue habilitado administrativamente de manera explícita
  const userRows: Array<{
    habilitado: boolean;
    disabled_at: Date | null;
    updated_at: Date;
    created_at: Date;
    admin_enabled_at: Date | null;
  }> = await manager.query(
    `SELECT u.habilitado, u.disabled_at, u.updated_at, u.created_at,
       (SELECT MAX(e.ocurrido_at) FROM preparacion.evento_auditoria e
        WHERE e.accion='users.enabled' AND e.objeto_id=u.id AND e.resultado='SUCCESS') AS admin_enabled_at
     FROM preparacion.usuario_aplicacion u WHERE u.id=$1`,
    [userId]
  );
  const userRow = userRows[0];
  const auditEnabledAt =
    userRow?.admin_enabled_at && (!userRow.disabled_at || new Date(userRow.admin_enabled_at) > new Date(userRow.disabled_at))
      ? new Date(userRow.admin_enabled_at)
      : null;
  const recordEnabledAt = userRow?.habilitado && !userRow.disabled_at ? new Date(userRow.updated_at) : null;
  const effectiveEnabledAt =
    auditEnabledAt && recordEnabledAt
      ? auditEnabledAt > recordEnabledAt
        ? auditEnabledAt
        : recordEnabledAt
      : (recordEnabledAt ?? auditEnabledAt);

  let latestClosure: UniversityClosure | null = null;
  for (const process of processes) {
    // Si la etapa de recepción tiene un override ABRIR activo durante RECEPCION_PREGUNTAS,
    // el acceso está formalmente abierto por administración para las universidades
    if (process.estado === 'RECEPCION_PREGUNTAS' && process.override_accion === 'ABRIR') {
      return null;
    }

    const totals: Array<{
      categorias: number;
      resueltas: number;
      recibidas: number;
      esperadas: number;
      ultimo_lote_at: Date | null;
    }> = await manager.query(
      `SELECT COUNT(pc.id)::int AS categorias,
         COUNT(puc.lote_vigente_id)::int AS resueltas,
         COALESCE(SUM(li.conteo_preguntas),0)::int AS recibidas,
         COALESCE(SUM(pc.aporte_por_universidad),0)::int AS esperadas,
         MAX(li.recibido_at) AS ultimo_lote_at
       FROM preparacion.proceso_categoria pc
       JOIN preparacion.proceso_universidad pu ON pu.proceso_id=pc.proceso_id
       JOIN preparacion.usuario_universidad uu ON uu.universidad_id=pu.universidad_id AND uu.usuario_id=$2
       LEFT JOIN preparacion.proceso_universidad_categoria puc
         ON puc.proceso_universidad_id=pu.id AND puc.proceso_categoria_id=pc.id AND puc.habilitada=true
       LEFT JOIN preparacion.lote_importacion li ON li.id=puc.lote_vigente_id
       WHERE pc.proceso_id=$1 AND pc.habilitada=true`,
      [process.id, userId]
    );
    const total = totals[0];
    const allCategoriesUploaded = total.categorias > 0 && total.resueltas === total.categorias;
    const lastBatchAt = total.ultimo_lote_at ? new Date(total.ultimo_lote_at) : null;

    // Solo se considera entrega completa automática si ocurrió con posterioridad a la última habilitación administrativa
    const completionAfterEnable = Boolean(
      allCategoriesUploaded && (!effectiveEnabledAt || (lastBatchAt && lastBatchAt >= effectiveEnabledAt))
    );

    // Solo se considera vencido si la fecha o cambio de etapa ocurrió con posterioridad a la habilitación administrativa
    const deadlinePassed = Boolean(
      process.recepcion_fin &&
        now >= new Date(process.recepcion_fin) &&
        process.override_accion !== 'ABRIR' &&
        (!effectiveEnabledAt || effectiveEnabledAt < new Date(process.recepcion_fin))
    );
    const transitionDate = process.recepcion_transitioned_at ? new Date(process.recepcion_transitioned_at) : null;
    const stageAdvanced = Boolean(
      process.estado !== 'RECEPCION_PREGUNTAS' &&
        (!effectiveEnabledAt || (transitionDate && effectiveEnabledAt < transitionDate))
    );
    const expired = deadlinePassed || stageAdvanced;

    // Si la universidad no ha completado luego de ser habilitada ni ha expirado, no se cierra el acceso
    if (!completionAfterEnable && !expired) {
      return null;
    }

    if (!latestClosure) {
      latestClosure = {
        procesoId: process.id,
        motivo: completionAfterEnable ? 'ENTREGA_COMPLETA' : 'RECEPCION_FINALIZADA',
        recibidas: total.recibidas,
        esperadas: total.esperadas,
      };
    }
  }
  return latestClosure;
}

export async function disableUniversityAccounts(manager: EntityManager, userId: string, now: Date): Promise<void> {
  const rows: Array<{ id: string }> = await manager.query(
    `UPDATE preparacion.usuario_aplicacion u
     SET habilitado=false, disabled_at=$2, updated_at=$2, row_version=row_version+1
     WHERE u.id=$1 AND u.habilitado=true AND u.rol_codigo='UNIVERSIDAD'
     RETURNING u.id`,
    [userId, now]
  );
  if (rows.length) {
    await manager.query(
      'UPDATE preparacion.sesion_usuario SET revoked_at=$1 WHERE usuario_id=ANY($2::uuid[]) AND revoked_at IS NULL',
      [now, rows.map((row) => row.id)]
    );
  }
}
