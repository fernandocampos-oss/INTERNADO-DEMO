import { Request, Response } from 'express';
import Universidad from '../entities/Universidad';
import { AppDataSource } from '../db';

export const getAll = async (req: Request, res: Response) => {
  try {
    const datos = await AppDataSource.createQueryBuilder()
      .select('id_universidad', 'idUniv')
      .addSelect('nombre_universidad', 'nombreUniv')
      .addSelect('habilitado')
      .addSelect('fecha_creacion', 'fechaCreacion')
      .addSelect('fecha_actualizacion', 'fechaActualizacion')
      .from(Universidad, 'universidad')
      .orderBy('nombre_universidad', 'ASC')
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
