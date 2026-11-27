import { Request, Response } from 'express';
import Datos from '../entities/Datos';
import { ContenidoExcel, DataExcel, DataRegPregunta } from '../types/datos/Pregunta.type';
import { AppDataSource } from '../db';
import UsuarioInterno from '../entities/UsuarioInterno';

const xlsx = require('xlsx');

export const getAll = async (req: Request, res: Response) => {
  try {
    const datos = await AppDataSource.createQueryBuilder()
      .select('id_dato', 'idDato')
      .addSelect('cod_universidad', 'codUniversidad')
      .addSelect('cod_especialidad', 'codEspecialidad')
      .addSelect('cod_cuestionario', 'codCuestionario')
      .addSelect('numero_pregunta', 'nroPregunta')
      .addSelect('pregunta')
      .addSelect('alternativa')
      .addSelect('activa')
      .addSelect('fecha_creacion', 'fechaCreacion')
      .addSelect('fecha_actualizacion', 'fechaActualizacion')
      .from(Datos, 'datos')
      .orderBy('datos.id_dato', 'ASC')
      .getRawMany();
    if (datos.length === 0) {
      return res.status(200).json({
        codResultado: 1,
        mensaje: 'No se encuentran datos',
      });
    }
    return res.status(200).json({
      codResultado: 0,
      mensaje: 'Ok',
      datos,
    });
  } catch (e) {
    if (e instanceof Error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta',
      });
    }
  }
};

export const getByEspecialidadByUniversidad = async (req: Request, res: Response) => {
  const { idUni, idEsp } = req.query;
  if (!idUni || !idEsp) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  }
  let datos: any[];
  try {
    if (idUni === '0') {
      datos = await AppDataSource.createQueryBuilder()
        .select('id_dato', 'idDato')
        .addSelect('activa')
        .from(Datos, 'datos')
        .where('datos.cod_especialidad = :idEsp', { idEsp })
        .orderBy('datos.id_dato', 'ASC')
        .getRawMany();
    } else {
      datos = await AppDataSource.createQueryBuilder()
        .select('id_dato', 'idDato')
        .addSelect('cod_universidad', 'codUniversidad')
        .addSelect('cod_especialidad', 'codEspecialidad')
        .addSelect('cod_cuestionario', 'codCuestionario')
        .addSelect('numero_pregunta', 'nroPregunta')
        .addSelect('pregunta')
        .addSelect('alternativa')
        .addSelect('activa')
        .addSelect('fecha_creacion', 'fechaCreacion')
        .addSelect('fecha_actualizacion', 'fechaActualizacion')
        .from(Datos, 'datos')
        .where('datos.cod_universidad = :idUni', { idUni })
        .andWhere('datos.cod_especialidad = :idEsp', { idEsp })
        .orderBy('datos.id_dato', 'ASC')
        .getRawMany();
    }
    if (datos.length === 0) {
      return res.status(200).json({
        codResultado: 1,
        mensaje: 'No se encuentran datos',
      });
    }
    return res.status(200).json({
      codResultado: 0,
      mensaje: 'Ok',
      datos,
    });
  } catch (e) {
    if (e instanceof Error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta',
      });
    }
  }
};

export const verContenidoExcel = async (req: Request, res: Response) => {
  const archivo = req.file;
  if (!archivo) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'No se encuentra archivo',
    });
  }
  const buffer = archivo.buffer;
  const workbook = xlsx.read(buffer, { type: 'buffer' });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  const excelDatos: DataExcel[] = xlsx.utils.sheet_to_json(worksheet);
  if (!excelDatos[0].hasOwnProperty('NRO') || !excelDatos[0].hasOwnProperty('PREGUNTA') || !excelDatos[0].hasOwnProperty('ALTERNATIVA')) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Campos de la primera fila incorrectos',
    });
  }
  const mapExcelDatos: ContenidoExcel[] = excelDatos.map((dataExcel) => {
    return {
      alternativa: dataExcel.ALTERNATIVA,
      numero_pregunta: dataExcel.NRO,
      pregunta: dataExcel.PREGUNTA,
    };
  });
  res.status(201).json({
    codResultado: 0,
    mensaje: 'Ok',
    datos: mapExcelDatos,
  });
};

export const importarExcel = async (req: Request, res: Response) => {
  const { codUniversidad, codEspecialidad, activa, codCuestionario } = req.body;
  const archivo = req.file;
  if (!codUniversidad || !codEspecialidad || !codCuestionario || !activa) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  }
  if (!archivo) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'No se encuentra archivo',
    });
  }
  const buffer = archivo.buffer;
  const workbook = xlsx.read(buffer, { type: 'buffer' });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  const excelDatos: DataExcel[] = xlsx.utils.sheet_to_json(worksheet);
  try {
    const dataRegistros = await AppDataSource.createQueryBuilder()
      .select()
      .from(Datos, 'datos')
      .where('datos.cod_universidad = :codUniversidad', { codUniversidad })
      .andWhere('datos.cod_especialidad = :codEspecialidad', { codEspecialidad })
      .limit(1)
      .getRawMany();
    if (dataRegistros.length > 0) {
      await AppDataSource.createQueryBuilder()
        .delete()
        .from(Datos, 'datos')
        .where('datos.cod_universidad = :codUniversidad', { codUniversidad })
        .andWhere('datos.cod_especialidad = :codEspecialidad', { codEspecialidad })
        .execute();
    }
  } catch (error) {
    if (error instanceof Error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta. Data registros',
      });
    }
  }
  const mapExcelDatos: DataRegPregunta[] = excelDatos.map((dataExcel) => {
    return {
      activa: activa === 'true' ? true : false,
      alternativa: dataExcel.ALTERNATIVA,
      cod_cuestionario: codCuestionario,
      cod_especialidad: codEspecialidad,
      cod_universidad: codUniversidad,
      numero_pregunta: dataExcel.NRO,
      pregunta: dataExcel.PREGUNTA,
    };
  });
  try {
    await AppDataSource.createQueryBuilder().insert().into(Datos).values(mapExcelDatos).execute();
    return res.status(201).json({
      codResultado: 0,
      mensaje: 'Registro correcto',
    });
  } catch (error) {
    if (error instanceof Error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta',
      });
    }
  }
};

export const actualizarPreguntas = async (req: Request, res: Response) => {
  const { idPreguntas } = req.body;
  if (!idPreguntas || idPreguntas.length === 0) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  }
  let mensajeInfo: string[] = [];
  let datosPreguntas: DataRegPregunta[] = [];
  let contador = 0;
  for await (const idPregunta of idPreguntas as string[]) {
    try {
      const datoPregunta: DataRegPregunta | undefined = await AppDataSource.createQueryBuilder()
        .select()
        .from(Datos, 'datos')
        .where('datos.id_dato = :idPregunta', { idPregunta })
        .getRawOne();
      if (!datoPregunta) {
        return;
      }
      datosPreguntas.push(datoPregunta);
      if (!datoPregunta.activa) {
        contador++;
        mensajeInfo.push('La pregunta ' + datoPregunta.pregunta + ' ya fue registrada. Debe seleccionar otra');
      }
    } catch (error) {
      if (error instanceof Error) {
        return res.status(409).json({
          codResultado: 3,
          mensaje: 'Error en ejecución de consulta. Búsqueda',
        });
      }
    }
  }
  if (contador > 0) {
    return res.status(200).json({
      codResultado: 1,
      mensaje: mensajeInfo,
    });
  }

  for await (const datoPregunta of datosPreguntas) {
    try {
      await AppDataSource.createQueryBuilder()
        .update(Datos)
        .set({ activa: false })
        .where('cod_universidad = :codUni', { codUni: datoPregunta.cod_universidad })
        .andWhere('cod_especialidad = :codEsp', { codEsp: datoPregunta.cod_especialidad })
        .andWhere('numero_pregunta = :nroPreg', { nroPreg: datoPregunta.numero_pregunta })
        .execute();
    } catch (error) {
      if (error instanceof Error) {
        return res.status(409).json({
          codResultado: 3,
          mensaje: 'Error en ejecución de consulta',
        });
      }
    }
  }

  return res.status(200).json({
    codResultado: 0,
    mensaje: 'Actualización correcta',
  });
};

export const udpateTrueAllActiva = async (req: Request, res: Response) => {
  try {
    await AppDataSource.createQueryBuilder().update(Datos).set({ activa: true }).execute();
    await AppDataSource.createQueryBuilder().update(UsuarioInterno).set({ etapa_registro_pregunta: null }).execute();
  } catch (error) {
    if (error instanceof Error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta',
      });
    }
  }
  return res.status(200).json({
    codResultado: 0,
    mensaje: 'Actualización correcta',
  });
};

export const eliminarPreguntas = async (req: Request, res: Response) => {
  try {
    await AppDataSource.createQueryBuilder().delete().from(Datos).execute();
  } catch (error) {
    if (error instanceof Error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta',
      });
    }
  }
  return res.status(200).json({
    codResultado: 0,
    mensaje: 'Eliminación correcta',
  });
};
