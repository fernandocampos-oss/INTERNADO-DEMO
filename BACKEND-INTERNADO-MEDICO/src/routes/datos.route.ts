import { Router } from 'express';
import {
  getAll,
  importarExcel,
  getByEspecialidadByUniversidad,
  verContenidoExcel,
  actualizarPreguntas,
  udpateTrueAllActiva,
  eliminarPreguntas,
} from '../controllers/datos.controller';

const multer = require('multer');

const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

const router = Router();

router.get('/', getAll);
router.get('/preguntas', getByEspecialidadByUniversidad);
router.post('/verContenidoExcel', upload.single('archivo'), verContenidoExcel);
router.post('/importarExcel', upload.single('archivo'), importarExcel);
router.post('/guardarPreguntas', actualizarPreguntas);
router.patch('/reiniciarActiva', udpateTrueAllActiva);
router.delete('/eliminarPreguntas', eliminarPreguntas);

export default router;
