import { Request, Response } from "express";
import {
    crearPedido,
    listarPedidos,
    listarPedidosPorMesa,
    actualizarEstadoPedido,
    ESTADOS_PEDIDO_VALIDOS,
    METODOS_PAGO_VALIDOS,
    EstadoPedido,
    MetodoPago,
    ItemPedidoInput,
    PedidoError,
} from "../services/pedidoservice";

export async function postPedido(req: Request, res: Response) {
    try {
        const mesaId = Number(req.body?.mesa_id);
        const rawItems = req.body?.items;
        const notas = req.body?.notas;
        const clienteNombre = req.body?.cliente_nombre;
        const clienteDni = req.body?.cliente_dni;
        const sesionId = req.body?.sesion_id;
        const metodoPagoRaw = req.body?.metodo_pago;
        const cuponCodigo =
            typeof req.body?.cupon_codigo === "string" ? req.body.cupon_codigo.trim() : null;

        let metodoPago: MetodoPago = "yape";
        if (metodoPagoRaw !== undefined && metodoPagoRaw !== null && metodoPagoRaw !== "") {
            const metodoLimpio =
                typeof metodoPagoRaw === "string" ? metodoPagoRaw.trim().toLowerCase() : "";
            if (!METODOS_PAGO_VALIDOS.includes(metodoLimpio as MetodoPago)) {
                return res.status(400).json({
                    error: `metodo_pago inválido. Usa: ${METODOS_PAGO_VALIDOS.join(", ")}`,
                });
            }
            metodoPago = metodoLimpio as MetodoPago;
        }

        if (!Number.isInteger(mesaId) || mesaId <= 0) {
            return res.status(400).json({
                error: "mesa_id debe ser un número entero positivo",
            });
        }

        if (!Array.isArray(rawItems) || rawItems.length === 0) {
            return res.status(400).json({
                error: "items debe ser un arreglo con al menos un plato",
            });
        }

        if (notas !== undefined && notas !== null && typeof notas !== "string") {
            return res.status(400).json({
                error: "notas debe ser un texto",
            });
        }

        if (
            clienteNombre !== undefined &&
            clienteNombre !== null &&
            typeof clienteNombre !== "string"
        ) {
            return res.status(400).json({
                error: "cliente_nombre debe ser un texto",
            });
        }

        if (typeof clienteNombre === "string" && clienteNombre.trim().length > 100) {
            return res.status(400).json({
                error: "cliente_nombre no puede superar los 100 caracteres",
            });
        }

        if (
            clienteDni !== undefined &&
            clienteDni !== null &&
            typeof clienteDni !== "string"
        ) {
            return res.status(400).json({
                error: "cliente_dni debe ser un texto numérico",
            });
        }

        if (typeof clienteDni === "string" && clienteDni.trim() !== "") {
            const dniTrim = clienteDni.trim();
            if (!/^\d{8,11}$/.test(dniTrim)) {
                return res.status(400).json({
                    error: "cliente_dni debe tener 8 dígitos (DNI) u 11 dígitos (RUC)",
                });
            }
        }

        const itemsValidados: ItemPedidoInput[] = [];
        for (let i = 0; i < rawItems.length; i++) {
            const item = rawItems[i];
            if (!item || typeof item !== "object") {
                return res.status(400).json({
                    error: `El item en posición ${i} debe ser un objeto válido`,
                });
            }

            const platoId = Number(item.plato_id);
            const cantidad = Number(item.cantidad);
            const precioUnitario = Number(item.precio_unitario);

            if (!Number.isInteger(platoId) || platoId <= 0) {
                return res.status(400).json({
                    error: `items[${i}].plato_id debe ser un número entero positivo`,
                });
            }

            if (!Number.isInteger(cantidad) || cantidad <= 0) {
                return res.status(400).json({
                    error: `items[${i}].cantidad debe ser un número entero mayor a 0`,
                });
            }

            if (
                item.precio_unitario === undefined ||
                item.precio_unitario === null ||
                item.precio_unitario === "" ||
                !Number.isFinite(precioUnitario) ||
                precioUnitario < 0
            ) {
                return res.status(400).json({
                    error: `items[${i}].precio_unitario debe ser un número mayor o igual a 0`,
                });
            }

            if (
                item.observaciones !== undefined &&
                item.observaciones !== null &&
                typeof item.observaciones !== "string"
            ) {
                return res.status(400).json({
                    error: `items[${i}].observaciones debe ser texto`,
                });
            }

            if (typeof item.observaciones === "string" && item.observaciones.trim().length > 255) {
                return res.status(400).json({
                    error: `items[${i}].observaciones no puede superar los 255 caracteres`,
                });
            }

            itemsValidados.push({
                plato_id: platoId,
                cantidad,
                precio_unitario: precioUnitario,
                observaciones: item.observaciones ?? null,
            });
        }

        const pedidoCreado = await crearPedido(
            mesaId,
            itemsValidados,
            notas ?? null,
            clienteNombre ?? null,
            clienteDni ?? null,
            metodoPago,
            typeof sesionId === "string" ? sesionId.trim() : null,
            cuponCodigo
        );
        return res.status(201).json(pedidoCreado);
    } catch (error: any) {
        if (error instanceof PedidoError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        if (error?.code === "23503") {
            return res.status(400).json({ error: "Referencia inválida (mesa_id o plato_id no existe)" });
        }
        if (error?.code === "23514" || error?.code === "22P02" || error?.code === "22001" || error?.code === "22003") {
            return res.status(400).json({ error: "Datos del pedido fuera de rango o formato inválido" });
        }
        console.error("Error al crear pedido:", error);
        return res.status(500).json({ error: "Error al registrar el pedido" });
    }
}

export async function getPedidos(req: Request, res: Response) {
    try {
        const estadoParam = req.query.estado;
        let estadoFiltro: EstadoPedido | undefined;

        if (estadoParam !== undefined) {
            const estado = typeof estadoParam === "string" ? estadoParam.trim() : "";
            if (!ESTADOS_PEDIDO_VALIDOS.includes(estado as EstadoPedido)) {
                return res.status(400).json({
                    error: `Estado inválido. Usa: ${ESTADOS_PEDIDO_VALIDOS.join(", ")}`,
                });
            }
            estadoFiltro = estado as EstadoPedido;
        }

        const pedidos = await listarPedidos(estadoFiltro);
        return res.status(200).json(pedidos);
    } catch (error) {
        console.error("Error al listar pedidos:", error);
        return res.status(500).json({ error: "Error al obtener los pedidos" });
    }
}

export async function getPedidosPorMesa(req: Request, res: Response) {
    try {
        const mesaId = Number(req.params.mesa_id);
        if (!Number.isInteger(mesaId) || mesaId <= 0) {
            return res.status(400).json({ error: "mesa_id inválido" });
        }

        const sesionId =
            typeof req.query.sesion_id === "string" ? req.query.sesion_id.trim() : "";
        const dni = typeof req.query.dni === "string" ? req.query.dni.trim() : "";

        const pedidos = await listarPedidosPorMesa(mesaId, {
            sesionId: sesionId || undefined,
            dni: dni || undefined,
        });
        return res.status(200).json(pedidos);
    } catch (error) {
        console.error("Error al consultar pedidos de la mesa:", error);
        return res.status(500).json({ error: "Error al obtener los pedidos" });
    }
}

export async function patchEstadoPedido(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: "ID de pedido inválido" });
        }

        const estadoRaw = req.body?.estado;
        const estado = typeof estadoRaw === "string" ? estadoRaw.trim() : "";

        if (!ESTADOS_PEDIDO_VALIDOS.includes(estado as EstadoPedido)) {
            return res.status(400).json({
                error: `Estado inválido. Usa: ${ESTADOS_PEDIDO_VALIDOS.join(", ")}`,
            });
        }

        const pedidoActualizado = await actualizarEstadoPedido(id, estado as EstadoPedido);
        if (!pedidoActualizado) {
            return res.status(404).json({ error: "Pedido no encontrado" });
        }

        return res.status(200).json(pedidoActualizado);
    } catch (error) {
        if (error instanceof PedidoError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error("Error al actualizar estado del pedido:", error);
        return res.status(500).json({ error: "Error al actualizar el estado del pedido" });
    }
}