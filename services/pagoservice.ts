import pool from "../config/db";
import { descontarStockPedido, emitirCuponDeBoleta } from "./cuponservice";


export function extraerMontoYape(textoNotificacion?: unknown, montoDirecto?: unknown): number | null {
    if (montoDirecto !== undefined && montoDirecto !== null && montoDirecto !== "") {
        const normalizado =
            typeof montoDirecto === "string"
                ? montoDirecto.trim().replace(",", ".")
                : montoDirecto;
        const num = Number(normalizado);
        if (Number.isFinite(num) && num > 0) {
            return Math.round(num * 100) / 100;
        }
    }

    if (typeof textoNotificacion !== "string" || !textoNotificacion.trim()) {
        return null;
    }

    const texto = textoNotificacion.trim();

    // 1. Buscar patrón explícito con moneda peruana: "S/ 0.10", "S/. 24.00", "S/20,50", "S/ 1,250.00"
    const matchMoneda = texto.match(
        /s\/\.?\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i
    );

    // 2. Fallback: número decimal con 1-2 decimales en el texto (ej. "pagó 24.00")
    const matchDecimal = texto.match(/\b(\d+(?:[.,]\d{1,2}))\b/);

    // 3. Fallback final: entero después de "por" o "de" (ej. "pago por 20")
    const matchPor = texto.match(/\b(?:por|de)\s+(\d+(?:[.,]\d{1,2})?)\b/i);

    const raw = matchMoneda?.[1] || matchDecimal?.[1] || matchPor?.[1];
    if (!raw) return null;

    let limpio = raw;
    if (limpio.includes(",") && limpio.includes(".")) {
        // Determinar cuál es el separador decimal (el último)
        if (limpio.lastIndexOf(",") > limpio.lastIndexOf(".")) {
            limpio = limpio.replace(/\./g, "").replace(",", ".");
        } else {
            limpio = limpio.replace(/,/g, "");
        }
    } else if (limpio.includes(",")) {
        const partes = limpio.split(",");
        if (partes[partes.length - 1].length <= 2) {
            limpio = limpio.replace(",", ".");
        } else {
            limpio = limpio.replace(/,/g, "");
        }
    }

    const num = Number(limpio);
    if (!Number.isFinite(num) || num <= 0) return null;
    return Math.round(num * 100) / 100;
}

export async function confirmarPagoYapePorMonto(monto: number) {
    const montoStr = monto.toFixed(2);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const pedidoRes = await client.query(
            `
            SELECT id, mesa_id, cliente_nombre, cliente_dni, metodo_pago, pagado, estado, total, notas, creado_en
            FROM pedidos
            WHERE estado = 'pendiente'
              AND pagado = FALSE
              AND total = $1::numeric(10,2)
            ORDER BY id DESC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
            `,
            [montoStr]
        );

        if (pedidoRes.rows.length === 0) {
            await client.query("ROLLBACK");
            return null;
        }

        const pedidoEncontrado = pedidoRes.rows[0];
        const updateRes = await client.query(
            `
            UPDATE pedidos
            SET estado = 'pagado',
                pagado = TRUE,
                metodo_pago = 'yape'
            WHERE id = $1
            RETURNING id, mesa_id, cliente_nombre, cliente_dni, metodo_pago, pagado, estado, total, notas, creado_en
            `,
            [pedidoEncontrado.id]
        );

        await descontarStockPedido(client, pedidoEncontrado.id);
        await emitirCuponDeBoleta(client, pedidoEncontrado.id);

        await client.query("COMMIT");
        return updateRes.rows[0];
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}
