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

export interface LlamadaMesero {
    id: number;
    mesa_id: number;
    numero_mesa?: string;
    codigo_qr?: string;
    cliente_nombre: string | null;
    motivo: string;
    estado: "pendiente" | "atendida";
    creado_en: string;
    atendida_en: string | null;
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

export async function crearLlamadaMesero(
    mesaId: number,
    clienteNombre?: string | null,
    motivo?: string | null
): Promise<LlamadaMesero> {
    const motivoLimpio =
        typeof motivo === "string" && motivo.trim()
            ? motivo.trim().slice(0, 160)
            : "Solicita asistencia en mesa";
    const nombreLimpio =
        typeof clienteNombre === "string" && clienteNombre.trim()
            ? clienteNombre.trim().slice(0, 100)
            : null;

    // Evitar spam si ya existe una llamada pendiente de esta mesa en los últimos 30 segundos
    const reciente = await pool.query(
        `
        SELECT l.id, l.mesa_id, m.numero_mesa, m.codigo_qr, l.cliente_nombre, l.motivo, l.estado, l.creado_en, l.atendida_en
        FROM llamadas_mesero l
        INNER JOIN mesas m ON m.id = l.mesa_id
        WHERE l.mesa_id = $1
          AND l.estado = 'pendiente'
          AND l.creado_en >= NOW() - INTERVAL '30 seconds'
        ORDER BY l.id DESC
        LIMIT 1
        `,
        [mesaId]
    );
    if (reciente.rows.length > 0) {
        return reciente.rows[0];
    }

    const result = await pool.query(
        `
        INSERT INTO llamadas_mesero (mesa_id, cliente_nombre, motivo, estado)
        VALUES ($1, $2, $3, 'pendiente')
        RETURNING id, mesa_id, cliente_nombre, motivo, estado, creado_en, atendida_en
        `,
        [mesaId, nombreLimpio, motivoLimpio]
    );
    return result.rows[0];
}

export async function listarLlamadasPendientes(): Promise<LlamadaMesero[]> {
    const result = await pool.query(`
        SELECT
            l.id,
            l.mesa_id,
            m.numero_mesa,
            m.codigo_qr,
            l.cliente_nombre,
            l.motivo,
            l.estado,
            l.creado_en,
            l.atendida_en
        FROM llamadas_mesero l
        INNER JOIN mesas m ON m.id = l.mesa_id
        WHERE l.estado = 'pendiente'
        ORDER BY l.creado_en ASC
    `);
    return result.rows;
}

export async function atenderLlamadaMesero(llamadaId: number): Promise<LlamadaMesero | null> {
    const result = await pool.query(
        `
        UPDATE llamadas_mesero
        SET estado = 'atendida',
            atendida_en = NOW()
        WHERE id = $1
        RETURNING id, mesa_id, cliente_nombre, motivo, estado, creado_en, atendida_en
        `,
        [llamadaId]
    );
    return result.rows[0] ?? null;
}
