import { Router } from 'express';


import { getAll, guardarAprobados, importarExcel, agregarExcel, marcarComoAntiguo, getAllTotal, getReporteAgrupado } from '../controllers/aprobado.controller';


const multer = require('multer');

const storage = multer.memoryStorage();
const router = Router();
const upload = multer({ storage: storage });
router.get('/', getAll);
router.get('/total', getAllTotal);
router.get('/reporte-agrupado', getReporteAgrupado);
router.post('/importarExcel', upload.single('archivo'), importarExcel);
router.post('/agregarExcel', upload.single('archivo'), agregarExcel);
router.post('/guardarAprobados', guardarAprobados);
router.put('/marcarComoAntiguo', marcarComoAntiguo);

export default router;
