import type { EntityManager } from 'typeorm';
import { ApiError } from '../../http/api-error';
import type {
  ProcessReadinessDto,
  SelectionReadinessDto,
  ProcessReadinessCheckDto,
} from '../process.types';

const notFound = () => new ApiError(404, 'NOT_FOUND', 'Process not found');

export async function evaluateReceptionReadiness(
  manager: EntityManager,
  processId: string,
  procInput?: any,
): Promise<ProcessReadinessDto> {
  let proc = procInput;
  if (!proc) {
    const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1', [processId]);
    if (!rows[0]) throw notFound();
    proc = rows[0];
  }

  const unis = await manager.query(
    'SELECT count(*)::int AS cnt FROM preparacion.proceso_universidad WHERE proceso_id = $1 AND habilitada = true',
    [processId],
  );
  const uniCount = unis[0]?.cnt ?? 0;

  const cats = await manager.query(
    'SELECT * FROM preparacion.proceso_categoria WHERE proceso_id = $1 AND habilitada = true ORDER BY orden ASC',
    [processId],
  );

  const declRows = await manager.query(
    'SELECT pc.id, cv.numero FROM preparacion.proceso_contenido pc ' +
      'JOIN preparacion.contenido_version cv ON cv.id = pc.contenido_version_id ' +
      'WHERE pc.proceso_id = $1 AND pc.tipo = \'DECLARACION\' AND pc.vigente_hasta IS NULL',
    [processId],
  );

  const sumCuotas = cats.reduce((acc: number, c: any) => acc + Number(c.cuota_examen), 0);
  const bankFeasible =
    cats.length > 0 &&
    uniCount > 0 &&
    cats.every((c: any) => uniCount * Number(c.aporte_por_universidad) >= Number(c.cuota_examen));

  const hasSchedule = Boolean(
    proc.recepcion_inicio &&
      proc.recepcion_fin &&
      proc.seleccion_inicio &&
      proc.seleccion_fin &&
      new Date(proc.recepcion_fin).getTime() > new Date(proc.recepcion_inicio).getTime() &&
      new Date(proc.seleccion_fin).getTime() > new Date(proc.seleccion_inicio).getTime(),
  );

  const msgGeneral = proc.nombre && proc.anio
    ? `Nombre "${proc.nombre}" y año ${proc.anio} configurados`
    : 'Falta configurar el nombre o año del proceso';

  const msgStructure = proc.modo === 'B'
    ? 'Modo B bloqueado operacionalmente hasta Fase 9'
    : proc.total_preguntas && proc.numero_alternativas
    ? `Modo A, ${proc.numero_alternativas} alternativas y total de ${proc.total_preguntas} preguntas definido`
    : 'Falta configurar total de preguntas, número de alternativas o modo';

  const msgCats = cats.length === 0
    ? 'No se ha configurado ninguna categoría habilitada'
    : sumCuotas === Number(proc.total_preguntas)
    ? `${cats.length} categoría(s) habilitada(s); la suma de cuotas (${sumCuotas}) coincide exactamente con el total de preguntas`
    : `La suma de cuotas de las categorías (${sumCuotas}) no coincide con el total de preguntas (${proc.total_preguntas ?? 0})`;

  const msgFeasible = bankFeasible
    ? 'Los aportes esperados por universidad cubren la cuota requerida en todas las categorías'
    : uniCount === 0
    ? 'No hay universidades habilitadas para calcular la factibilidad del banco'
    : 'El aporte de las universidades no cubre la cuota del examen en una o más categorías';

  const msgUnis = uniCount >= 1
    ? `${uniCount} universidad(es) participante(s) habilitada(s)`
    : 'Se requiere al menos una universidad participante habilitada';

  const msgDecl = declRows.length === 1
    ? `Declaración Jurada fijada versión v${declRows[0].numero}`
    : 'Falta fijar la Declaración Jurada oficial del proceso';

  const msgSchedule = hasSchedule
    ? 'Fechas de recepción y selección definidas y cronológicamente válidas'
    : 'Cronograma incompleto o con fechas no válidas';

  const checks: ProcessReadinessCheckDto[] = [
    {
      code: 'DATOS_GENERALES',
      label: 'Datos Generales',
      completed: Boolean(proc.nombre && proc.anio),
      required: true,
      message: msgGeneral,
      actionTarget: 'GENERAL',
      detail: msgGeneral,
    },
    {
      code: 'ESTRUCTURA_EXAMEN',
      label: 'Estructura del Examen',
      completed: Boolean(proc.total_preguntas && proc.numero_alternativas && proc.modo === 'A'),
      required: true,
      message: msgStructure,
      actionTarget: 'STRUCTURE',
      detail: msgStructure,
    },
    {
      code: 'CATEGORIAS_CUOTAS',
      label: 'Categorías y Cuotas',
      completed: cats.length > 0 && sumCuotas === Number(proc.total_preguntas),
      required: true,
      message: msgCats,
      actionTarget: 'CATEGORIES',
      detail: msgCats,
    },
    {
      code: 'FACTIBILIDAD_BANCO',
      label: 'Factibilidad del Banco',
      completed: bankFeasible,
      required: true,
      message: msgFeasible,
      actionTarget: 'CATEGORIES',
      detail: msgFeasible,
    },
    {
      code: 'UNIVERSIDADES_HABILITADAS',
      label: 'Universidades Participantes',
      completed: uniCount >= 1,
      required: true,
      message: msgUnis,
      actionTarget: 'UNIVERSITIES',
      detail: msgUnis,
    },
    {
      code: 'DECLARACION_JURADA',
      label: 'Declaración Jurada Oficial',
      completed: declRows.length === 1,
      required: true,
      message: msgDecl,
      actionTarget: 'DECLARATION',
      detail: msgDecl,
    },
    {
      code: 'CRONOGRAMA_FECHAS',
      label: 'Cronograma Oficial',
      completed: hasSchedule,
      required: true,
      message: msgSchedule,
      actionTarget: 'SCHEDULE',
      detail: msgSchedule,
    },
  ];

  const completed = checks.filter((c) => c.completed).length;
  return {
    ready: checks.every((c) => c.completed) && proc.estado === 'BORRADOR',
    completed,
    total: checks.length,
    checks,
    frozenFieldsOnActivation: [
      'modo',
      'totalPreguntas',
      'numeroAlternativas',
      'cuotasExamen',
      'aportesUniversidad',
      'declaracionJurada',
      'universidades',
    ],
  };
}

export async function evaluateSelectionReadiness(
  manager: EntityManager,
  processId: string,
  procInput?: any,
  clockNow?: Date,
): Promise<SelectionReadinessDto> {
  let proc = procInput;
  if (!proc) {
    const rows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1', [processId]);
    if (!rows[0]) throw notFound();
    proc = rows[0];
  }

  // Missing uploads
  const missingUploads = await manager.query(
    'SELECT DISTINCT pu.codigo_snapshot ' +
      'FROM preparacion.proceso_universidad pu ' +
      'CROSS JOIN preparacion.proceso_categoria pc ' +
      'LEFT JOIN preparacion.proceso_universidad_categoria puc ' +
      '  ON puc.proceso_universidad_id = pu.id AND puc.proceso_categoria_id = pc.id AND puc.habilitada = true ' +
      'WHERE pu.proceso_id = $1 AND pu.habilitada = true ' +
      '  AND pc.proceso_id = $1 AND pc.habilitada = true ' +
      '  AND (puc.lote_vigente_id IS NULL OR puc.id IS NULL)',
    [processId],
  );

  // Missing acceptances by active titular representative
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
    [processId],
  );

  // Pending corrections
  const correctionsCount = await manager.query(
    'SELECT count(*)::int AS cnt FROM preparacion.solicitud_correccion ' +
      'WHERE proceso_id = $1 AND estado IN (\'PENDIENTE\', \'APROBADA\')',
    [processId],
  );
  const pendingCorrections = correctionsCount[0]?.cnt ?? 0;

  // Categories and experts
  const cats = await manager.query(
    'SELECT pc.id, pc.codigo_snapshot, pc.cuota_examen ' +
      'FROM preparacion.proceso_categoria pc ' +
      'WHERE pc.proceso_id = $1 AND pc.habilitada = true ORDER BY pc.orden ASC',
    [processId],
  );

  const bankCounts = await manager.query(
    'SELECT pv.proceso_categoria_id, COUNT(pv.id)::int AS cnt ' +
      'FROM preparacion.proceso_universidad_categoria puc ' +
      'INNER JOIN preparacion.proceso_universidad pu ON pu.id = puc.proceso_universidad_id AND pu.habilitada = true ' +
      'INNER JOIN preparacion.lote_importacion li ON li.id = puc.lote_vigente_id AND li.estado = \'ACEPTADO\' ' +
      'INNER JOIN preparacion.pregunta_version pv ON pv.lote_id = li.id ' +
      'WHERE pu.proceso_id = $1 AND puc.habilitada = true ' +
      'GROUP BY pv.proceso_categoria_id',
    [processId],
  );
  const bankMap = new Map<string, number>();
  for (const b of bankCounts) bankMap.set(b.proceso_categoria_id, Number(b.cnt));

  const expertAssignments = await manager.query(
    'SELECT ec.proceso_categoria_id, count(pe.id)::int AS cnt ' +
      'FROM preparacion.experto_categoria ec ' +
      'JOIN preparacion.proceso_experto pe ON pe.id = ec.proceso_experto_id ' +
      'JOIN preparacion.usuario_aplicacion u ON u.id = pe.usuario_id ' +
      'WHERE ec.proceso_id = $1 AND ec.habilitado = true AND pe.habilitado = true AND u.habilitado = true ' +
      'GROUP BY ec.proceso_categoria_id',
    [processId],
  );
  const expertMap = new Map<string, number>();
  for (const ea of expertAssignments) expertMap.set(ea.proceso_categoria_id, Number(ea.cnt));

  const uncoveredBankCats: string[] = [];
  const uncoveredExpertCats: string[] = [];
  for (const c of cats) {
    const bankCnt = bankMap.get(c.id) || 0;
    if (bankCnt < Number(c.cuota_examen)) {
      uncoveredBankCats.push(`${c.codigo_snapshot} (${bankCnt}/${c.cuota_examen})`);
    }
    const expCnt = expertMap.get(c.id) || 0;
    if (expCnt < 1) {
      uncoveredExpertCats.push(c.codigo_snapshot);
    }
  }

  // Operational reception status
  const activeOverride = await manager.query(
    'SELECT accion FROM preparacion.override_etapa WHERE proceso_id = $1 AND etapa = \'RECEPCION\' AND revocado_at IS NULL ORDER BY desde DESC LIMIT 1',
    [processId],
  );
  let recepcionAbierta = false;
  const now = (clockNow || new Date()).getTime();
  if (activeOverride.length > 0) {
    recepcionAbierta = activeOverride[0].accion === 'ABRIR';
  } else if (proc.recepcion_inicio && proc.recepcion_fin) {
    const start = new Date(proc.recepcion_inicio).getTime();
    const end = new Date(proc.recepcion_fin).getTime();
    recepcionAbierta = now >= start && now < end;
  }

  const msgUploads = missingUploads.length === 0
    ? 'Todas las universidades participantes tienen lote vigente aceptado'
    : `Faltan cargas de preguntas oficiales en: ${missingUploads.map((m: any) => m.codigo_snapshot).join(', ')}`;

  const msgAcceptances = missingAcceptances.length === 0
    ? 'Declaración Jurada aceptada por los titulares vigentes de todas las universidades'
    : `Falta aceptación de Declaración Jurada por el titular vigente en: ${missingAcceptances.map((m: any) => m.codigo_snapshot).join(', ')}`;

  const msgCorrections = pendingCorrections === 0
    ? 'Sin solicitudes de corrección pendientes ni reemplazos por consumir'
    : `${pendingCorrections} solicitud(es) de corrección pendiente(s) o aprobada(s) sin consumir`;

  const msgBank = uncoveredBankCats.length === 0
    ? 'Banco de preguntas suficiente para cubrir la cuota en todas las categorías'
    : `Preguntas insuficientes en el banco: ${uncoveredBankCats.join(', ')}`;

  const msgExperts = uncoveredExpertCats.length === 0 && cats.length > 0
    ? 'Miembros asignados y habilitados con cobertura de todas las categorías'
    : `Categorías sin miembros asignados: ${uncoveredExpertCats.join(', ')}`;

  const msgReception = !recepcionAbierta
    ? 'La etapa de recepción de preguntas se encuentra cerrada operativamente'
    : 'La etapa de recepción de preguntas permanece abierta';

  const checks: ProcessReadinessCheckDto[] = [
    {
      code: 'UNIVERSIDADES_CARGA_VIGENTE',
      label: 'Cargas Oficiales de Preguntas',
      completed: missingUploads.length === 0,
      required: false,
      message: msgUploads,
      actionTarget: 'UNIVERSITIES',
      detail: msgUploads,
    },
    {
      code: 'ACEPTACION_DECLARACION_JURADA',
      label: 'Aceptación de Declaración Jurada',
      completed: missingAcceptances.length === 0,
      required: true,
      message: msgAcceptances,
      actionTarget: 'UNIVERSITIES',
      detail: msgAcceptances,
    },
    {
      code: 'SOLICITUDES_CORRECCION',
      label: 'Solicitudes de Corrección Resueltas',
      completed: pendingCorrections === 0,
      required: true,
      message: msgCorrections,
      actionTarget: 'CORRECTIONS',
      detail: msgCorrections,
    },
    {
      code: 'BANCO_SUFICIENTE',
      label: 'Cobertura de Cuota en Banco',
      completed: uncoveredBankCats.length === 0,
      required: true,
      message: msgBank,
      actionTarget: 'CATEGORIES',
      detail: msgBank,
    },
    {
      code: 'EXPERTOS_ASIGNADOS',
      label: 'Asignación de Miembros a Categorías',
      completed: uncoveredExpertCats.length === 0 && cats.length > 0,
      required: true,
      message: msgExperts,
      actionTarget: 'EXPERTS',
      detail: msgExperts,
    },
    {
      code: 'ESTADO_RECEPCION',
      label: 'Cierre Operativo de Recepción',
      completed: !recepcionAbierta,
      required: true,
      message: msgReception,
      actionTarget: 'SCHEDULE',
      detail: msgReception,
    },
  ];

  const completed = checks.filter((c) => c.completed).length;
  return {
    ready:
      checks.every((c) => !c.required || c.completed) &&
      proc.estado === 'RECEPCION_PREGUNTAS' &&
      proc.modo === 'A',
    completed,
    total: checks.length,
    checks,
  };
}
