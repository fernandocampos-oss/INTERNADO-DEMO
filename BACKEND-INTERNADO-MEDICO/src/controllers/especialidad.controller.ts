import { Request, Response } from 'express';
import { AppDataSource } from '../db';
import Especialidad from '../entities/Especialidad';

export const getAll = async (req: Request, res: Response) => {
  try {
    const datos = await AppDataSource.createQueryBuilder()
      .select('id_especialidad', 'idEspecialidad')
      .addSelect('descripcion')
      .addSelect('fecha_creacion', 'fechaCreacion')
      .addSelect('fecha_actualizacion', 'fechaActualizacion')
      .addSelect('cantidad_pregunta_limite', 'cantidadPreguntaLimite')
      .from(Especialidad, 'especialidad')
      .orderBy('especialidad.id_especialidad', 'ASC')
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
