import pool from "../config/db";
import type { PoolClient } from "pg";

export interface CuponRow {
    id: number;
    codigo: string;
    porcentaje: number;
    usos_maximos: number;
    usos_actuales: number;
    activo: boolean;
    expira_en: string | null;
    pedido_origen_id: number | null;
    creado_en: string;
}

export class CuponError extends Error {
    statusCode: number;
    constructor(message: string, statusCode = 400) {
        super(message);
        this.name = "CuponError";
        this.statusCode = statusCode;
    }
}

export async function listarCupones(): Promise<CuponRow[]> {
    const res = await pool.query(`
        SELECT id, codigo, porcentaje, usos_maximos, usos_actuales, activo, expira_en, pedido_origen_id, creado_en
        FROM cupones
        ORDER BY id DESC
    `);
    return res.rows;
}

export async function crearCupon(datos: {
    codigo: string;
    porcentaje: number;
    usos_maximos?: number;
    dias_vigencia?: number | null;
}): Promise<CuponRow> {
    const codigoLimpio = datos.codigo.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (codigoLimpio.length < 3 || codigoLimpio.length > 40) {
        throw new CuponError("El código debe tener entre 3 y 40 caracteres (letras, números o guiones)");
    }
    const porcentaje = Math.round(Number(datos.porcentaje));
    if (!Number.isInteger(porcentaje) || porcentaje < 1 || porcentaje > 90) {
        throw new CuponError("El porcentaje de descuento debe estar entre 1% y 90%");
    }
    const usosMax = Math.max(1, Math.round(Number(datos.usos_maximos) || 1));
    const dias =
        datos.dias_vigencia === null || datos.dias_vigencia === undefined || datos.dias_vigencia === 0
            ? null
            : Math.max(1, Math.round(Number(datos.dias_vigencia)));

    const res = await pool.query(
        `
        INSERT INTO cupones (codigo, porcentaje, usos_maximos, expira_en)
        VALUES ($1, $2, $3, CASE WHEN $4::int IS NULL THEN NULL ELSE NOW() + ($4::int || ' days')::interval END)
        RETURNING id, codigo, porcentaje, usos_maximos, usos_actuales, activo, expira_en, pedido_origen_id, creado_en
        `,
        [codigoLimpio, porcentaje, usosMax, dias]
    );
    return res.rows[0];
}

export async function validarCupon(codigoRaw: string): Promise<CuponRow> {
    const codigo = String(codigoRaw || "").trim().toUpperCase();
    if (!codigo) {
        throw new CuponError("Ingresa un código de cupón");
    }

    const res = await pool.query(
        `
        SELECT id, codigo, porcentaje, usos_maximos, usos_actuales, activo, expira_en, pedido_origen_id, creado_en
        FROM cupones
        WHERE UPPER(codigo) = $1
        LIMIT 1
        `,
        [codigo]
    );

    if (res.rows.length === 0) {
        throw new CuponError("Código de cupón no encontrado. Verifica el código de tu boleta.", 404);
    }

    const cupon: CuponRow = res.rows[0];
    if (!cupon.activo) {
        throw new CuponError("Este cupón ya no está activo o ya fue canjeado.", 400);
    }
    if (cupon.usos_actuales >= cupon.usos_maximos) {
        throw new CuponError("Este cupón ya alcanzó su límite de usos.", 400);
    }
    if (cupon.expira_en && new Date(cupon.expira_en).getTime() < Date.now()) {
        throw new CuponError("Este cupón ha expirado.", 400);
    }

    return cupon;
}

export async function actualizarCupon(
    id: number,
    datos: { activo?: boolean; usos_maximos?: number }
): Promise<CuponRow | null> {
    const sets: string[] = [];
    const params: any[] = [];
    let idx = 1;

    if (typeof datos.activo === "boolean") {
        sets.push(`activo = $${idx++}`);
        params.push(datos.activo);
    }
    if (datos.usos_maximos !== undefined) {
        const usos = Math.max(1, Math.round(Number(datos.usos_maximos)));
        sets.push(`usos_maximos = $${idx++}`);
        params.push(usos);
    }
    if (sets.length === 0) {
        const curr = await pool.query("SELECT * FROM cupones WHERE id = $1", [id]);
        return curr.rows[0] ?? null;
    }

    params.push(id);
    const res = await pool.query(
        `
        UPDATE cupones
        SET ${sets.join(", ")}
        WHERE id = $${idx}
        RETURNING id, codigo, porcentaje, usos_maximos, usos_actuales, activo, expira_en, pedido_origen_id, creado_en
        `,
        params
    );
    return res.rows[0] ?? null;
}

export async function eliminarCupon(id: number): Promise<CuponRow | null> {
    const res = await pool.query(
        `DELETE FROM cupones WHERE id = $1 RETURNING *`,
        [id]
    );
    return res.rows[0] ?? null;
}

/**
 * Emite automáticamente el cupón de boleta (SAZON10-XXXX, 1 uso, 15 días) cuando se paga un pedido.
 */
export async function emitirCuponDeBoleta(client: PoolClient, pedidoId: number) {
    const codigo = `SAZON10-${String(pedidoId).padStart(4, "0")}`;
    await client.query(
        `
        INSERT INTO cupones (codigo, porcentaje, usos_maximos, expira_en, pedido_origen_id)
        VALUES ($1, 10, 1, NOW() + INTERVAL '15 days', $2)
        ON CONFLICT (codigo) DO NOTHING
        `,
        [codigo, pedidoId]
    );
}

/**
 * Descuenta el stock diario de cada plato incluido en un pedido al confirmarse el pago.
 */
export async function descontarStockPedido(client: PoolClient, pedidoId: number) {
    await client.query(
        `
        UPDATE productos p
        SET stock = GREATEST(0, p.stock - sub.total_cant)
        FROM (
            SELECT plato_id, SUM(cantidad)::int AS total_cant
            FROM detalle_pedidos
            WHERE pedido_id = $1
            GROUP BY plato_id
        ) sub
        WHERE p.id = sub.plato_id
          AND p.stock IS NOT NULL
        `,
        [pedidoId]
    );
}
