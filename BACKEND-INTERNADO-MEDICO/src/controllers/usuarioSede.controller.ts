import { Request, Response } from 'express';
import { AppDataSource } from '../db';
import UsuarioSede from '../entities/UsuarioSede';

const xlsx = require('xlsx');

export const getByUser = async (req: Request, res: Response) => {
  let codResultado: number = 0;
  let mensaje: string = '';
  let usuarioSede: UsuarioSede[] = [];
  try {
    usuarioSede = await AppDataSource.createQueryBuilder()
      .select('usuarioSede.id_usuario_sede', 'idUsuarioSede')
      .addSelect('usuarioSede.usuario_id', 'idUsuario')
      .addSelect('usuarioSede.sede_id', 'idDede')
      .from(UsuarioSede, 'usuarioSede')
      .leftJoin('usuario_interno', 'usuarioInterno', 'usuarioInterno.id_usuario = usuarioSede.usuario_id')
      .where('usuarioInterno.username = :username', { username: req.query.username })
      .getRawMany();
  } catch (e) {
    if (e instanceof Error) {
      codResultado = 3;
      mensaje = 'Error en ejecución de consulta';
    }
  }
  return res.status(200).json({
    codResultado: codResultado,
    mensaje: mensaje,
    datos: usuarioSede,
  });
};
