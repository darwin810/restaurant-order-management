import { Request, Response } from "express";
import {
    confirmarPagoYapePorMonto,
    extraerMontoYape,
} from "../services/pagoservice";

export async function postWebhookYape(req: Request, res: Response) {
    try {
        const expectedToken = (process.env.YAPE_WEBHOOK_TOKEN || "").trim();
        if (!expectedToken) {
            console.error("YAPE_WEBHOOK_TOKEN no está configurado en .env");
            return res.status(500).json({
                ok: false,
                error: "Token de webhook Yape no configurado en el servidor",
            });
        }

        const tokenRecibido = String(
            req.body?.token ??
                req.headers["x-yape-token"] ??
                req.query?.token ??
                ""
        ).trim();

        if (!tokenRecibido || tokenRecibido !== expectedToken) {
            return res.status(401).json({
                ok: false,
                error: "Token de webhook inválido",
            });
        }

        const monto = extraerMontoYape(req.body?.texto_notificacion, req.body?.monto);
        if (monto === null) {
            return res.status(400).json({
                ok: false,
                error: "No se pudo extraer un monto válido desde 'texto_notificacion' ni 'monto'",
            });
        }

        const pedidoPagado = await confirmarPagoYapePorMonto(monto);
        if (!pedidoPagado) {
            return res.status(404).json({
                ok: false,
                error: `No existe un pedido pendiente con el monto exacto S/ ${monto.toFixed(2)}`,
                monto_detectado: monto.toFixed(2),
            });
        }

        return res.status(200).json({
            ok: true,
            mensaje: "Pago Yape verificado y pedido habilitado para Cocina",
            monto_detectado: monto.toFixed(2),
            pedido: pedidoPagado,
        });
    } catch (error) {
        console.error("Error en webhook Yape:", error);
        return res.status(500).json({
            ok: false,
            error: "Error interno al procesar el webhook de Yape",
        });
    }
}
