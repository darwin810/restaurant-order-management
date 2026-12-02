import { Router } from "express";
import {
    getMesas,
    getMesaPorQR,
    postMesa,
    patchEstadoMesa,
    postLlamarMesero,
    getLlamadasMesero,
    patchAtenderLlamada,
} from "../controllers/mesacontroller";

const router = Router();

router.get("/", getMesas);
router.get("/llamadas", getLlamadasMesero);
router.patch("/llamadas/:llamadaId/atender", patchAtenderLlamada);
router.get("/qr/:codigo_qr", getMesaPorQR);
router.post("/", postMesa);
router.post("/:id/llamar", postLlamarMesero);
router.patch("/:id/estado", patchEstadoMesa);

export default router;
