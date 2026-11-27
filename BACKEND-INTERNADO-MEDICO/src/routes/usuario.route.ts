import { Router } from 'express';
import { getAll, getByUsername, actualizarHora, actualizarEtapa, reiniciarUsuario } from '../controllers/usuario.controller';
const router = Router();

router.get('/', getAll);
router.get('/dato', getByUsername);
router.patch('/actualizarHora', actualizarHora);
router.patch('/actualizarEtapa', actualizarEtapa);
router.patch('/reiniciarUsuario', reiniciarUsuario);

export default router;
