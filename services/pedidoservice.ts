import pool from "../config/db";

export const ESTADOS_PEDIDO_VALIDOS = [
    "pendiente",
    "en_preparacion",
    "listo",
    "entregado",
    "pagado",
    "cancelado",
] as const;

export type EstadoPedido = (typeof ESTADOS_PEDIDO_VALIDOS)[number];

export interface ItemPedidoInput {
    plato_id: number;
    cantidad: number;
    precio_unitario: number;
    observaciones?: string | null;
}

export interface DetallePedidoRow {
    id: number;
    pedido_id: number;
    plato_id: number;
    cantidad: number;
    precio_unitario: string;
    subtotal: string;
    observaciones: string | null;
}

export interface PedidoCreado {
    id: number;
    mesa_id: number;
    estado: string;
    total: string;
    notas: string | null;
    creado_en: string;
    items: DetallePedidoRow[];
}

export class PedidoError extends Error {
    statusCode: number;

    constructor(message: string, statusCode: number) {
        super(message);
        this.name = "PedidoError";
        this.statusCode = statusCode;
    }
}

export async function crearPedido(
    mesaId: number,
    items: ItemPedidoInput[],
    notas?: string | null
): Promise<PedidoCreado> {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const mesaRes = await client.query(
            `SELECT id, activa FROM mesas WHERE id = $1 LIMIT 1`,
            [mesaId]
        );
        if (mesaRes.rows.length === 0) {
            throw new PedidoError("La mesa indicada no existe", 404);
        }
        if (!mesaRes.rows[0].activa) {
            throw new PedidoError("La mesa indicada no está activa", 400);
        }

        const itemsCalculados = items.map((item) => {
            const subtotal = Math.round(item.precio_unitario * item.cantidad * 100) / 100;
            return {
                plato_id: item.plato_id,
                cantidad: item.cantidad,
                precio_unitario: item.precio_unitario,
                subtotal,
                observaciones: item.observaciones ? item.observaciones.trim() || null : null,
            };
        });

        const total =
            Math.round(
                itemsCalculados.reduce((acc, item) => acc + item.subtotal, 0) * 100
            ) / 100;

        const notasLimpias = typeof notas === "string" && notas.trim() ? notas.trim() : null;

        const pedidoRes = await client.query(
            `
            INSERT INTO pedidos (mesa_id, estado, total, notas)
            VALUES ($1, 'pendiente', $2, $3)
            RETURNING id, mesa_id, estado, total, notas, creado_en
            `,
            [mesaId, total.toFixed(2), notasLimpias]
        );
        const pedido = pedidoRes.rows[0];

        const detallesInsertados: DetallePedidoRow[] = [];
        for (const item of itemsCalculados) {
            const detalleRes = await client.query(
                `
                INSERT INTO detalle_pedidos (pedido_id, plato_id, cantidad, precio_unitario, subtotal, observaciones)
                VALUES ($1, $2, $3, $4, $5, $6)
                RETURNING id, pedido_id, plato_id, cantidad, precio_unitario, subtotal, observaciones
                `,
                [
                    pedido.id,
                    item.plato_id,
                    item.cantidad,
                    item.precio_unitario.toFixed(2),
                    item.subtotal.toFixed(2),
                    item.observaciones,
                ]
            );
            detallesInsertados.push(detalleRes.rows[0]);
        }

        await client.query("COMMIT");
        return { ...pedido, items: detallesInsertados };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

export async function listarPedidos(estado?: EstadoPedido) {
    const params: string[] = [];
    const whereClause = estado ? "WHERE p.estado = $1" : "";
    if (estado) {
        params.push(estado);
    }

    const result = await pool.query(
        `
        SELECT
            p.id,
            p.mesa_id,
            m.numero_mesa,
            m.codigo_qr,
            p.estado,
            p.total,
            p.notas,
            p.creado_en,
            COALESCE(
                JSON_AGG(
                    JSON_BUILD_OBJECT(
                        'id', d.id,
                        'pedido_id', d.pedido_id,
                        'plato_id', d.plato_id,
                        'cantidad', d.cantidad,
                        'precio_unitario', d.precio_unitario,
                        'subtotal', d.subtotal,
                        'observaciones', d.observaciones
                    )
                    ORDER BY d.id ASC
                ) FILTER (WHERE d.id IS NOT NULL),
                '[]'::json
            ) AS items
        FROM pedidos p
        INNER JOIN mesas m ON m.id = p.mesa_id
        LEFT JOIN detalle_pedidos d ON d.pedido_id = p.id
        ${whereClause}
        GROUP BY p.id, p.mesa_id, m.numero_mesa, m.codigo_qr, p.estado, p.total, p.notas, p.creado_en
        ORDER BY p.id ASC
        `,
        params
    );
    return result.rows;
}

export async function listarPedidosPorMesa(mesaId: number) {
    const result = await pool.query(
        `
        SELECT
            p.id,
            p.mesa_id,
            p.estado,
            p.total,
            p.notas,
            p.creado_en,
            COALESCE(
                JSON_AGG(
                    JSON_BUILD_OBJECT(
                        'id', d.id,
                        'pedido_id', d.pedido_id,
                        'plato_id', d.plato_id,
                        'cantidad', d.cantidad,
                        'precio_unitario', d.precio_unitario,
                        'subtotal', d.subtotal,
                        'observaciones', d.observaciones
                    )
                    ORDER BY d.id ASC
                ) FILTER (WHERE d.id IS NOT NULL),
                '[]'::json
            ) AS items
        FROM pedidos p
        LEFT JOIN detalle_pedidos d ON d.pedido_id = p.id
        WHERE p.mesa_id = $1
        GROUP BY p.id, p.mesa_id, p.estado, p.total, p.notas, p.creado_en
        ORDER BY p.id DESC
        `,
        [mesaId]
    );
    return result.rows;
}

export async function actualizarEstadoPedido(id: number, estado: EstadoPedido) {
    const result = await pool.query(
        `
        UPDATE pedidos
        SET estado = $1
        WHERE id = $2
        RETURNING id, mesa_id, estado, total, notas, creado_en
        `,
        [estado, id]
    );
    return result.rows[0] ?? null;
}