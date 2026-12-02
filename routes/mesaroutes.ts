import { Router } from "express";
import { getMesas, getMesaPorQR, postMesa, patchEstadoMesa } from "../controllers/mesacontroller";

const router = Router();

router.get("/", getMesas);
router.get("/qr/:codigo_qr", getMesaPorQR);
router.post("/", postMesa);
router.patch("/:id/estado", patchEstadoMesa);

export default router;