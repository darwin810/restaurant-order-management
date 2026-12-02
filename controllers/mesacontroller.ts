import { Request, Response } from "express";
import {
    listarMesas,
    obtenerMesaPorCodigoQR,
    crearMesa,
    actualizarEstadoMesa,
    crearLlamadaMesero,
    listarLlamadasPendientes,
    atenderLlamadaMesero,
} from "../services/mesaservice";

export async function getMesas(req: Request, res: Response) {
    try {
        const mesas = await listarMesas();
        return res.status(200).json(mesas);
    } catch (error) {
        console.error("Error al listar mesas:", error);
        return res.status(500).json({ error: "Error al obtener las mesas" });
    }
}

export async function getMesaPorQR(req: Request, res: Response) {
    try {
        const codigo_qr = String(req.params.codigo_qr || "").trim();
        if (!codigo_qr) {
            return res.status(400).json({ error: "El código QR es obligatorio" });
        }

        const mesa = await obtenerMesaPorCodigoQR(codigo_qr);
        if (!mesa) {
            return res.status(404).json({ error: "Mesa no encontrada o inactiva" });
        }

        return res.status(200).json(mesa);
    } catch (error) {
        console.error("Error al buscar mesa por QR:", error);
        return res.status(500).json({ error: "Error al consultar la mesa" });
    }
}

export async function postMesa(req: Request, res: Response) {
    try {
        const numero_mesa = String(req.body?.numero_mesa || "").trim();
        const codigo_qr = String(req.body?.codigo_qr || "").trim();
        const capacidad = Number(req.body?.capacidad) || 4;

        if (!numero_mesa || !codigo_qr) {
            return res.status(400).json({
                error: "numero_mesa y codigo_qr son obligatorios",
            });
        }

        const nuevaMesa = await crearMesa(numero_mesa, codigo_qr, capacidad);
        return res.status(201).json(nuevaMesa);
    } catch (error: any) {
        if (error?.code === "23505") {
            return res.status(409).json({
                error: "Ya existe una mesa con ese numero_mesa o codigo_qr",
            });
        }
        console.error("Error al crear mesa:", error);
        return res.status(500).json({ error: "Error al crear la mesa" });
    }
}

export async function patchEstadoMesa(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        const estado = String(req.body?.estado || "").trim() as "libre" | "ocupada" | "reservada";
        const estadosValidos = ["libre", "ocupada", "reservada"];

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: "ID de mesa inválido" });
        }
        if (!estadosValidos.includes(estado)) {
            return res.status(400).json({
                error: "Estado inválido. Usa: libre, ocupada o reservada",
            });
        }

        const mesaActualizada = await actualizarEstadoMesa(id, estado);
        if (!mesaActualizada) {
            return res.status(404).json({ error: "Mesa no encontrada" });
        }

        return res.status(200).json(mesaActualizada);
    } catch (error) {
        console.error("Error al actualizar estado de mesa:", error);
        return res.status(500).json({ error: "Error al actualizar la mesa" });
    }
}

export async function postLlamarMesero(req: Request, res: Response) {
    try {
        const mesaId = Number(req.params.id);
        if (!Number.isInteger(mesaId) || mesaId <= 0) {
            return res.status(400).json({ error: "ID de mesa inválido" });
        }
        const clienteNombre =
            typeof req.body?.cliente_nombre === "string" ? req.body.cliente_nombre : null;
        const motivo = typeof req.body?.motivo === "string" ? req.body.motivo : null;

        const llamada = await crearLlamadaMesero(mesaId, clienteNombre, motivo);
        return res.status(201).json(llamada);
    } catch (error: any) {
        if (error?.code === "23503") {
            return res.status(404).json({ error: "La mesa indicada no existe" });
        }
        console.error("Error al registrar llamada al mesero:", error);
        return res.status(500).json({ error: "Error al enviar la llamada al mesero" });
    }
}

export async function getLlamadasMesero(req: Request, res: Response) {
    try {
        const llamadas = await listarLlamadasPendientes();
        return res.status(200).json(llamadas);
    } catch (error) {
        console.error("Error al listar llamadas al mesero:", error);
        return res.status(500).json({ error: "Error al obtener llamadas" });
    }
}

export async function patchAtenderLlamada(req: Request, res: Response) {
    try {
        const llamadaId = Number(req.params.llamadaId);
        if (!Number.isInteger(llamadaId) || llamadaId <= 0) {
            return res.status(400).json({ error: "ID de llamada inválido" });
        }
        const atendida = await atenderLlamadaMesero(llamadaId);
        if (!atendida) {
            return res.status(404).json({ error: "Llamada no encontrada" });
        }
        return res.status(200).json(atendida);
    } catch (error) {
        console.error("Error al atender llamada:", error);
        return res.status(500).json({ error: "Error al marcar la llamada como atendida" });
    }
}