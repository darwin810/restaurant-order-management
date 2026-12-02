import pool from "../config/db";

export interface Mesa {
    id: number;
    numero_mesa: string;
    codigo_qr: string;
    capacidad: number;
    estado: "libre" | "ocupada" | "reservada";
    sesion_activa: string | null;
    activa: boolean;
    creado_en: string;
}

export async function listarMesas(): Promise<Mesa[]> {
    const result = await pool.query(`
        SELECT id, numero_mesa, codigo_qr, capacidad, estado, sesion_activa, activa, creado_en
        FROM mesas
        WHERE activa = TRUE
        ORDER BY id ASC
    `);
    return result.rows;
}

export async function obtenerMesaPorCodigoQR(codigoQr: string): Promise<Mesa | null> {
    const result = await pool.query(
        `
        SELECT id, numero_mesa, codigo_qr, capacidad, estado, sesion_activa, activa, creado_en
        FROM mesas
        WHERE codigo_qr = $1 AND activa = TRUE
        LIMIT 1
        `,
        [codigoQr.trim()]
    );
    return result.rows[0] ?? null;
}

export async function crearMesa(
    numeroMesa: string,
    codigoQr: string,
    capacidad = 4
): Promise<Mesa> {
    const result = await pool.query(
        `
        INSERT INTO mesas (numero_mesa, codigo_qr, capacidad, estado)
        VALUES ($1, $2, $3, 'libre')
        RETURNING id, numero_mesa, codigo_qr, capacidad, estado, sesion_activa, activa, creado_en
        `,
        [numeroMesa.trim(), codigoQr.trim(), capacidad]
    );
    return result.rows[0];
}

export async function actualizarEstadoMesa(
    id: number,
    estado: "libre" | "ocupada" | "reservada"
): Promise<Mesa | null> {
    const limpiarSesion = estado === "libre";
    const result = await pool.query(
        `
        UPDATE mesas
        SET estado = $1,
            sesion_activa = CASE WHEN $3 THEN NULL ELSE sesion_activa END
        WHERE id = $2 AND activa = TRUE
        RETURNING id, numero_mesa, codigo_qr, capacidad, estado, sesion_activa, activa, creado_en
        `,
        [estado, id, limpiarSesion]
    );
    return result.rows[0] ?? null;
}