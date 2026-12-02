import { Request, Response } from "express";
import { subirImagenACloudinary } from "../config/cloudinary";
import {
    listarMenu,
    registrarCategoria,
    listarCategorias,
    editarCategoria,
    actualizarEstadoCategoria,
    registrarProducto,
    listarProductosAdmin,
    editarProducto,
    actualizarDisponibilidadProducto,
    actualizarImagenDeProducto,
    registrarIngrediente,
    listarIngredientes,
    editarIngrediente,
    borrarIngrediente,
    vincularIngredienteProducto,
    desvincularIngredienteProducto,
    vincularIngredientesEnLote,
    listarIngredientesProducto,
    listarMenuCompletoIA,
} from "../services/menuservice";

export async function getMenu(req: Request, res: Response) {
    try {
        const menu = await listarMenu();
        res.status(200).json(menu);
    } catch (error) {
        console.error("Error al obtener el menú:", error);
        res.status(500).json({ mensaje: "Error al obtener el menú" });
    }
}

export async function postCategoria(req: Request, res: Response) {
    try {
        const { nombre } = req.body || {};

        if (!nombre || typeof nombre !== "string" || !nombre.trim()) {
            res.status(400).json({ mensaje: "El nombre de la categoría es obligatorio" });
            return;
        }

        const categoria = await registrarCategoria(nombre.trim());
        res.status(201).json(categoria);
    } catch (error: any) {
        if (error.code === "23505") {
            res.status(409).json({ mensaje: "Ya existe una categoría con ese nombre" });
            return;
        }
        console.error("Error al registrar categoría:", error);
        res.status(500).json({ mensaje: "Error al registrar categoría" });
    }
}

export async function getCategorias(req: Request, res: Response) {
    try {
        const categorias = await listarCategorias();
        res.status(200).json(categorias);
    } catch (error) {
        console.error("Error al obtener las categorías:", error);
        res.status(500).json({ mensaje: "Error al obtener las categorías" });
    }
}

export async function putCategoria(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        const { nombre } = req.body || {};

        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ mensaje: "El ID de la categoría no es válido" });
            return;
        }

        if (!nombre || typeof nombre !== "string" || !nombre.trim()) {
            res.status(400).json({ mensaje: "El nombre de la categoría es obligatorio" });
            return;
        }

        const categoria = await editarCategoria(id, nombre.trim());
        if (!categoria) {
            res.status(404).json({ mensaje: "Categoría no encontrada" });
            return;
        }

        res.status(200).json(categoria);
    } catch (error: any) {
        if (error.code === "23505") {
            res.status(409).json({ mensaje: "Ya existe una categoría con ese nombre" });
            return;
        }
        console.error("Error al actualizar categoría:", error);
        res.status(500).json({ mensaje: "Error al actualizar categoría" });
    }
}

export async function patchCategoria(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        const { nombre, activo } = req.body || {};

        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ mensaje: "El ID de la categoría no es válido" });
            return;
        }

        let categoria = null;
        if (typeof nombre === "string" && nombre.trim()) {
            categoria = await editarCategoria(id, nombre.trim());
            if (!categoria) {
                res.status(404).json({ mensaje: "Categoría no encontrada" });
                return;
            }
        }
        if (typeof activo === "boolean") {
            categoria = await actualizarEstadoCategoria(id, activo);
            if (!categoria) {
                res.status(404).json({ mensaje: "Categoría no encontrada" });
                return;
            }
        }

        if (!categoria) {
            res.status(400).json({ mensaje: "Debes enviar 'nombre' o 'activo' para actualizar" });
            return;
        }

        res.status(200).json(categoria);
    } catch (error: any) {
        if (error.code === "23505") {
            res.status(409).json({ mensaje: "Ya existe una categoría con ese nombre" });
            return;
        }
        console.error("Error al actualizar categoría (PATCH):", error);
        res.status(500).json({ mensaje: "Error al actualizar categoría" });
    }
}

export async function patchEstadoCategoria(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        const { activo } = req.body || {};

        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ mensaje: "El ID de la categoría no es válido" });
            return;
        }

        if (typeof activo !== "boolean") {
            res.status(400).json({ mensaje: "El campo 'activo' debe ser booleano (true o false)" });
            return;
        }

        const categoria = await actualizarEstadoCategoria(id, activo);
        if (!categoria) {
            res.status(404).json({ mensaje: "Categoría no encontrada" });
            return;
        }

        res.status(200).json(categoria);
    } catch (error) {
        console.error("Error al cambiar estado de categoría:", error);
        res.status(500).json({ mensaje: "Error al cambiar estado de categoría" });
    }
}

export async function postProducto(req: Request, res: Response) {
    try {
        const { categoria_id, nombre, descripcion, precio, imagen_url, stock } = req.body || {};

        const categoriaIdNum = Number(categoria_id);
        if (!Number.isInteger(categoriaIdNum) || categoriaIdNum <= 0) {
            res.status(400).json({ mensaje: "El 'categoria_id' debe ser un número entero válido" });
            return;
        }

        if (!nombre || typeof nombre !== "string" || !nombre.trim()) {
            res.status(400).json({ mensaje: "El nombre del producto es obligatorio" });
            return;
        }

        const precioNum = Number(precio);
        if (precio === undefined || precio === null || Number.isNaN(precioNum) || precioNum < 0) {
            res.status(400).json({ mensaje: "El precio debe ser un número mayor o igual a 0" });
            return;
        }

        if (descripcion !== undefined && descripcion !== null && typeof descripcion !== "string") {
            res.status(400).json({ mensaje: "La descripción debe ser texto" });
            return;
        }

        if (imagen_url !== undefined && imagen_url !== null && typeof imagen_url !== "string") {
            res.status(400).json({ mensaje: "La imagen_url debe ser texto" });
            return;
        }

        let stockNum: number | null = null;
        if (stock !== undefined && stock !== null && stock !== "") {
            const parsed = Number(stock);
            if (!Number.isInteger(parsed) || parsed < 0) {
                res.status(400).json({ mensaje: "El stock debe ser un número entero mayor o igual a 0" });
                return;
            }
            stockNum = parsed;
        }

        const producto = await registrarProducto({
            categoria_id: categoriaIdNum,
            nombre: nombre.trim(),
            descripcion: descripcion ? descripcion.trim() : null,
            precio: precioNum,
            imagen_url: imagen_url ? imagen_url.trim() : null,
            stock: stockNum,
        });

        res.status(201).json(producto);
    } catch (error: any) {
        if (error.code === "23503") {
            res.status(400).json({ mensaje: "La categoría indicada no existe" });
            return;
        }
        console.error("Error al registrar producto:", error);
        res.status(500).json({ mensaje: "Error al registrar producto" });
    }
}

export async function getProductosAdmin(req: Request, res: Response) {
    try {
        const productos = await listarProductosAdmin();
        res.status(200).json(productos);
    } catch (error) {
        console.error("Error al obtener productos de administración:", error);
        res.status(500).json({ mensaje: "Error al obtener productos" });
    }
}

export async function putProducto(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        const { categoria_id, nombre, descripcion, precio, imagen_url, disponible } =
            req.body || {};

        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ mensaje: "El ID del producto no es válido" });
            return;
        }

        const categoriaIdNum = Number(categoria_id);
        if (!Number.isInteger(categoriaIdNum) || categoriaIdNum <= 0) {
            res.status(400).json({ mensaje: "El 'categoria_id' debe ser un número entero válido" });
            return;
        }

        if (!nombre || typeof nombre !== "string" || !nombre.trim()) {
            res.status(400).json({ mensaje: "El nombre del producto es obligatorio" });
            return;
        }

        if (nombre.trim().length > 150) {
            res.status(400).json({ mensaje: "El nombre del producto no puede superar los 150 caracteres" });
            return;
        }

        const precioNum = Number(precio);
        if (precio === undefined || precio === null || Number.isNaN(precioNum) || precioNum < 0) {
            res.status(400).json({ mensaje: "El precio debe ser un número mayor o igual a 0" });
            return;
        }

        if (descripcion !== undefined && descripcion !== null && typeof descripcion !== "string") {
            res.status(400).json({ mensaje: "La descripción debe ser texto" });
            return;
        }

        if (imagen_url !== undefined && imagen_url !== null && typeof imagen_url !== "string") {
            res.status(400).json({ mensaje: "La imagen_url debe ser texto" });
            return;
        }

        const producto = await editarProducto(id, {
            categoria_id: categoriaIdNum,
            nombre: nombre.trim(),
            descripcion: descripcion === undefined ? undefined : descripcion ? descripcion.trim() : null,
            precio: precioNum,
            imagen_url: imagen_url === undefined ? undefined : imagen_url ? imagen_url.trim() : null,
            disponible: typeof disponible === "boolean" ? disponible : undefined,
        });

        if (!producto) {
            res.status(404).json({ mensaje: "Producto no encontrado" });
            return;
        }

        res.status(200).json(producto);
    } catch (error: any) {
        if (error.code === "23503") {
            res.status(400).json({ mensaje: "La categoría indicada no existe" });
            return;
        }
        console.error("Error al actualizar producto:", error);
        res.status(500).json({ mensaje: "Error al actualizar producto" });
    }
}

export async function patchProducto(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        const { categoria_id, nombre, descripcion, precio, imagen_url, disponible, stock } =
            req.body || {};

        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ mensaje: "El ID del producto no es válido" });
            return;
        }

        const datos: any = {};

        if (categoria_id !== undefined) {
            const categoriaIdNum = Number(categoria_id);
            if (!Number.isInteger(categoriaIdNum) || categoriaIdNum <= 0) {
                res.status(400).json({ mensaje: "El 'categoria_id' debe ser un número entero válido" });
                return;
            }
            datos.categoria_id = categoriaIdNum;
        }

        if (nombre !== undefined) {
            if (typeof nombre !== "string" || !nombre.trim()) {
                res.status(400).json({ mensaje: "El nombre del producto no puede estar vacío" });
                return;
            }
            if (nombre.trim().length > 150) {
                res.status(400).json({ mensaje: "El nombre no puede superar los 150 caracteres" });
                return;
            }
            datos.nombre = nombre.trim();
        }

        if (descripcion !== undefined) {
            if (descripcion !== null && typeof descripcion !== "string") {
                res.status(400).json({ mensaje: "La descripción debe ser texto" });
                return;
            }
            datos.descripcion = descripcion ? descripcion.trim() : null;
        }

        if (precio !== undefined) {
            const precioNum = Number(precio);
            if (precio === null || Number.isNaN(precioNum) || precioNum < 0) {
                res.status(400).json({ mensaje: "El precio debe ser un número mayor o igual a 0" });
                return;
            }
            datos.precio = precioNum;
        }

        if (imagen_url !== undefined) {
            if (imagen_url !== null && typeof imagen_url !== "string") {
                res.status(400).json({ mensaje: "La imagen_url debe ser texto" });
                return;
            }
            datos.imagen_url = imagen_url ? imagen_url.trim() : null;
        }

        if (disponible !== undefined) {
            if (typeof disponible !== "boolean") {
                res.status(400).json({ mensaje: "El campo 'disponible' debe ser booleano" });
                return;
            }
            datos.disponible = disponible;
        }

        if (stock !== undefined) {
            if (stock === null || stock === "") {
                datos.stock = null;
            } else {
                const stockNum = Number(stock);
                if (!Number.isInteger(stockNum) || stockNum < 0) {
                    res.status(400).json({
                        mensaje: "El stock debe ser un número entero mayor o igual a 0 o vacío (ilimitado)",
                    });
                    return;
                }
                datos.stock = stockNum;
            }
        }

        const producto = await editarProducto(id, datos);
        if (!producto) {
            res.status(404).json({ mensaje: "Producto no encontrado" });
            return;
        }

        res.status(200).json(producto);
    } catch (error: any) {
        if (error.code === "23503") {
            res.status(400).json({ mensaje: "La categoría indicada no existe" });
            return;
        }
        console.error("Error al editar producto (PATCH):", error);
        res.status(500).json({ mensaje: "Error al actualizar producto" });
    }
}

export async function patchDisponibilidadProducto(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        const { disponible } = req.body || {};

        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ mensaje: "El ID del producto no es válido" });
            return;
        }

        if (typeof disponible !== "boolean") {
            res.status(400).json({ mensaje: "El campo 'disponible' debe ser booleano (true o false)" });
            return;
        }

        const producto = await actualizarDisponibilidadProducto(id, disponible);
        if (!producto) {
            res.status(404).json({ mensaje: "Producto no encontrado" });
            return;
        }

        res.status(200).json(producto);
    } catch (error) {
        console.error("Error al actualizar disponibilidad del producto:", error);
        res.status(500).json({ mensaje: "Error al actualizar disponibilidad del producto" });
    }
}

export async function postIngrediente(req: Request, res: Response) {
    try {
        const { nombre, es_alergeno } = req.body || {};

        if (!nombre || typeof nombre !== "string" || !nombre.trim()) {
            res.status(400).json({ mensaje: "El nombre del ingrediente es obligatorio" });
            return;
        }

        if (nombre.trim().length > 100) {
            res.status(400).json({ mensaje: "El nombre del ingrediente no puede superar los 100 caracteres" });
            return;
        }

        if (es_alergeno !== undefined && es_alergeno !== null && typeof es_alergeno !== "boolean") {
            res.status(400).json({ mensaje: "El campo 'es_alergeno' debe ser booleano (true, false) o null" });
            return;
        }

        const ingrediente = await registrarIngrediente({
            nombre: nombre.trim(),
            es_alergeno: es_alergeno ?? false,
        });

        res.status(201).json(ingrediente);
    } catch (error: any) {
        if (error.code === "23505") {
            res.status(409).json({ mensaje: "Ya existe un ingrediente con ese nombre" });
            return;
        }
        console.error("Error al registrar ingrediente:", error);
        res.status(500).json({ mensaje: "Error al registrar ingrediente" });
    }
}

export async function getIngredientes(req: Request, res: Response) {
    try {
        const ingredientes = await listarIngredientes();
        res.status(200).json(ingredientes);
    } catch (error) {
        console.error("Error al obtener ingredientes:", error);
        res.status(500).json({ mensaje: "Error al obtener ingredientes" });
    }
}

export async function patchIngrediente(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        const { nombre, es_alergeno } = req.body || {};

        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ mensaje: "El ID del ingrediente no es válido" });
            return;
        }

        const datos: { nombre?: string; es_alergeno?: boolean | null } = {};
        if (nombre !== undefined) {
            if (typeof nombre !== "string" || !nombre.trim()) {
                res.status(400).json({ mensaje: "El nombre no puede estar vacío" });
                return;
            }
            datos.nombre = nombre.trim().slice(0, 100);
        }
        if (es_alergeno !== undefined) {
            if (es_alergeno !== null && typeof es_alergeno !== "boolean") {
                res.status(400).json({ mensaje: "El campo 'es_alergeno' debe ser booleano o null" });
                return;
            }
            datos.es_alergeno = es_alergeno;
        }

        const actualizado = await editarIngrediente(id, datos);
        if (!actualizado) {
            res.status(404).json({ mensaje: "Ingrediente no encontrado" });
            return;
        }

        res.status(200).json(actualizado);
    } catch (error: any) {
        if (error.code === "23505") {
            res.status(409).json({ mensaje: "Ya existe un ingrediente con ese nombre" });
            return;
        }
        console.error("Error al actualizar ingrediente:", error);
        res.status(500).json({ mensaje: "Error al actualizar ingrediente" });
    }
}

export async function deleteIngrediente(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ mensaje: "El ID del ingrediente no es válido" });
            return;
        }

        const eliminado = await borrarIngrediente(id);
        if (!eliminado) {
            res.status(404).json({ mensaje: "Ingrediente no encontrado" });
            return;
        }

        res.status(200).json({ eliminado: true, ingrediente: eliminado });
    } catch (error) {
        console.error("Error al eliminar ingrediente:", error);
        res.status(500).json({ mensaje: "Error al eliminar ingrediente" });
    }
}

export async function postProductoIngrediente(req: Request, res: Response) {
    try {
        const productoId = Number(req.params.id);
        const { ingrediente_id } = req.body || {};
        const ingredienteId = Number(ingrediente_id);

        if (!Number.isInteger(productoId) || productoId <= 0) {
            res.status(400).json({ mensaje: "El ID del producto no es válido" });
            return;
        }

        if (!Number.isInteger(ingredienteId) || ingredienteId <= 0) {
            res.status(400).json({ mensaje: "El 'ingrediente_id' debe ser un número entero válido" });
            return;
        }

        const vinculo = await vincularIngredienteProducto(productoId, ingredienteId);
        res.status(201).json(vinculo);
    } catch (error: any) {
        if (error.code === "23503") {
            res.status(400).json({ mensaje: "El producto o el ingrediente indicado no existe" });
            return;
        }
        console.error("Error al asignar ingrediente al producto:", error);
        res.status(500).json({ mensaje: "Error al asignar ingrediente al producto" });
    }
}

export async function postProductoIngredientesBatch(req: Request, res: Response) {
    try {
        const productoId = Number(req.params.id);
        const { ingredientes } = req.body || {};

        if (!Number.isInteger(productoId) || productoId <= 0) {
            res.status(400).json({ mensaje: "El ID del producto no es válido" });
            return;
        }

        if (!Array.isArray(ingredientes) || ingredientes.length === 0) {
            res.status(400).json({ mensaje: "Debes enviar una lista no vacía de ingredientes" });
            return;
        }

        const listaValida = ingredientes
            .filter((i: any) => i && typeof i.nombre === "string" && i.nombre.trim())
            .map((i: any) => ({
                nombre: i.nombre.trim().slice(0, 100),
                es_alergeno: Boolean(i.es_alergeno),
            }));

        if (listaValida.length === 0) {
            res.status(400).json({ mensaje: "No hay ingredientes válidos en la lista" });
            return;
        }

        const resultado = await vincularIngredientesEnLote(productoId, listaValida);
        res.status(200).json(resultado);
    } catch (error: any) {
        if (error.code === "23503") {
            res.status(400).json({ mensaje: "El producto indicado no existe" });
            return;
        }
        console.error("Error al asignar ingredientes en lote:", error);
        res.status(500).json({ mensaje: "Error al asignar ingredientes al producto" });
    }
}

export async function deleteProductoIngrediente(req: Request, res: Response) {
    try {
        const productoId = Number(req.params.id);
        const ingredienteId = Number(req.params.ingredienteId);

        if (!Number.isInteger(productoId) || productoId <= 0) {
            res.status(400).json({ mensaje: "El ID del producto no es válido" });
            return;
        }

        if (!Number.isInteger(ingredienteId) || ingredienteId <= 0) {
            res.status(400).json({ mensaje: "El ID del ingrediente no es válido" });
            return;
        }

        await desvincularIngredienteProducto(productoId, ingredienteId);
        res.status(200).json({ eliminado: true, producto_id: productoId, ingrediente_id: ingredienteId });
    } catch (error) {
        console.error("Error al quitar ingrediente del producto:", error);
        res.status(500).json({ mensaje: "Error al quitar ingrediente del producto" });
    }
}

export async function getProductoIngredientes(req: Request, res: Response) {
    try {
        const productoId = Number(req.params.id);

        if (!Number.isInteger(productoId) || productoId <= 0) {
            res.status(400).json({ mensaje: "El ID del producto no es válido" });
            return;
        }

        const ingredientes = await listarIngredientesProducto(productoId);
        res.status(200).json(ingredientes);
    } catch (error) {
        console.error("Error al obtener ingredientes del producto:", error);
        res.status(500).json({ mensaje: "Error al obtener ingredientes del producto" });
    }
}

export async function getMenuIA(req: Request, res: Response) {
    try {
        const menuIA = await listarMenuCompletoIA();
        res.status(200).json(menuIA);
    } catch (error) {
        console.error("Error al obtener menú para IA:", error);
        res.status(500).json({ mensaje: "Error al obtener menú para IA" });
    }
}

export async function postSubirImagenMenu(req: Request, res: Response) {
    try {
        if (!req.file) {
            res.status(400).json({ error: "Debes adjuntar un archivo de imagen en el campo 'imagen'" });
            return;
        }

        const resultado = await subirImagenACloudinary(req.file.buffer);
        res.status(201).json(resultado);
    } catch (error) {
        console.error("Error al subir imagen a Cloudinary:", error);
        res.status(500).json({ error: "Error al subir la imagen a Cloudinary" });
    }
}

export async function patchImagenProducto(req: Request, res: Response) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ error: "El ID del producto no es válido" });
            return;
        }

        let imagenUrl = "";
        if (req.file) {
            const subido = await subirImagenACloudinary(req.file.buffer);
            imagenUrl = subido.imagen_url;
        } else if (typeof req.body?.imagen_url === "string" && req.body.imagen_url.trim()) {
            imagenUrl = req.body.imagen_url.trim();
        } else {
            res.status(400).json({
                error: "Debes enviar un archivo en el campo 'imagen' o una 'imagen_url' válida",
            });
            return;
        }

        const producto = await actualizarImagenDeProducto(id, imagenUrl);
        if (!producto) {
            res.status(404).json({ error: "Producto no encontrado" });
            return;
        }

        res.status(200).json(producto);
    } catch (error) {
        console.error("Error al actualizar imagen del producto:", error);
        res.status(500).json({ error: "Error al actualizar la imagen del producto" });
    }
}
