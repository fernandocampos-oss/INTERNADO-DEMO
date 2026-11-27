import { Router } from 'express';
import { getAll } from '../controllers/especialidad.controller';
const router = Router();

router.get('/', getAll);

export default router;
