import { Router } from 'express';
import usuarioRoute from './usuario.route';
import universidadRoute from './universidad.route';
import datosRoute from './datos.route';
import especialidadRoute from './especialidad.route';
import vacanteRoute from './vacante.route';
import authRoute from './auth.route';
import aprobadoRoute from './aprobado.route';
import asigandoRoute from './asigando.route';
import usuarioSedeRoute from './usuarioSede.route';

const router = Router();

router.use('/auth', authRoute);
router.use('/usuario', usuarioRoute);
router.use('/universidad', universidadRoute);
router.use('/datos', datosRoute);
router.use('/especialidad', especialidadRoute);
router.use('/vacante', vacanteRoute);
router.use('/aprobado', aprobadoRoute);
router.use('/asignado', asigandoRoute);
router.use('/usuarioSede', usuarioSedeRoute);

export default router;
