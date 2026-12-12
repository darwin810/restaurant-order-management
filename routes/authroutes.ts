import { Router, Request, Response } from "express";

const router = Router();

interface RolPinConfig {
    rol: "admin" | "caja" | "cocina" | "mesero";
    nombre: string;
    pin: string;
    permisos: string[];
}

function obtenerPinesConfigurados(): RolPinConfig[] {
    return [
        {
            rol: "admin",
            nombre: "Administrador",
            pin: (process.env.PIN_ADMIN || "1234").trim(),
            permisos: ["cliente", "mesero", "cocina", "caja", "admin"],
        },
        {
            rol: "caja",
            nombre: "Caja",
            pin: (process.env.PIN_CAJA || "2222").trim(),
            permisos: ["caja"],
        },
        {
            rol: "cocina",
            nombre: "Cocina",
            pin: (process.env.PIN_COCINA || "3333").trim(),
            permisos: ["cocina"],
        },
        {
            rol: "mesero",
            nombre: "Mesero",
            pin: (process.env.PIN_MESERO || "4444").trim(),
            permisos: ["mesero"],
        },
    ];
}

router.post("/verificar-pin", (req: Request, res: Response) => {
    const pin = typeof req.body?.pin === "string" ? req.body.pin.trim() : "";
    const rolSolicitado =
        typeof req.body?.rol === "string" ? req.body.rol.trim().toLowerCase() : "";

    if (!/^\d{4,6}$/.test(pin)) {
        return res.status(400).json({ error: "Ingresa un PIN numérico de 4 dígitos." });
    }

    const configs = obtenerPinesConfigurados();

    // Si se solicitó un rol específico, aceptar su PIN o el PIN maestro de Administrador
    if (rolSolicitado && rolSolicitado !== "cualquiera") {
        const matchExacto = configs.find(
            (c) => (c.rol === rolSolicitado || c.rol === "admin") && c.pin === pin
        );
        if (!matchExacto) {
            return res.status(401).json({ error: "PIN incorrecto para este módulo." });
        }
        return res.status(200).json({
            autorizado: true,
            rol: matchExacto.rol,
            nombre: matchExacto.nombre,
            vista_inicial: matchExacto.rol === "admin" ? rolSolicitado : matchExacto.rol,
            permisos: matchExacto.permisos,
        });
    }

    // Acceso general: detectar automáticamente el rol según el PIN ingresado
    const match = configs.find((c) => c.pin === pin);
    if (!match) {
        return res.status(401).json({ error: "PIN incorrecto. Verifica tu clave de acceso." });
    }

    return res.status(200).json({
        autorizado: true,
        rol: match.rol,
        nombre: match.nombre,
        vista_inicial: match.rol,
        permisos: match.permisos,
    });
});

export default router;
