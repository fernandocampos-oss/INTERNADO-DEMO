import type { EntityManager } from 'typeorm';
import { ApiError } from '../../http/api-error';
import type { SessionIdentity } from '../../auth/auth.service';
import type {
  UniversityComplianceDto,
  ResponsibleDesignationDto,
  DeclarationAcceptanceDto,
} from '../process.types';
import {
  computeProcessConfigDigest,
  generateProcessTemplateXlsx,
  generateCategoryTemplateXlsx,
} from '../../questions';

const notFound = () => new ApiError(404, 'NOT_FOUND', 'Process not found');

export async function buildUniversityComplianceDto(
  manager: EntityManager,
  procesoId: string,
  universidadId: string,
  actor: SessionIdentity,
): Promise<{ data: UniversityComplianceDto; resourceId: string }> {
  if (actor.user.rol_codigo === 'UNIVERSIDAD') {
    const callerUni = await manager.query(
      'SELECT universidad_id FROM preparacion.usuario_universidad WHERE usuario_id = $1',
      [actor.user.id],
    );
    if (!callerUni[0] || callerUni[0].universidad_id !== universidadId) {
      throw notFound();
    }
  } else if (actor.user.rol_codigo !== 'SUPERADMIN' && actor.user.rol_codigo !== 'ADMIN') {
    throw new ApiError(403, 'FORBIDDEN', 'Insufficient permissions');
  }

  const puRows = await manager.query(
    'SELECT pu.id AS proceso_universidad_id, pu.proceso_id, pu.universidad_id, pu.codigo_snapshot, pu.nombre_snapshot, pu.habilitada, pe.estado ' +
      'FROM preparacion.proceso_universidad pu ' +
      'JOIN preparacion.proceso_examen pe ON pe.id = pu.proceso_id ' +
      'WHERE pu.proceso_id = $1 AND pu.universidad_id = $2',
    [procesoId, universidadId],
  );
  if (!puRows[0]) throw notFound();
  const pu = puRows[0];

  const boundDeclRows = await manager.query(
    'SELECT pc.contenido_version_id, cv.numero, cv.publicada_at, cv.texto_digest ' +
      'FROM preparacion.proceso_contenido pc ' +
      'JOIN preparacion.contenido_version cv ON cv.id = pc.contenido_version_id ' +
      'WHERE pc.proceso_id = $1 AND pc.tipo = $2 AND pc.vigente_hasta IS NULL',
    [procesoId, 'DECLARACION'],
  );
  let declaracionFijada: UniversityComplianceDto['declaracionFijada'] = null;
  let boundVersionId: string | null = null;
  if (boundDeclRows[0]) {
    const b = boundDeclRows[0];
    boundVersionId = b.contenido_version_id;
    declaracionFijada = {
      versionId: b.contenido_version_id,
      numero: Number(b.numero),
      publicadaAt: new Date(b.publicada_at).toISOString(),
      textoDigest: (b.texto_digest as Buffer).toString('hex'),
    };
  }

  const desigRows = await manager.query(
    'SELECT * FROM preparacion.designacion_responsable WHERE proceso_universidad_id = $1 ORDER BY designado_at DESC',
    [pu.proceso_universidad_id],
  );

  let acceptRows: any[] = [];
  if (desigRows.length > 0) {
    const placeholders = desigRows.map((_: any, i: number) => `$${i + 2}`).join(',');
    acceptRows = await manager.query(
      `SELECT ad.* FROM preparacion.aceptacion_declaracion ad WHERE ad.proceso_id = $1 AND ad.designacion_id IN (${placeholders})`,
      [procesoId, ...desigRows.map((d: any) => d.id)],
    );
  }

  let responsableVigente: ResponsibleDesignationDto | null = null;
  let aceptacionVigente: DeclarationAcceptanceDto | null = null;
  let declaracionAceptada = false;

  const historialDesignaciones: UniversityComplianceDto['historialDesignaciones'] = [];

  for (const d of desigRows) {
    const dDto: ResponsibleDesignationDto = {
      id: d.id,
      procesoUniversidadId: d.proceso_universidad_id,
      usuarioId: d.usuario_id,
      designadoPor: d.designado_por,
      dniSnapshot: d.dni_snapshot,
      nombresSnapshot: d.nombres_snapshot,
      cargoSnapshot: d.cargo_snapshot ?? null,
      telefonoSnapshot: d.telefono_snapshot ?? null,
      correoSnapshot: d.correo_snapshot ?? null,
      designadoAt: new Date(d.designado_at).toISOString(),
      finalizadoAt: d.finalizado_at ? new Date(d.finalizado_at).toISOString() : null,
      esTitularActual: d.finalizado_at === null && actor.user.rol_codigo === 'UNIVERSIDAD' && d.usuario_id === actor.user.id,
    };

    const dAcceptances: DeclarationAcceptanceDto[] = acceptRows
      .filter((a: any) => a.designacion_id === d.id)
      .map((a: any) => ({
        id: a.id,
        designacionId: a.designacion_id,
        procesoId: a.proceso_id,
        usuarioId: a.usuario_id,
        contenidoVersionId: a.contenido_version_id,
        textoDigest: (a.texto_digest as Buffer).toString('hex'),
        aceptadaAt: new Date(a.aceptada_at).toISOString(),
        requestId: a.request_id,
      }));

    if (d.finalizado_at === null) {
      responsableVigente = dDto;
      if (boundVersionId) {
        const matchingAcc = dAcceptances.find((a) => a.contenidoVersionId === boundVersionId);
        if (matchingAcc) {
          declaracionAceptada = true;
          aceptacionVigente = matchingAcc;
        }
      }
    }

    historialDesignaciones.push({
      designacion: dDto,
      aceptaciones: dAcceptances,
    });
  }

  const data: UniversityComplianceDto = {
    procesoId,
    universidadId,
    universidadCodigo: pu.codigo_snapshot,
    universidadNombre: pu.nombre_snapshot,
    declaracionFijada,
    responsableVigente,
    declaracionAceptada,
    aceptacionVigente,
    historialDesignaciones,
  };

  return { data, resourceId: pu.proceso_universidad_id };
}

export async function buildProcessTemplate(
  manager: EntityManager,
  procesoId: string,
  actor: SessionIdentity,
  categoriaId?: string,
): Promise<{ data: { buffer: Buffer; configDigest: string; filename: string }; resourceId: string }> {
  const pRows = await manager.query('SELECT * FROM preparacion.proceso_examen WHERE id = $1', [procesoId]);
  if (!pRows[0]) throw notFound();
  const proceso = pRows[0];


  if (actor.user.rol_codigo === 'UNIVERSIDAD' && proceso.estado === 'BORRADOR') {
    throw new ApiError(
      409,
      'STAGE_NOT_ACTIVE',
      'La descarga de plantilla para universidades solo está disponible durante la etapa de recepción',
    );
  }

  if (
    !proceso.total_preguntas ||
    proceso.total_preguntas <= 0 ||
    !proceso.numero_alternativas ||
    proceso.numero_alternativas < 2 ||
    proceso.numero_alternativas > 10 ||
    !['A', 'B'].includes(proceso.modo)
  ) {
    throw new ApiError(409, 'PROCESS_CONFIG_INCOMPLETE', 'La configuración estructural del proceso está incompleta');
  }

  const catRows = await manager.query(
    'SELECT pc.id, pc.categoria_id, pc.codigo_snapshot, pc.nombre_snapshot, pc.orden, pc.aporte_por_universidad, pc.cuota_examen ' +
      'FROM preparacion.proceso_categoria pc ' +
      'WHERE pc.proceso_id = $1 AND pc.habilitada = true ' +
      'ORDER BY pc.orden ASC, pc.codigo_snapshot ASC',
    [procesoId],
  );

  if (catRows.length === 0) {
    throw new ApiError(409, 'PROCESS_CONFIG_INCOMPLETE', 'El proceso no cuenta con categorías habilitadas');
  }

  for (const c of catRows) {
    if (!c.aporte_por_universidad || c.aporte_por_universidad <= 0) {
      throw new ApiError(
        409,
        'PROCESS_CONFIG_INCOMPLETE',
        'Todas las categorías habilitadas deben tener aporte por universidad configurado',
      );
    }
  }

  const sumCuotas = catRows.reduce((acc: number, c: any) => acc + (c.cuota_examen || 0), 0);
  if (sumCuotas !== proceso.total_preguntas) {
    throw new ApiError(
      409,
      'PROCESS_CONFIG_INCOMPLETE',
      'La suma de cuotas de examen de las categorías no coincide con el total de preguntas',
    );
  }

  const categorias = catRows.map((c: any) => ({
    id: c.categoria_id,
    codigo: c.codigo_snapshot,
    nombre: c.nombre_snapshot,
    orden: c.orden,
    aportePorUniversidad: c.aporte_por_universidad,
    cuotaExamen: c.cuota_examen,
  }));

  const templateConfig = {
    id: proceso.id,
    modo: proceso.modo as 'A' | 'B',
    numeroAlternativas: proceso.numero_alternativas,
  };

  const configDigest = computeProcessConfigDigest(templateConfig, categorias);

  if (categoriaId) {
    const selectedCat = catRows.find(
      (c: any) => c.id === categoriaId || c.categoria_id === categoriaId || c.codigo_snapshot.toUpperCase() === categoriaId.toUpperCase(),
    );
    if (!selectedCat) {
      throw new ApiError(404, 'CATEGORY_NOT_FOUND', `Categoría ${categoriaId} no encontrada en este proceso`);
    }
    const buffer = generateCategoryTemplateXlsx({
      proceso: templateConfig,
      categoria: {
        id: selectedCat.categoria_id,
        codigo: selectedCat.codigo_snapshot,
        nombre: selectedCat.nombre_snapshot,
        orden: selectedCat.orden,
        aportePorUniversidad: selectedCat.aporte_por_universidad,
        cuotaExamen: selectedCat.cuota_examen,
      },
    });
    const safeCode = selectedCat.codigo_snapshot.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    return {
      data: {
        buffer,
        configDigest,
        filename: `plantilla_${safeCode}_${proceso.id}.xlsx`,
      },
      resourceId: proceso.id,
    };
  }

  const buffer = generateProcessTemplateXlsx({
    proceso: templateConfig,
    categorias,
  });

  return {
    data: {
      buffer,
      configDigest,
      filename: `plantilla_preguntas_${proceso.id}.xlsx`,
    },
    resourceId: proceso.id,
  };
}
