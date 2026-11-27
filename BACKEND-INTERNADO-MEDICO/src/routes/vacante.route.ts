import { Router } from 'express';
import { getAll } from '../controllers/vacante.controller';
const router = Router();

router.get('/', getAll);

export default router;
