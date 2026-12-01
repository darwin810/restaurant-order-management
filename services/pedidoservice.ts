import pool from "../config/db";

export interface ItemPedidoInput {
    plato_id: number;
    cantidad: number;
    precio_unitario: number;
    observaciones?: string;
}
export async function crearPedido(
    mesaId: number,
    items: ItemPedidoInput[],
    notas?: string
) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        let total = 0;
        for (const item of items) {
            total += Number(item.precio_unitario) * Number(item.cantidad);
        }

        const pedidoRes = await client.query(
            `
            INSERT INTO pedidos (mesa_id, estado, total, notas)
            VALUES ($1, 'pendiente', $2, $3)
            RETURNING id, mesa_id, estado, total, notas, creado_en
            `,
            [mesaId, total.toFixed(2), notas?.trim() || null]
        );
        const pedido = pedidoRes.rows[0];

        for (const item of items) {
            const subtotal = Number(item.precio_unitario) * Number(item.cantidad);
            await client.query(
                `
                INSERT INTO detalle_pedidos (pedido_id, plato_id, cantidad, precio_unitario, subtotal, observaciones)
                VALUES ($1, $2, $3, $4, $5, $6)
                `,
                [
                    pedido.id,
                    item.plato_id,
                    item.cantidad,
                    Number(item.precio_unitario).toFixed(2),
                    subtotal.toFixed(2),
                    item.observaciones?.trim() || null,
                ]
            );
        }

        await client.query("COMMIT");
        return { ...pedido, items };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}
export async function listarPedidosPorMesa(mesaId: number) {
    const result = await pool.query(
        `
        SELECT id, mesa_id, estado, total, notas, creado_en
        FROM pedidos
        WHERE mesa_id = $1
        ORDER BY id DESC
        `,
        [mesaId]
    );
    return result.rows;
}