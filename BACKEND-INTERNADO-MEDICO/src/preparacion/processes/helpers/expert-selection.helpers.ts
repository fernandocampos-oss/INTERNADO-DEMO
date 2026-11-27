import type { EntityManager } from 'typeorm';
import { ApiError } from '../../http/api-error';
import type {
  SelectionProgressDto,
  SelectionCategoryProgressDto,
  MySelectionDto,
  MySelectionItemDto,
  ProcessExpertCategoryDto,
} from '../process.types';

export async function assertSelectionOperativelyActive(
  manager: EntityManager,
  processId: string,
  proc: any,
  clockNow: Date,
): Promise<void> {
  if (proc.estado !== 'SELECCION_EXPERTOS') {
    throw new ApiError(
      409,
      'STAGE_NOT_ACTIVE',
      'La selección de preguntas solo está permitida durante la etapa de SELECCION_EXPERTOS',
    );
  }

  const activeOverride = await manager.query(
    'SELECT accion FROM preparacion.override_etapa ' +
      'WHERE proceso_id = $1 AND etapa = \'SELECCION\' AND revocado_at IS NULL ' +
      'ORDER BY desde DESC LIMIT 1',
    [processId],
  );

  let etapaAbierta = false;
  if (activeOverride.length > 0) {
    etapaAbierta = activeOverride[0].accion === 'ABRIR';
  } else if (proc.seleccion_inicio && proc.seleccion_fin) {
    const start = new Date(proc.seleccion_inicio).getTime();
    const end = new Date(proc.seleccion_fin).getTime();
    const current = clockNow.getTime();
    etapaAbierta = current >= start && current < end;
  }

  if (!etapaAbierta) {
    throw new ApiError(
      409,
      'STAGE_NOT_ACTIVE',
      'La etapa de selección por Comité Ad Hoc se encuentra cerrada u operativamente inactiva',
    );
  }
}

export function buildSelectionProgressDto(
  processId: string,
  proc: any,
  catRows: any[],
  bankCounts: any[],
  selCounts: any[],
): SelectionProgressDto {
  const bankMap = new Map<string, number>();
  for (const b of bankCounts) {
    bankMap.set(b.proceso_categoria_id, Number(b.cnt));
  }

  const confMap = new Map<string, number>();
  const resMap = new Map<string, number>();
  for (const s of selCounts) {
    if (s.estado === 'CONFIRMADA') confMap.set(s.proceso_categoria_id, Number(s.cnt));
    if (s.estado === 'RESERVADA') resMap.set(s.proceso_categoria_id, Number(s.cnt));
  }

  let totalConfirmadas = 0;
  let totalReservadas = 0;
  let totalBanco = 0;
  let allCategoriesComplete = catRows.length > 0;

  const categoryItems: SelectionCategoryProgressDto[] = catRows.map((cat: any) => {
    const cuota = Number(cat.cuota_examen);
    const bTotal = bankMap.get(cat.proceso_categoria_id) || 0;
    const conf = confMap.get(cat.proceso_categoria_id) || 0;
    const res = resMap.get(cat.proceso_categoria_id) || 0;
    const disp = Math.max(0, bTotal - conf - res);
    const restante = Math.max(0, cuota - conf);
    const comp = conf === cuota;
    if (!comp) allCategoriesComplete = false;

    totalConfirmadas += conf;
    totalReservadas += res;
    totalBanco += bTotal;

    return {
      procesoCategoriaId: cat.proceso_categoria_id,
      categoriaId: cat.categoria_id,
      codigo: cat.codigo_snapshot,
      nombre: cat.nombre_snapshot,
      orden: Number(cat.orden),
      cuotaExamen: cuota,
      bancoTotal: bTotal,
      confirmadas: conf,
      reservadas: res,
      disponibles: disp,
      restanteCuota: restante,
      completada: comp,
      porcentajeAvance: cuota > 0 ? Math.round((conf / cuota) * 100) : 100,
    };
  });

  const totalReq = Number(proc.total_preguntas ?? 0);
  const listoParaRevision =
    allCategoriesComplete && totalReservadas === 0 && totalConfirmadas === totalReq;

  return {
    procesoId: processId,
    procesoNombre: proc.nombre,
    procesoEstado: proc.estado,
    totalRequerido: totalReq,
    totalConfirmadas,
    totalReservadas,
    totalBanco,
    listoParaRevision,
    categorias: categoryItems,
  };
}

export function buildMySelectionDto(
  processId: string,
  procesoExpertoId: string,
  selRows: any[],
): MySelectionDto {
  const reservadas: MySelectionItemDto[] = [];
  const confirmadas: MySelectionItemDto[] = [];

  for (const r of selRows) {
    const item: MySelectionItemDto = {
      seleccionId: r.seleccion_id ?? r.id,
      preguntaId: r.pregunta_id,
      preguntaVersionId: r.pregunta_version_id,
      codigoOriginal: r.codigo_original,
      categoriaId: r.categoria_id,
      categoriaCodigo: r.categoria_codigo ?? r.cat_codigo,
      categoriaNombre: r.categoria_nombre ?? r.cat_nombre,
      procesoCategoriaId: r.proceso_categoria_id,
      estado: r.estado,
      reservadaAt: new Date(r.reservada_at).toISOString(),
      confirmadaAt: r.confirmada_at ? new Date(r.confirmada_at).toISOString() : null,
    };
    if (r.estado === 'RESERVADA') reservadas.push(item);
    else if (r.estado === 'CONFIRMADA') confirmadas.push(item);
  }

  return {
    procesoId: processId,
    procesoExpertoId,
    totalReservadas: reservadas.length,
    totalConfirmadas: confirmadas.length,
    reservadas,
    confirmadas,
  };
}
