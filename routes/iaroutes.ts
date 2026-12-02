import { Router, Request, Response } from "express";

const router = Router();
const IA_SERVICE_URL = process.env.IA_SERVICE_URL || "http://127.0.0.1:8000";

router.post("/chat", async (req: Request, res: Response) => {
    try {
        const mensaje = typeof req.body?.mensaje === "string" ? req.body.mensaje.trim() : "";
        const historial = Array.isArray(req.body?.historial) ? req.body.historial : [];

        if (!mensaje) {
            return res.status(400).json({ error: "El mensaje no puede estar vacío" });
        }

        const response = await fetch(`${IA_SERVICE_URL}/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mensaje, historial }),
            signal: AbortSignal.timeout(25000),
        });

        const data = await response.json().catch(() => null);

        if (!response.ok) {
            const detail =
                (data && (data.detail || data.error)) ||
                "El asistente IA no pudo responder en este momento";
            return res.status(response.status).json({ error: detail });
        }

        return res.status(200).json(data);
    } catch (error: any) {
        console.error("Error al conectar con servicio IA:", error?.message || error);
        return res.status(503).json({
            error: "El asistente IA no está disponible en este momento. Verifica que el servicio Python (puerto 8000) esté activo.",
        });
    }
});

export default router;
