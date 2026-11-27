import { Request, Response } from 'express';
import UsuarioInterno from '../entities/UsuarioInterno';
import { AppDataSource } from '../db';

export const getAll = async (req: Request, res: Response) => {
  try {
    const datos = await AppDataSource.createQueryBuilder()
      .select('habilitado')
      .addSelect('especialidad', 'codEspecialidad')
      .addSelect('rol')
      .addSelect('hora_inicio', 'horaInicio')
      .addSelect('hora_fin', 'horaFin')
      .addSelect('acuerdo')
      .addSelect('especial.descripcion', 'descripcionEspecialidad')
      .addSelect('username')
      .addSelect('nombres_apellidos', 'nombresApellidos')
      .from(UsuarioInterno, 'usuario')
      .leftJoin('usuario.especial', 'especial')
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

export const getByUsername = async (req: Request, res: Response) => {
  const { username } = req.query;
  if (!username) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  }
  try {
    const data = await AppDataSource.createQueryBuilder()
      .select('habilitado')
      .addSelect('especialidad', 'codEspecialidad')
      .addSelect('rol')
      .addSelect('hora_inicio', 'horaInicio')
      .addSelect('hora_fin', 'horaFin')
      .addSelect('acuerdo')
      .addSelect('fecha_creacion', 'fechaCreacion')
      .addSelect('fecha_actualizacion', 'fechaActualizacion')
      .addSelect('username')
      .addSelect('nombres_apellidos', 'nombreApellido')
      .addSelect('etapa_registro_pregunta', 'etapaRegistroPregunta')
      .from(UsuarioInterno, 'usuario')
      .where('usuario.username = :username', { username })
      .getRawOne();
    if (!data) {
      return res.status(200).json({
        codResultado: 1,
        mensaje: 'No se encuentran datos',
      });
    }
    return res.status(200).json({
      codResultado: 0,
      mensaje: 'Ok',
      data,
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

export const actualizarHora = async (req: Request, res: Response) => {
  const { username } = req.query;
  const { horaIni, horaFin } = req.body;
  if (!username || username === undefined) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos. Query',
    });
  }
  if (!horaIni && !horaFin) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  }
  try {
    if (!horaFin) {
      await AppDataSource.createQueryBuilder()
        .update(UsuarioInterno)
        .set({ hora_inicio: horaIni })
        .where('username = :username', { username })
        .execute();
    }
    if (!horaIni) {
      await AppDataSource.createQueryBuilder()
        .update(UsuarioInterno)
        .set({ hora_fin: horaFin })
        .where('username = :username', { username })
        .execute();
    }
  } catch (e) {
    if (e instanceof Error) {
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

export const actualizarEtapa = async (req: Request, res: Response) => {
  const { username } = req.query;
  const { etapa }: { etapa: number } = req.body;

  if (etapa === null || undefined) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  }
  try {
    await AppDataSource.createQueryBuilder()
      .update(UsuarioInterno)
      .set({ etapa_registro_pregunta: etapa })
      .where('username = :username', { username })
      .execute();
  } catch (e) {
    if (e instanceof Error) {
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

export const reiniciarUsuario = async (req: Request, res: Response) => {
  const { username } = req.query;
  if (!username) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  }
  try {
    await AppDataSource.createQueryBuilder()
      .update(UsuarioInterno)
      .set({ hora_fin: null, etapa_registro_pregunta: null })
      .where('username = :username', { username })
      .execute();
  } catch (e) {
    if (e instanceof Error) {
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