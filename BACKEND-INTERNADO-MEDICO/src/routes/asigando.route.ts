import { Router } from 'express';
import { actualizarDesistir, desistirAdjudicado, guardarAsigando, marcarAusente, reasignar, renunciarSinAdjudicar } from '../controllers/asignado.controller';


const router = Router();


router.post('/', guardarAsigando);
router.post('/desistir', actualizarDesistir);
router.post('/desistir-adjudicado', desistirAdjudicado);
router.post('/reasignar', reasignar);
router.post('/renunciar-sin-adjudicar', renunciarSinAdjudicar);
router.post('/marcar-ausente', marcarAusente);

export default router;
