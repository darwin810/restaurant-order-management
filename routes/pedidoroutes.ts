import { Router } from "express";
import { getPedidos, postPedido, getPedidosPorMesa, patchEstadoPedido } from "../controllers/pedidocontroller";

const router = Router();

router.get("/", getPedidos);
router.post("/", postPedido);
router.get("/mesa/:mesa_id", getPedidosPorMesa);
router.patch("/:id/estado", patchEstadoPedido);

export default router;