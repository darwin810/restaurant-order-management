import { Request, Response } from "express";
import { crearPedido, listarPedidosPorMesa } from "../services/pedidoservice";

export async function postPedido(req: Request, res: Response) {
    try {
        const mesaId = Number(req.body?.mesa_id);
        const items = req.body?.items;
        const notas = req.body?.notas;

        if (!Number.isInteger(mesaId) || mesaId <= 0 || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                error: "mesa_id válido e items (con al menos un plato) son obligatorios",
            });
        }

        const pedidoCreado = await crearPedido(mesaId, items, notas);
        return res.status(201).json(pedidoCreado);
    } catch (error) {
        console.error("Error al crear pedido:", error);
        return res.status(500).json({ error: "Error al registrar el pedido" });
    }
}

export async function getPedidosPorMesa(req: Request, res: Response) {
    try {
        const mesaId = Number(req.params.mesa_id);
        if (!Number.isInteger(mesaId) || mesaId <= 0) {
            return res.status(400).json({ error: "mesa_id inválido" });
        }

        const pedidos = await listarPedidosPorMesa(mesaId);
        return res.status(200).json(pedidos);
    } catch (error) {
        console.error("Error al consultar pedidos de la mesa:", error);
        return res.status(500).json({ error: "Error al obtener los pedidos" });
    }
}