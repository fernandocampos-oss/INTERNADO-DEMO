import { Request, Response } from 'express';
import { AppDataSource } from '../db';
import Asignado from '../entities/Asignado';
import Aprobado from '../entities/Aprobado';

export const guardarAsigando = async (req: Request, res: Response) => {
  const { aprobado_id, ipress_id } = req.body;
  if (!aprobado_id || !ipress_id) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  } else {
    try {
      if (await AppDataSource.createQueryBuilder()
        .from(Asignado, 'asigando')
        .where('aprobado_id = :aprobado_id', { aprobado_id: aprobado_id })
        .getExists()) {
        await AppDataSource
          .createQueryBuilder()
          .update(Asignado)
          .set({ ipress_id: ipress_id })
          .where('aprobado_id = :aprobado_id', { aprobado_id: aprobado_id })
          .execute();
      } else {
        await AppDataSource.createQueryBuilder().insert().into(Asignado).values(req.body).execute();
      }
      return res.status(201).json({
        codResultado: 0,
        mensaje: 'Registro correcto',
      });
    } catch (error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta. Asignado',
      });
    }
  }
};
export const actualizarDesistir = async (req: Request, res: Response) => {
  const { aprobado_id } = req.body;
  if (!aprobado_id) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  } else {
    try {
      if (await AppDataSource.createQueryBuilder()
        .from(Aprobado, 'aprobado')
        .where('id_aprobado = :id_aprobado', { id_aprobado: aprobado_id })
        .getExists()) {
        await AppDataSource
          .createQueryBuilder()
          .update(Aprobado)
          .set({ estado: false })
          .where('id_aprobado = :id_aprobado', { id_aprobado: aprobado_id })
          .execute();
      }
      return res.status(201).json({
        codResultado: 0,
        mensaje: 'Registro correcto',
      });
    } catch (error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta desistir. Asignado',
      });
    }
  }
};

export const desistirAdjudicado = async (req: Request, res: Response) => {
  const { aprobado_id } = req.body;
  if (!aprobado_id) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  } else {
    try {
      // Verificar si existe el aprobado
      const aprobadoExists = await AppDataSource.createQueryBuilder()
        .from(Aprobado, 'aprobado')
        .where('id_aprobado = :id_aprobado', { id_aprobado: aprobado_id })
        .getExists();

      if (!aprobadoExists) {
        return res.status(404).json({
          codResultado: 2,
          mensaje: 'Postulante no encontrado',
        });
      }

      // Actualizar estado a false y renuncio a true en la tabla aprobado
      await AppDataSource
        .createQueryBuilder()
        .update(Aprobado)
        .set({ estado: false, renuncio: true })
        .where('id_aprobado = :id_aprobado', { id_aprobado: aprobado_id })
        .execute();

      // Eliminar el registro de la tabla asignado
      await AppDataSource
        .createQueryBuilder()
        .delete()
        .from(Asignado)
        .where('aprobado_id = :aprobado_id', { aprobado_id: aprobado_id })
        .execute();

      return res.status(201).json({
        codResultado: 0,
        mensaje: 'Desistimiento de adjudicación registrado correctamente',
      });
    } catch (error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta desistir adjudicado',
      });
    }
  }
};

export const reasignar = async (req: Request, res: Response) => {
  const { aprobado_id } = req.body;
  if (!aprobado_id) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  } else {
    try {
      // Verificar si existe el aprobado
      const aprobadoExists = await AppDataSource.createQueryBuilder()
        .from(Aprobado, 'aprobado')
        .where('id_aprobado = :id_aprobado', { id_aprobado: aprobado_id })
        .getExists();

      if (!aprobadoExists) {
        return res.status(404).json({
          codResultado: 2,
          mensaje: 'Postulante no encontrado',
        });
      }

      // Verificar si el postulante tiene renuncio = true
      const aprobado = await AppDataSource.createQueryBuilder()
        .from(Aprobado, 'aprobado')
        .where('id_aprobado = :id_aprobado', { id_aprobado: aprobado_id })
        .andWhere('renuncio = :renuncio', { renuncio: true })
        .getExists();

      if (!aprobado) {
        return res.status(400).json({
          codResultado: 2,
          mensaje: 'El postulante no se encuentra en estado de renuncia',
        });
      }

      // Actualizar estado a true y renuncio a false en la tabla aprobado
      await AppDataSource
        .createQueryBuilder()
        .update(Aprobado)
        .set({ estado: true, renuncio: false })
        .where('id_aprobado = :id_aprobado', { id_aprobado: aprobado_id })
        .execute();

      return res.status(201).json({
        codResultado: 0,
        mensaje: 'Reasignación registrada correctamente. El postulante puede volver a adjudicar una plaza.',
      });
    } catch (error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta de reasignación',
      });
    }
  }
};

export const renunciarSinAdjudicar = async (req: Request, res: Response) => {
  const { aprobado_id } = req.body;
  if (!aprobado_id) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  } else {
    try {
      // Verificar si existe el aprobado
      const aprobadoExists = await AppDataSource.createQueryBuilder()
        .from(Aprobado, 'aprobado')
        .where('id_aprobado = :id_aprobado', { id_aprobado: aprobado_id })
        .getExists();

      if (!aprobadoExists) {
        return res.status(404).json({
          codResultado: 2,
          mensaje: 'Postulante no encontrado',
        });
      }

      // Actualizar estado a false y renuncio a true en la tabla aprobado (sin adjudicación previa)
      await AppDataSource
        .createQueryBuilder()
        .update(Aprobado)
        .set({ estado: false, renuncio: true })
        .where('id_aprobado = :id_aprobado', { id_aprobado: aprobado_id })
        .execute();

      return res.status(201).json({
        codResultado: 0,
        mensaje: 'Renuncia registrada correctamente. El postulante ha sido marcado como "Renunció".',
      });
    } catch (error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta de renuncia sin adjudicación',
      });
    }
  }
};

export const marcarAusente = async (req: Request, res: Response) => {
  const { aprobado_id } = req.body;
  if (!aprobado_id) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  } else {
    try {
      // Verificar si existe el aprobado
      const aprobadoExists = await AppDataSource.createQueryBuilder()
        .from(Aprobado, 'aprobado')
        .where('id_aprobado = :id_aprobado', { id_aprobado: aprobado_id })
        .getExists();

      if (!aprobadoExists) {
        return res.status(404).json({
          codResultado: 2,
          mensaje: 'Postulante no encontrado',
        });
      }

      // Actualizar estado a false y ausente a true en la tabla aprobado
      await AppDataSource
        .createQueryBuilder()
        .update(Aprobado)
        .set({ estado: false, ausente: true })
        .where('id_aprobado = :id_aprobado', { id_aprobado: aprobado_id })
        .execute();

      return res.status(201).json({
        codResultado: 0,
        mensaje: 'Ausencia registrada correctamente. El postulante ha sido marcado como "Ausente".',
      });
    } catch (error) {
      return res.status(409).json({
        codResultado: 3,
        mensaje: 'Error en ejecución de consulta de ausencia',
      });
    }
  }
};
