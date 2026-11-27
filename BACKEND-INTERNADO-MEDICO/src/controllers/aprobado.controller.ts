import { Request, Response } from 'express';

import { ContenidoExcel, DataExcel } from '../types/datos/Aprobado.type';
import * as buffer from 'buffer';
import { AppDataSource } from '../db';
import Aprobado from '../entities/Aprobado';
import Vacante from '../entities/Vacante';

const xlsx = require('xlsx');

export const agregarExcel = async (req: Request, res: Response) => {
  try {
    const archivo = req.file;
    const idSede = req.body.idSede;
    console.log('Agregar excel sede:', idSede);

    if (!archivo || !idSede) {
      return res.status(400).json({
        codResultado: 2,
        mensaje: 'No se encuentra archivo o el idSede',
      });
    }

    const buffer: buffer.Buffer = archivo.buffer;
    const workbook = xlsx.read(buffer, { type: 'buffer' });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const excelDatos: DataExcel[] = xlsx.utils.sheet_to_json(worksheet);

    if (
      !excelDatos ||
      excelDatos.length === 0 ||
      !excelDatos[0].hasOwnProperty('ORDEN') ||
      !excelDatos[0].hasOwnProperty('NOMBRE') ||
      !excelDatos[0].hasOwnProperty('UNIVERSIDAD') ||
      !excelDatos[0].hasOwnProperty('PUNTAJE')
    ) {
      return res.status(400).json({
        codResultado: 2,
        mensaje: 'Campos de la primera fila incorrectos o archivo vacío. Debe incluir ORDEN, DNI, NOMBRE, UNIVERSIDAD, PUNTAJE',
      });
    }

    // Obtener los alumnos existentes de la sede para NO eliminar nada y detectar duplicados
    const aprobadosExistentes = await AppDataSource.createQueryBuilder()
      .select('aprobado.id_aprobado', 'idAprobado')
      .addSelect('aprobado.dni', 'dni')
      .addSelect('aprobado.orden', 'orden')
      .addSelect('aprobado.nombre', 'nombre')
      .from(Aprobado, 'aprobado')
      .where('aprobado.sede_id = :sede_id', { sede_id: idSede })
      .getRawMany();

    const mapaPorDni = new Map<string, any>();
    for (const ap of aprobadosExistentes) {
      if (ap.dni) {
        mapaPorDni.set(String(ap.dni).trim(), ap);
      }
    }

    const nuevosAprobados: any[] = [];
    const duplicados: any[] = [];

    for (const dato of excelDatos) {
      let dniLimpio = dato.DNI ? String(dato.DNI).trim() : '';
      if (dniLimpio.length === 9 && dniLimpio.startsWith('00')) {
        dniLimpio = dniLimpio.substring(1);
      }

      const existing = dniLimpio ? mapaPorDni.get(dniLimpio) : undefined;

      if (existing) {
        duplicados.push({
          dni: dniLimpio,
          orden: dato.ORDEN,
          nombre: String(dato.NOMBRE || '').trim(),
        });
      } else {
        nuevosAprobados.push({
          dni: dniLimpio,
          orden: Number(dato.ORDEN),
          nombre: String(dato.NOMBRE || '').trim(),
          universidad: String(dato.UNIVERSIDAD || '').trim(),
          estado: true,
          renuncio: false,
          ausente: false,
          puntaje: Number(dato.PUNTAJE),
          sede_id: idSede,
          nuevo_temporal: 'nuevo',
        });
        if (dniLimpio) {
          mapaPorDni.set(dniLimpio, true);
        }
      }
    }

    // Inserción en bloques (chunks) de 100 para alta velocidad y evitar timeouts
    if (nuevosAprobados.length > 0) {
      const CHUNK_SIZE = 100;
      for (let i = 0; i < nuevosAprobados.length; i += CHUNK_SIZE) {
        const chunk = nuevosAprobados.slice(i, i + CHUNK_SIZE);
        await AppDataSource.createQueryBuilder()
          .insert()
          .into(Aprobado)
          .values(chunk)
          .execute();
      }
    }

    return res.status(200).json({
      codResultado: 0,
      mensaje: 'Proceso completado exitosamente',
      totalInsertados: nuevosAprobados.length,
      totalDuplicados: duplicados.length,
      duplicados: duplicados,
    });
  } catch (error) {
    console.error('Error en agregarExcel:', error);
    return res.status(500).json({
      codResultado: 3,
      mensaje: error instanceof Error ? error.message : 'Error interno al agregar alumnos',
    });
  }
};

export const importarExcel = async (req: Request, res: Response) => {
  try {
    const archivo = req.file;
    const idSede = req.body.idSede;
    console.log(idSede);
    if (!archivo || !idSede) {
      return res.status(404).json({
        codResultado: 2,
        mensaje: 'No se encuentra archivo o el idSede',
      });
    }
    const buffer: buffer.Buffer = archivo.buffer;
    const workbook = xlsx.read(buffer, { type: 'buffer' });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const excelDatos: DataExcel[] = xlsx.utils.sheet_to_json(worksheet);

    if (
      !excelDatos ||
      excelDatos.length === 0 ||
      !excelDatos[0].hasOwnProperty('ORDEN') ||
      !excelDatos[0].hasOwnProperty('NOMBRE') ||
      !excelDatos[0].hasOwnProperty('UNIVERSIDAD') ||
      !excelDatos[0].hasOwnProperty('PUNTAJE')
    ) {
      return res.status(404).json({
        codResultado: 2,
        mensaje: 'Campos de la primera fila incorrectos',
      });
    }

    if (excelDatos.length > 0) {
      // Eliminar únicamente los aprobados que NO tengan adjudicaciones en la tabla asignado
      const asignadosIds = await AppDataSource.createQueryBuilder()
        .select('asig.aprobado_id', 'aprobado_id')
        .from('asignado', 'asig')
        .getRawMany();
      const idsAsignados = asignadosIds.map((a: any) => a.aprobado_id).filter(Boolean);

      const deleteQuery = AppDataSource.createQueryBuilder()
        .delete()
        .from(Aprobado)
        .where('sede_id = :sede_id', { sede_id: idSede });

      if (idsAsignados.length > 0) {
        deleteQuery.andWhere('id_aprobado NOT IN (:...idsAsignados)', { idsAsignados });
      }
      await deleteQuery.execute();

      const nuevosAprobados: any[] = [];
      for (const dato of excelDatos) {
        let dniLimpio = dato.DNI ? String(dato.DNI).trim() : '';
        if (dniLimpio.length === 9 && dniLimpio.startsWith('00')) {
          dniLimpio = dniLimpio.substring(1);
        }
        nuevosAprobados.push({
          dni: dniLimpio,
          orden: Number(dato.ORDEN),
          nombre: String(dato.NOMBRE || '').trim(),
          universidad: String(dato.UNIVERSIDAD || '').trim(),
          estado: true,
          renuncio: false,
          ausente: false,
          puntaje: Number(dato.PUNTAJE),
          sede_id: idSede,
          nuevo_temporal: 'nuevo',
        });
      }

      const CHUNK_SIZE = 100;
      for (let i = 0; i < nuevosAprobados.length; i += CHUNK_SIZE) {
        const chunk = nuevosAprobados.slice(i, i + CHUNK_SIZE);
        await AppDataSource.createQueryBuilder().insert().into(Aprobado).values(chunk).execute();
      }
    }
    return res.status(201).json({
      codResultado: 0,
      mensaje: 'Ok',
    });
  } catch (error) {
    console.error('Error en importarExcel:', error);
    return res.status(500).json({
      codResultado: 3,
      mensaje: error instanceof Error ? error.message : 'Error interno al importar Excel',
    });
  }
};

export const guardarAprobados = async (req: Request, res: Response) => {

  console.log('limit:   ',req.body.limit);
  const { idSede, excelDatos } = req.body;
  if (excelDatos.length > 0) {
    await AppDataSource.createQueryBuilder().delete().from(Aprobado).where('sede_id = :sede_id', { sede_id: idSede }).execute();
    
    // Marcar todos los nuevos registros como 'nuevo'
    const datosConNuevoTemporal = excelDatos.map((dato: any) => ({
      ...dato,
      nuevo_temporal: 'nuevo'
    }));
    
    await AppDataSource.createQueryBuilder().insert().into(Aprobado).values(datosConNuevoTemporal).execute();
  }
  return res.status(200).json({
    codResultado: 1,
    mensaje: 'ok',
  });
};
export const getAll = async (req: Request, res: Response) => {
  let codResultado: number = 0;
  let mensaje: string = '';
  let datos: Vacante[] = [];
  try {
    const queryBuilder = AppDataSource.createQueryBuilder()
      .select('id_aprobado', 'idAprobado')
      .addSelect('aprobado.orden', 'orden')
      .addSelect('aprobado.dni', 'dni')
      .addSelect('aprobado.nombre', 'nombre')
      .addSelect('aprobado.universidad', 'universidad')
      .addSelect('aprobado.puntaje', 'puntaje')
      .addSelect('aprobado.sede_id', 'sedeId')
      .addSelect('sedeAlumno.nombre', 'sedeNombre')
      .addSelect('asignado.ipress_id', 'idIpress')
      .addSelect('aprobado.estado', 'estado')
      .addSelect('aprobado.renuncio', 'renuncio')
      .addSelect('aprobado.ausente', 'ausente')
      .addSelect('ipress.nombre', 'ipress')
      .addSelect('nivel.descripcion', 'nivelDescripcion')
      .addSelect('red.nombre', 'red')
      .addSelect('asignado.fecha_actualizacion', 'fechaAsignacionActualizacion')
      .from(Aprobado, 'aprobado')
      .leftJoin('sede', 'sedeAlumno', 'sedeAlumno.id_sede = aprobado.sede_id')
      .leftJoin('asignado', 'asignado', 'aprobado.id_aprobado = asignado.aprobado_id')
      .leftJoin('ipress', 'ipress', 'ipress.id_ipress = asignado.ipress_id')
      .leftJoin('nivel', 'nivel', 'nivel.id_nivel = ipress.nivel_id')
      .leftJoin('red', 'red', 'red.id_red = ipress.red_id');
    
    // Si idSede es 0 (TODAS), traer solo los nuevos de todas las sedes (1,2,3)
    // Si no, filtrar por la sede específica (todos los registros de esa sede)
    if (req.query.idSede === '0') {
      queryBuilder.where('aprobado.sede_id IN (:...ids)', { ids: [1, 2, 3] })
                  .andWhere('aprobado.nuevo_temporal = :nuevoTemporal', { nuevoTemporal: 'nuevo' });
    } else {
      queryBuilder.where('aprobado.sede_id = :sede_id', { sede_id: req.query.idSede });
    }
    
    datos = await queryBuilder
      .orderBy('aprobado.orden')
      .getRawMany();
    if (datos.length === 0) {
      codResultado = 1;
      mensaje = 'No se encuentran datos';
    } else {
      codResultado = 0;
      mensaje = 'Ok';
    }
  } catch (e) {
    if (e instanceof Error) {
      datos = [];
      codResultado = 3;
      mensaje = 'Error en ejecución de consulta';
    }
  }
  return res.status(200).json({
    codResultado: codResultado,
    mensaje: mensaje,
    datos,
  });
};

export const marcarComoAntiguo = async (req: Request, res: Response) => {
  try {
    // Marcar todos los registros 'nuevo' como 'antiguo'
    await AppDataSource
      .createQueryBuilder()
      .update(Aprobado)
      .set({ nuevo_temporal: 'antiguo' })
      .where('nuevo_temporal = :estado', { estado: 'nuevo' })
      .execute();
      
    return res.status(200).json({
      codResultado: 0,
      mensaje: 'Registros marcados como antiguos correctamente',
    });
  } catch (error) {
    return res.status(500).json({
      codResultado: 3,
      mensaje: 'Error al marcar registros como antiguos',
    });
  }
};

export const getAllTotal = async (req: Request, res: Response) => {
  let codResultado: number = 0;
  let mensaje: string = '';
  let datos: Vacante[] = [];
  try {
    datos = await AppDataSource.createQueryBuilder()
      .select('id_aprobado', 'idAprobado')
      .addSelect('aprobado.orden', 'orden')
      .addSelect('aprobado.dni', 'dni')
      .addSelect('aprobado.nombre', 'nombre')
      .addSelect('aprobado.universidad', 'universidad')
      .addSelect('aprobado.puntaje', 'puntaje')
      .addSelect('aprobado.sede_id', 'sedeId')
      .addSelect('sedeAlumno.nombre', 'sedeNombre')
      .addSelect('asignado.ipress_id', 'idIpress')
      .addSelect('aprobado.estado', 'estado')
      .addSelect('aprobado.renuncio', 'renuncio')
      .addSelect('aprobado.ausente', 'ausente')
      .addSelect('aprobado.nuevo_temporal', 'nuevoTemporal')
      .addSelect('ipress.nombre', 'ipress')
      .addSelect('nivel.descripcion', 'nivelDescripcion')
      .addSelect('red.nombre', 'red')
      .addSelect('asignado.fecha_actualizacion', 'fechaAsignacionActualizacion')
      .from(Aprobado, 'aprobado')
      .leftJoin('sede', 'sedeAlumno', 'sedeAlumno.id_sede = aprobado.sede_id')
      .leftJoin('asignado', 'asignado', 'aprobado.id_aprobado = asignado.aprobado_id')
      .leftJoin('ipress', 'ipress', 'ipress.id_ipress = asignado.ipress_id')
      .leftJoin('nivel', 'nivel', 'nivel.id_nivel = ipress.nivel_id')
      .leftJoin('red', 'red', 'red.id_red = ipress.red_id')
      .orderBy('aprobado.orden')
      .getRawMany();
      
    if (datos.length === 0) {
      codResultado = 1;
        mensaje = 'No se encuentran datos';
    } else {
      codResultado = 0;
      mensaje = 'Ok';
    }
  } catch (e) {
    if (e instanceof Error) {
      datos = [];
      codResultado = 3;
      mensaje = 'Error en ejecución de consulta';
    }
  }
  return res.status(200).json({
    codResultado: codResultado,
    mensaje: mensaje,
    datos,
  });
};

export const getReporteAgrupado = async (req: Request, res: Response) => {
  let codResultado: number = 0;
  let mensaje: string = '';
  let datos: any[] = [];
  try {
    datos = await AppDataSource.createQueryBuilder()
      .select('aprobado.universidad', 'universidad')
      .addSelect('ipress.nombre', 'ipress')
      .addSelect('red.nombre', 'red')
      .addSelect('COUNT(*)', 'cantidad')
      .from(Aprobado, 'aprobado')
      .innerJoin('asignado', 'asignado', 'aprobado.id_aprobado = asignado.aprobado_id')
      .innerJoin('ipress', 'ipress', 'ipress.id_ipress = asignado.ipress_id')
      .innerJoin('red', 'red', 'red.id_red = ipress.red_id')
      .where('aprobado.estado = :estado', { estado: true })
      .andWhere('aprobado.nuevo_temporal = :nuevoTemporal', { nuevoTemporal: 'antiguo' })
      .groupBy('aprobado.universidad')
      .addGroupBy('ipress.nombre')
      .addGroupBy('red.nombre')
      .orderBy('aprobado.universidad', 'ASC')
      .addOrderBy('red.nombre', 'ASC')
      .addOrderBy('ipress.nombre', 'ASC')
      .getRawMany();
      
    if (datos.length === 0) {
      codResultado = 1;
      mensaje = 'No se encuentran datos';
    } else {
      codResultado = 0;
      mensaje = 'Ok';
    }
  } catch (e) {
    if (e instanceof Error) {
      datos = [];
      codResultado = 3;
      mensaje = 'Error en ejecución de consulta';
    }
  }
  return res.status(200).json({
    codResultado: codResultado,
    mensaje: mensaje,
    datos,
  });
};
