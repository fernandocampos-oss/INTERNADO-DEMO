import { Router } from "express";
import { getAll } from "../controllers/universidad.controller";
const router = Router();

router.get("/", getAll);

export default router;
