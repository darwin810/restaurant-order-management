import { Request, Response } from "express";
import {
    actualizarCupon,
    crearCupon,
    CuponError,
    eliminarCupon,
    listarCupones,
    validarCupon,
} from "../services/cuponservice";

export async function getCupones(req: Request, res: Response) {
    try {
        const cupones = await listarCupones();
        return res.status(200).json(cupones);
    } catch (error) {
        console.error("Error al listar cupones:", error);
        return res.status(500).json({ error: "Error al obtener cupones" });
    }
}

export async function postCupon(req: Request, res: Response) {
    try {
        const { codigo, porcentaje, usos_maximos, dias_vigencia } = req.body || {};
        if (!codigo || typeof codigo !== "string") {
            return res.status(400).json({ error: "El código del cupón es obligatorio" });
        }
        const creado = await crearCupon({
            codigo,
            porcentaje: Number(porcentaje),
            usos_maximos: usos_maximos !== undefined ? Number(usos_maximos) : 1,
            dias_vigencia:
                dias_vigencia === "" || dias_vigencia === undefined || dias_vigencia === null
                    ? null
                    : Number(dias_vigencia),
        });
        return res.status(201).json(creado);
    } catch (error: any) {
        if (error instanceof CuponError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        if (error?.code === "23505") {
            return res.status(409).json({ error: "Ya existe un cupón con ese código" });
        }
        console.error("Error al crear cupón:", error);
        return res.status(500).json({ error: "Error al crear el cupón" });
    }
}

export async function postValidarCupon(req: Request, res: Response) {
    try {
        const codigo = typeof req.body?.codigo === "string" ? req.body.codigo : "";
        const cupon = await validarCupon(codigo);
        return res.status(200).json({
            valido: true,
            codigo: cupon.codigo,
            porcentaje: cupon.porcentaje,
            usos_restantes: Math.max(0, cupon.usos_maximos - cupon.usos_actuales),
            expira_en: cupon.expira_en,
            mensaje: `Cupón ${cupon.codigo} válido: ${cupon.porcentaje}% de descuento.`,
        });
    } catch (error: any) {
        if (error instanceof CuponError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error("Error al validar cupón:", error);
        return res.status(500).json({ error: "Error al validar el cupón" });
    }
}

export async function patchCupon(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: "ID de cupón inválido" });
        }
        const { activo, usos_maximos } = req.body || {};
        const actualizado = await actualizarCupon(id, {
            activo: typeof activo === "boolean" ? activo : undefined,
            usos_maximos: usos_maximos !== undefined ? Number(usos_maximos) : undefined,
        });
        if (!actualizado) {
            return res.status(404).json({ error: "Cupón no encontrado" });
        }
        return res.status(200).json(actualizado);
    } catch (error) {
        console.error("Error al actualizar cupón:", error);
        return res.status(500).json({ error: "Error al actualizar cupón" });
    }
}

export async function deleteCupon(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: "ID de cupón inválido" });
        }
        const eliminado = await eliminarCupon(id);
        if (!eliminado) {
            return res.status(404).json({ error: "Cupón no encontrado" });
        }
        return res.status(200).json({ eliminado: true, cupon: eliminado });
    } catch (error) {
        console.error("Error al eliminar cupón:", error);
        return res.status(500).json({ error: "Error al eliminar cupón" });
    }
}
