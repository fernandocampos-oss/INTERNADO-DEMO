import { Request, Response } from 'express';
import { AppDataSource } from '../db';
import Vacante from '../entities/Vacante';
import { VacanteType } from '../types/datos/VacanteType';
import Asignado from '../entities/Asignado';

export const getAll = async (req: Request, res: Response) => {
  let codResultado: number = 0;
  let mensaje: string = '';
  let datos: any = [];
  let vacantes: VacanteType[] = [];
  try {
    const queryBuilder = AppDataSource.createQueryBuilder()
      .select('vacante.id_vacante', 'idVacante')
      .addSelect('sede.nombre', 'sede')
      .addSelect('red.nombre', 'red')
      .addSelect('nivel.nombre', 'nivel')
      .addSelect('ipress.nombre', 'ipress')
      .addSelect('ipress.id_ipress', 'id_ipress')
      .addSelect('vacante.cantidad', 'cantidad')
      .from(Vacante, 'vacante')
      .leftJoin('ipress', 'ipress', 'ipress.id_ipress = vacante.ipress_id')
      .leftJoin('red', 'red', 'red.id_red = ipress.red_id')
      .leftJoin('sede', 'sede', 'sede.id_sede = red.sede_id')
      .leftJoin('nivel', 'nivel', 'nivel.id_nivel = ipress.nivel_id');
    
    // Si idSede es 0 (TODAS), traer de todas las sedes (1,2,3)
    // cambiar para que traiga sedes_id > 0
    if (req.query.idSede === '0') {
      queryBuilder.where('sede.id_sede IN (:...ids)', { ids: [1, 2, 3] });
    } else {
      queryBuilder.where('sede.id_sede = :id_sede', { id_sede: req.query.idSede });
    }
    
    datos = await queryBuilder
      .orderBy('ipress.id_ipress')
      .getRawMany();

    if (datos.length === 0) {
      codResultado = 1;
      mensaje = 'No se encuentran datos';
    } else {
      for (const vacante of datos) {
        let asignados: Asignado[] = await AppDataSource.createQueryBuilder()
          .from(Asignado, 'asigando')
          //.leftJoin('aprobado', 'aprobado', 'aprobado.id_aprobado = asigando.aprobado_id')
          .where('asigando.ipress_id = :ipress_id', { ipress_id: vacante.id_ipress })
          //.andWhere('aprobado.estado = :estado', { estado: true })
          .getRawMany();
        vacantes.push({
          idVacante: vacante.idVacante,
          sede: vacante.sede,
          red: vacante.red,
          nivel: vacante.nivel,
          ipress: vacante.ipress,
          cantidad: vacante.cantidad,
          asignado: asignados.length,
          libre: vacante.cantidad - asignados.length,
          idIpress: vacante.id_ipress,
        });
      }
      
      // Ordenar: primero los que tienen cupos libres (libre > 0), luego los sin cupos (libre = 0)
      vacantes.sort((a, b) => {
        if (a.libre > 0 && b.libre === 0) return -1; // a con cupos va primero
        if (a.libre === 0 && b.libre > 0) return 1;  // b con cupos va primero
        return 0; // mantener orden original si ambos tienen o no tienen cupos
      });
      
      codResultado = 0;
      mensaje = 'Ok';
    }

  } catch (e) {
    if (e instanceof Error) {
      vacantes = [];
      codResultado = 3;
      mensaje = 'Error en ejecución de consulta';
    }
  }
  return res.status(200).json({
    codResultado: codResultado,
    mensaje: mensaje,
    datos: vacantes,
  });
};

