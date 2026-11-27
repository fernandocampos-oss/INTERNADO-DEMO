import { Router } from 'express';
import { getByUser } from '../controllers/usuarioSede.controller';
const router = Router();
router.get('/', getByUser);
export default router;
