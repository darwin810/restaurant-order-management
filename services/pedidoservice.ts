import pool from "../config/db";
import { descontarStockPedido, emitirCuponDeBoleta } from "./cuponservice";

export const ESTADOS_PEDIDO_VALIDOS = [
    "pendiente",
    "pendiente_caja",
    "en_preparacion",
    "listo",
    "entregado",
    "pagado",
    "cancelado",
] as const;

export type EstadoPedido = (typeof ESTADOS_PEDIDO_VALIDOS)[number];

export const METODOS_PAGO_VALIDOS = ["yape", "efectivo"] as const;
export type MetodoPago = (typeof METODOS_PAGO_VALIDOS)[number];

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
    cliente_nombre: string | null;
    cliente_dni: string | null;
    sesion_id: string | null;
    metodo_pago: MetodoPago;
    pagado: boolean;
    estado: EstadoPedido;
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
    notas?: string | null,
    clienteNombre?: string | null,
    clienteDni?: string | null,
    metodoPago: MetodoPago = "yape",
    sesionId?: string | null,
    cuponCodigo?: string | null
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

        // 1. Validar stock real y obtener precios reales de BD para cada plato
        const cantidadesPorPlato = new Map<number, number>();
        for (const item of items) {
            cantidadesPorPlato.set(
                item.plato_id,
                (cantidadesPorPlato.get(item.plato_id) || 0) + item.cantidad
            );
        }

        const platoIds = Array.from(cantidadesPorPlato.keys());
        const prodRes = await client.query(
            `SELECT id, nombre, precio, disponible, stock FROM productos WHERE id = ANY($1::int[])`,
            [platoIds]
        );
        const mapaProd = new Map<number, any>();
        for (const row of prodRes.rows) {
            mapaProd.set(Number(row.id), row);
        }

        for (const [pid, cantPedida] of cantidadesPorPlato.entries()) {
            const prod = mapaProd.get(pid);
            if (!prod) {
                throw new PedidoError(`El plato #${pid} no existe`, 400);
            }
            if (!prod.disponible) {
                throw new PedidoError(`El plato "${prod.nombre}" no está disponible en este momento`, 400);
            }
            if (prod.stock !== null && prod.stock !== undefined) {
                const stockDisp = Number(prod.stock);
                if (stockDisp <= 0) {
                    throw new PedidoError(`Lo sentimos, "${prod.nombre}" está agotado hoy.`, 400);
                }
                if (cantPedida > stockDisp) {
                    throw new PedidoError(
                        `Stock insuficiente para "${prod.nombre}" (quedan solo ${stockDisp} disponibles).`,
                        400
                    );
                }
            }
        }

        // 2. Validar y canjear cupón real en base de datos (atómico con FOR UPDATE)
        let factorDescuento = 1;
        let notaCuponAplicado = "";
        const codigoCuponLimpio =
            typeof cuponCodigo === "string" && cuponCodigo.trim()
                ? cuponCodigo.trim().toUpperCase()
                : "";

        if (codigoCuponLimpio) {
            const cuponRes = await client.query(
                `
                SELECT id, codigo, porcentaje, usos_maximos, usos_actuales, activo, expira_en
                FROM cupones
                WHERE UPPER(codigo) = $1
                LIMIT 1
                FOR UPDATE
                `,
                [codigoCuponLimpio]
            );
            if (cuponRes.rows.length === 0) {
                throw new PedidoError("El código de cupón ingresado no existe.", 400);
            }
            const cupon = cuponRes.rows[0];
            if (!cupon.activo || cupon.usos_actuales >= cupon.usos_maximos) {
                throw new PedidoError("Este cupón ya fue utilizado o no está disponible.", 400);
            }
            if (cupon.expira_en && new Date(cupon.expira_en).getTime() < Date.now()) {
                throw new PedidoError("Este cupón ha expirado.", 400);
            }

            factorDescuento = (100 - Number(cupon.porcentaje)) / 100;
            const nuevosUsos = Number(cupon.usos_actuales) + 1;
            const sigueActivo = nuevosUsos < Number(cupon.usos_maximos);

            await client.query(
                `
                UPDATE cupones
                SET usos_actuales = $1,
                    activo = $2
                WHERE id = $3
                `,
                [nuevosUsos, sigueActivo, cupon.id]
            );
            notaCuponAplicado = `Cupón ${cupon.codigo} aplicado (-${cupon.porcentaje}%)`;
        }

        const itemsCalculados = items.map((item) => {
            const prod = mapaProd.get(item.plato_id);
            const precioBase = prod ? Number(prod.precio) : item.precio_unitario;
            const precioFinal = Math.round(precioBase * factorDescuento * 100) / 100;
            const subtotal = Math.round(precioFinal * item.cantidad * 100) / 100;
            return {
                plato_id: item.plato_id,
                cantidad: item.cantidad,
                precio_unitario: precioFinal,
                subtotal,
                observaciones: item.observaciones ? item.observaciones.trim() || null : null,
            };
        });

        const total =
            Math.round(
                itemsCalculados.reduce((acc, item) => acc + item.subtotal, 0) * 100
            ) / 100;

        const notaBase = typeof notas === "string" && notas.trim() ? notas.trim() : "";
        const notasLimpias =
            [notaBase, notaCuponAplicado].filter(Boolean).join(" | ") || null;
        const nombreLimpio =
            typeof clienteNombre === "string" && clienteNombre.trim()
                ? clienteNombre.trim()
                : null;
        const dniLimpio =
            typeof clienteDni === "string" && clienteDni.trim()
                ? clienteDni.trim()
                : null;
        const sesionLimpia =
            typeof sesionId === "string" && sesionId.trim()
                ? sesionId.trim().slice(0, 64)
                : null;

        const estadoInicial: EstadoPedido =
            metodoPago === "efectivo" ? "pendiente_caja" : "pendiente";

        const pedidoRes = await client.query(
            `
            INSERT INTO pedidos (mesa_id, cliente_nombre, cliente_dni, sesion_id, metodo_pago, pagado, estado, total, notas)
            VALUES ($1, $2, $3, $4, $5, FALSE, $6, $7, $8)
            RETURNING id, mesa_id, cliente_nombre, cliente_dni, sesion_id, metodo_pago, pagado, estado, total, notas, creado_en
            `,
            [
                mesaId,
                nombreLimpio,
                dniLimpio,
                sesionLimpia,
                metodoPago,
                estadoInicial,
                total.toFixed(2),
                notasLimpias,
            ]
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

        // Marcar la mesa automáticamente como 'ocupada' y vincular la sesión activa del cliente
        await client.query(
            `
            UPDATE mesas
            SET estado = 'ocupada',
                sesion_activa = COALESCE(sesion_activa, $2)
            WHERE id = $1
            `,
            [mesaId, sesionLimpia]
        );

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
            p.cliente_nombre,
            p.cliente_dni,
            p.metodo_pago,
            p.pagado,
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
        GROUP BY p.id, p.mesa_id, p.cliente_nombre, p.cliente_dni, p.metodo_pago, p.pagado, m.numero_mesa, m.codigo_qr, p.estado, p.total, p.notas, p.creado_en
        ORDER BY p.id ASC
        `,
        params
    );
    return result.rows;
}

export async function listarPedidosPorMesa(
    mesaId: number,
    filtros?: { sesionId?: string; dni?: string }
) {
    const condiciones: string[] = ["p.mesa_id = $1"];
    const params: (number | string)[] = [mesaId];

    if (filtros?.sesionId) {
        params.push(filtros.sesionId);
        condiciones.push(`p.sesion_id = $${params.length}`);
    } else if (filtros?.dni) {
        params.push(filtros.dni);
        condiciones.push(`p.cliente_dni = $${params.length}`);
    }

    const result = await pool.query(
        `
        SELECT
            p.id,
            p.mesa_id,
            p.cliente_nombre,
            p.cliente_dni,
            p.sesion_id,
            p.metodo_pago,
            p.pagado,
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
        WHERE ${condiciones.join(" AND ")}
        GROUP BY p.id, p.mesa_id, p.cliente_nombre, p.cliente_dni, p.sesion_id, p.metodo_pago, p.pagado, p.estado, p.total, p.notas, p.creado_en
        ORDER BY p.id DESC
        `,
        params
    );
    return result.rows;
}

const TRANSICIONES_PERMITIDAS: Record<EstadoPedido, readonly EstadoPedido[]> = {
    pendiente: ["pagado", "cancelado"],
    pendiente_caja: ["pagado", "cancelado"],
    pagado: ["en_preparacion", "listo", "entregado", "cancelado"],
    en_preparacion: ["listo", "entregado", "cancelado"],
    listo: ["entregado", "cancelado"],
    entregado: [],
    cancelado: [],
};

export async function actualizarEstadoPedido(id: number, estado: EstadoPedido) {
    const actualRes = await pool.query(
        `SELECT id, estado, pagado FROM pedidos WHERE id = $1 LIMIT 1`,
        [id]
    );
    if (actualRes.rows.length === 0) {
        return null;
    }

    const estadoActual = actualRes.rows[0].estado as EstadoPedido;
    if (estadoActual === estado) {
        const mismoRes = await pool.query(
            `SELECT id, mesa_id, cliente_nombre, cliente_dni, metodo_pago, pagado, estado, total, notas, creado_en FROM pedidos WHERE id = $1`,
            [id]
        );
        return mismoRes.rows[0] ?? null;
    }

    const permitidos = TRANSICIONES_PERMITIDAS[estadoActual] || [];
    if (!permitidos.includes(estado)) {
        if (
            (estadoActual === "pendiente" || estadoActual === "pendiente_caja") &&
            (estado === "en_preparacion" || estado === "listo" || estado === "entregado")
        ) {
            throw new PedidoError(
                "El pedido está pendiente de pago. Debe confirmarse por Yape o en caja antes de pasar a cocina.",
                400
            );
        }
        throw new PedidoError(
            `No se puede cambiar un pedido de "${estadoActual}" a "${estado}".`,
            400
        );
    }

    const yaEstabaPagado = Boolean(actualRes.rows[0].pagado);
    const marcarPagado = estado === "pagado" || yaEstabaPagado;
    const recienPagado = estado === "pagado" && !yaEstabaPagado;

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const result = await client.query(
            `
            UPDATE pedidos
            SET estado = $1,
                pagado = $2
            WHERE id = $3
            RETURNING id, mesa_id, cliente_nombre, cliente_dni, metodo_pago, pagado, estado, total, notas, creado_en
            `,
            [estado, marcarPagado, id]
        );

        if (recienPagado) {
            await descontarStockPedido(client, id);
            await emitirCuponDeBoleta(client, id);
        }

        await client.query("COMMIT");
        return result.rows[0] ?? null;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}
