import { Router } from "express";
import { postPedido, getPedidosPorMesa } from "../controllers/pedidocontroller";


const router = Router();
router.post("/", postPedido);
router.get("/mesa/:mesa_id", getPedidosPorMesa);

export default router;