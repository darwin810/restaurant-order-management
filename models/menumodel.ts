import pool from "../config/db";

export async function obtenerMenu() {
    const resultado = await pool.query(`
        SELECT
            p.id,
            p.nombre,
            p.descripcion,
            p.precio,
            p.imagen_url,
            c.nombre AS categoria
        FROM productos p
        INNER JOIN categorias c
            ON p.categoria_id = c.id
        WHERE p.disponible = TRUE
            AND c.activo = TRUE
        ORDER BY c.nombre, p.nombre
    `);

    return resultado.rows;
}
export async function crearCategoria(nombre: string) {
    const resultado = await pool.query(
        `INSERT INTO categorias (nombre)
         VALUES ($1)
         RETURNING *`,
        [nombre]
    );

    return resultado.rows[0];
}
export async function obtenerCategorias() {
    const resultado = await pool.query(`
        SELECT id, nombre, activo
        FROM categorias
        ORDER BY nombre ASC
    `);

    return resultado.rows;
}
export async function actualizarCategoria(id: number, nombre: string) {
    const resultado = await pool.query(
        `UPDATE categorias
         SET nombre = $1
         WHERE id = $2
         RETURNING *`,
        [nombre, id]
    );

    return resultado.rows[0];
}

export async function cambiarEstadoCategoria(id: number, activo: boolean) {
    const resultado = await pool.query(
        `UPDATE categorias
         SET activo = $1
         WHERE id = $2
         RETURNING *`,
        [activo, id]
    );

    return resultado.rows[0];
}
export interface NuevoProducto {
    categoria_id: number;
    nombre: string;
    descripcion?: string | null;
    precio: number;
    imagen_url?: string | null;
}

export async function crearProducto(datos: NuevoProducto) {
    const resultado = await pool.query(
        `INSERT INTO productos (categoria_id, nombre, descripcion, precio, imagen_url)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
            datos.categoria_id,
            datos.nombre,
            datos.descripcion ?? null,
            datos.precio,
            datos.imagen_url ?? null
        ]
    );

    return resultado.rows[0];
}
export interface ActualizarProducto {
    categoria_id: number;
    nombre: string;
    descripcion?: string | null;
    precio: number;
    imagen_url?: string | null;
}

export async function obtenerProductosAdmin() {
    const resultado = await pool.query(`
        SELECT
            p.id,
            p.categoria_id,
            c.nombre AS categoria,
            p.nombre,
            p.descripcion,
            p.precio,
            p.imagen_url,
            p.disponible,
            p.creado_en
        FROM productos p
        INNER JOIN categorias c
            ON p.categoria_id = c.id
        ORDER BY p.id DESC
    `);

    return resultado.rows;
}

export async function actualizarProducto(id: number, datos: ActualizarProducto) {
    const resultado = await pool.query(
        `UPDATE productos
         SET categoria_id = $1,
             nombre = $2,
             descripcion = $3,
             precio = $4,
             imagen_url = $5
         WHERE id = $6
         RETURNING *`,
        [
            datos.categoria_id,
            datos.nombre,
            datos.descripcion ?? null,
            datos.precio,
            datos.imagen_url ?? null,
            id
        ]
    );

    return resultado.rows[0];
}

export async function cambiarDisponibilidadProducto(id: number, disponible: boolean) {
    const resultado = await pool.query(
        `UPDATE productos
         SET disponible = $1
         WHERE id = $2
         RETURNING *`,
        [disponible, id]
    );

    return resultado.rows[0];
}

export async function actualizarImagenProducto(id: number, imagenUrl: string) {
    const resultado = await pool.query(
        `UPDATE productos
         SET imagen_url = $1
         WHERE id = $2
         RETURNING *`,
        [imagenUrl, id]
    );

    return resultado.rows[0] ?? null;
}
export interface NuevoIngrediente {
    nombre: string;
    es_alergeno?: boolean | null;
}

export async function crearIngrediente(datos: NuevoIngrediente) {
    const resultado = await pool.query(
        "INSERT INTO ingredientes (nombre, es_alergeno) VALUES ($1, $2) RETURNING *",
        [datos.nombre, datos.es_alergeno ?? null]
    );
    return resultado.rows[0];
}

export async function obtenerIngredientes() {
    const resultado = await pool.query("SELECT id, nombre, es_alergeno FROM ingredientes ORDER BY nombre ASC");
    return resultado.rows;
}

export async function asignarIngredienteAProducto(productoId: number, ingredienteId: number) {
    const resultado = await pool.query(
        "INSERT INTO producto_ingredientes (producto_id, ingrediente_id) VALUES ($1, $2) ON CONFLICT (producto_id, ingrediente_id) DO NOTHING RETURNING *",
        [productoId, ingredienteId]
    );
    return resultado.rows[0] ?? { producto_id: productoId, ingrediente_id: ingredienteId, ya_asignado: true };
}

export async function obtenerIngredientesPorProducto(productoId: number) {
    const resultado = await pool.query(
        `SELECT i.id, i.nombre, i.es_alergeno
         FROM producto_ingredientes pi
         INNER JOIN ingredientes i ON pi.ingrediente_id = i.id
         WHERE pi.producto_id = $1
         ORDER BY i.nombre ASC`,
        [productoId]
    );
    return resultado.rows;
}
export async function obtenerMenuCompletoIA() {
    const resultado = await pool.query(`
        SELECT
            p.id,
            c.nombre AS categoria,
            p.nombre,
            p.descripcion,
            p.precio,
            p.imagen_url,
            COALESCE(
                JSON_AGG(
                    JSON_BUILD_OBJECT(
                        'nombre', i.nombre,
                        'es_alergeno', i.es_alergeno
                    )
                    ORDER BY i.nombre ASC
                ) FILTER (WHERE i.id IS NOT NULL),
                '[]'::json
            ) AS ingredientes
        FROM productos p
        INNER JOIN categorias c ON p.categoria_id = c.id
        LEFT JOIN producto_ingredientes pi ON p.id = pi.producto_id
        LEFT JOIN ingredientes i ON pi.ingrediente_id = i.id
        WHERE p.disponible = TRUE AND c.activo = TRUE
        GROUP BY p.id, c.nombre, p.nombre, p.descripcion, p.precio, p.imagen_url
        ORDER BY c.nombre ASC, p.nombre ASC
    `);
    return resultado.rows;
}