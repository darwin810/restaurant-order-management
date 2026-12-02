import { Router } from "express";
import {
    deleteCupon,
    getCupones,
    patchCupon,
    postCupon,
    postValidarCupon,
} from "../controllers/cuponcontroller";

const router = Router();

router.get("/", getCupones);
router.post("/", postCupon);
router.post("/validar", postValidarCupon);
router.patch("/:id", patchCupon);
router.delete("/:id", deleteCupon);

export default router;
