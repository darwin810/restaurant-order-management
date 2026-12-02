import pool from "../config/db";

export async function obtenerMenu() {
    const resultado = await pool.query(`
        SELECT
            p.id,
            p.nombre,
            p.descripcion,
            p.precio,
            p.imagen_url,
            p.stock,
            c.nombre AS categoria,
            COALESCE(
                JSON_AGG(
                    JSON_BUILD_OBJECT(
                        'id', i.id,
                        'nombre', i.nombre,
                        'es_alergeno', i.es_alergeno
                    )
                    ORDER BY i.nombre ASC
                ) FILTER (WHERE i.id IS NOT NULL),
                '[]'::json
            ) AS ingredientes
        FROM productos p
        INNER JOIN categorias c
            ON p.categoria_id = c.id
        LEFT JOIN producto_ingredientes pi
            ON p.id = pi.producto_id
        LEFT JOIN ingredientes i
            ON pi.ingrediente_id = i.id
        WHERE p.disponible = TRUE
            AND c.activo = TRUE
        GROUP BY p.id, p.nombre, p.descripcion, p.precio, p.imagen_url, p.stock, c.nombre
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
    stock?: number | null;
}

export async function crearProducto(datos: NuevoProducto) {
    const resultado = await pool.query(
        `INSERT INTO productos (categoria_id, nombre, descripcion, precio, imagen_url, stock)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
            datos.categoria_id,
            datos.nombre,
            datos.descripcion ?? null,
            datos.precio,
            datos.imagen_url ?? null,
            datos.stock ?? null
        ]
    );

    return resultado.rows[0];
}
export interface ActualizarProducto {
    categoria_id?: number;
    nombre?: string;
    descripcion?: string | null;
    precio?: number;
    imagen_url?: string | null;
    disponible?: boolean;
    stock?: number | null;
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
            p.stock,
            p.creado_en,
            COALESCE(
                JSON_AGG(
                    JSON_BUILD_OBJECT(
                        'id', i.id,
                        'nombre', i.nombre,
                        'es_alergeno', i.es_alergeno
                    )
                    ORDER BY i.nombre ASC
                ) FILTER (WHERE i.id IS NOT NULL),
                '[]'::json
            ) AS ingredientes
        FROM productos p
        INNER JOIN categorias c
            ON p.categoria_id = c.id
        LEFT JOIN producto_ingredientes pi
            ON p.id = pi.producto_id
        LEFT JOIN ingredientes i
            ON pi.ingrediente_id = i.id
        GROUP BY p.id, p.categoria_id, c.nombre, p.nombre, p.descripcion, p.precio, p.imagen_url, p.disponible, p.stock, p.creado_en
        ORDER BY p.id DESC
    `);

    return resultado.rows;
}

export async function actualizarProducto(id: number, datos: ActualizarProducto) {
    const sets: string[] = [];
    const valores: any[] = [];
    let idx = 1;

    if (datos.categoria_id !== undefined) {
        sets.push(`categoria_id = $${idx++}`);
        valores.push(datos.categoria_id);
    }
    if (datos.nombre !== undefined) {
        sets.push(`nombre = $${idx++}`);
        valores.push(datos.nombre);
    }
    if (datos.descripcion !== undefined) {
        sets.push(`descripcion = $${idx++}`);
        valores.push(datos.descripcion);
    }
    if (datos.precio !== undefined) {
        sets.push(`precio = $${idx++}`);
        valores.push(datos.precio);
    }
    if (datos.imagen_url !== undefined) {
        sets.push(`imagen_url = $${idx++}`);
        valores.push(datos.imagen_url);
    }
    if (datos.disponible !== undefined) {
        sets.push(`disponible = $${idx++}`);
        valores.push(datos.disponible);
    }
    if (datos.stock !== undefined) {
        sets.push(`stock = $${idx++}`);
        valores.push(datos.stock);
    }

    if (sets.length === 0) {
        const actual = await pool.query("SELECT * FROM productos WHERE id = $1", [id]);
        return actual.rows[0] ?? null;
    }

    valores.push(id);
    const resultado = await pool.query(
        `UPDATE productos
         SET ${sets.join(", ")}
         WHERE id = $${idx}
         RETURNING *`,
        valores
    );

    return resultado.rows[0] ?? null;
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

export async function eliminarIngredienteDeProducto(productoId: number, ingredienteId: number) {
    const resultado = await pool.query(
        `DELETE FROM producto_ingredientes
         WHERE producto_id = $1 AND ingrediente_id = $2
         RETURNING *`,
        [productoId, ingredienteId]
    );
    return resultado.rows[0] ?? null;
}

export async function actualizarIngrediente(
    id: number,
    datos: { nombre?: string; es_alergeno?: boolean | null }
) {
    const sets: string[] = [];
    const valores: any[] = [];
    let idx = 1;

    if (datos.nombre !== undefined) {
        sets.push(`nombre = $${idx++}`);
        valores.push(datos.nombre);
    }
    if (datos.es_alergeno !== undefined) {
        sets.push(`es_alergeno = $${idx++}`);
        valores.push(datos.es_alergeno);
    }

    if (sets.length === 0) {
        const actual = await pool.query("SELECT * FROM ingredientes WHERE id = $1", [id]);
        return actual.rows[0] ?? null;
    }

    valores.push(id);
    const resultado = await pool.query(
        `UPDATE ingredientes
         SET ${sets.join(", ")}
         WHERE id = $${idx}
         RETURNING *`,
        valores
    );
    return resultado.rows[0] ?? null;
}

export async function eliminarIngrediente(id: number) {
    await pool.query("DELETE FROM producto_ingredientes WHERE ingrediente_id = $1", [id]);
    const resultado = await pool.query("DELETE FROM ingredientes WHERE id = $1 RETURNING *", [id]);
    return resultado.rows[0] ?? null;
}

export async function asegurarYVincularIngredientes(
    productoId: number,
    lista: { nombre: string; es_alergeno: boolean }[]
) {
    for (const item of lista) {
        const nombreLimpio = item.nombre.trim().slice(0, 100);
        if (!nombreLimpio) continue;

        const existente = await pool.query(
            "SELECT id, es_alergeno FROM ingredientes WHERE LOWER(nombre) = LOWER($1) LIMIT 1",
            [nombreLimpio]
        );

        let ingredienteId: number;
        if (existente.rows.length > 0) {
            ingredienteId = Number(existente.rows[0].id);
            if (existente.rows[0].es_alergeno === null && typeof item.es_alergeno === "boolean") {
                await pool.query("UPDATE ingredientes SET es_alergeno = $1 WHERE id = $2", [
                    item.es_alergeno,
                    ingredienteId,
                ]);
            }
        } else {
            const creado = await pool.query(
                "INSERT INTO ingredientes (nombre, es_alergeno) VALUES ($1, $2) RETURNING id",
                [nombreLimpio, Boolean(item.es_alergeno)]
            );
            ingredienteId = Number(creado.rows[0].id);
        }

        await pool.query(
            `INSERT INTO producto_ingredientes (producto_id, ingrediente_id)
             VALUES ($1, $2)
             ON CONFLICT (producto_id, ingrediente_id) DO NOTHING`,
            [productoId, ingredienteId]
        );
    }

    return await obtenerIngredientesPorProducto(productoId);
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
        WHERE p.disponible = TRUE AND c.activo = TRUE AND (p.stock IS NULL OR p.stock > 0)
        GROUP BY p.id, c.nombre, p.nombre, p.descripcion, p.precio, p.imagen_url
        ORDER BY c.nombre ASC, p.nombre ASC
    `);
    return resultado.rows;
}