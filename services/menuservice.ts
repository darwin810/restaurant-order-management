import {
    obtenerMenu,
    crearCategoria,
    obtenerCategorias,
    actualizarCategoria,
    cambiarEstadoCategoria,
    crearProducto,
    NuevoProducto,
    obtenerProductosAdmin,
    actualizarProducto,
    cambiarDisponibilidadProducto,
    actualizarImagenProducto,
    ActualizarProducto,
    crearIngrediente,
    obtenerIngredientes,
    asignarIngredienteAProducto,
    obtenerIngredientesPorProducto,
    eliminarIngredienteDeProducto,
    actualizarIngrediente,
    eliminarIngrediente,
    asegurarYVincularIngredientes,
    NuevoIngrediente,
    obtenerMenuCompletoIA,
} from "../models/menumodel";

export async function listarMenu() {
    const menu = await obtenerMenu();

    return menu;
}

export async function registrarCategoria(nombre: string) {
    return await crearCategoria(nombre);
}
export async function listarCategorias() {
    return await obtenerCategorias();

}

export async function editarCategoria(id: number, nombre: string) {
    return await actualizarCategoria(id, nombre);
}

export async function actualizarEstadoCategoria(id: number, activo: boolean) {
    return await cambiarEstadoCategoria(id, activo);
}
export async function registrarProducto(datos: NuevoProducto) {
    return await crearProducto(datos);
}

export async function listarProductosAdmin() {
    return await obtenerProductosAdmin();
}

export async function editarProducto(id: number, datos: ActualizarProducto) {
    return await actualizarProducto(id, datos);
}

export async function actualizarDisponibilidadProducto(id: number, disponible: boolean) {
    return await cambiarDisponibilidadProducto(id, disponible);
}

export async function actualizarImagenDeProducto(id: number, imagenUrl: string) {
    return await actualizarImagenProducto(id, imagenUrl);
}
export async function registrarIngrediente(datos: NuevoIngrediente) {
    return await crearIngrediente(datos);
}

export async function listarIngredientes() {
    return await obtenerIngredientes();
}

export async function vincularIngredienteProducto(productoId: number, ingredienteId: number) {
    return await asignarIngredienteAProducto(productoId, ingredienteId);
}

export async function listarIngredientesProducto(productoId: number) {
    return await obtenerIngredientesPorProducto(productoId);
}

export async function desvincularIngredienteProducto(productoId: number, ingredienteId: number) {
    return await eliminarIngredienteDeProducto(productoId, ingredienteId);
}

export async function editarIngrediente(
    id: number,
    datos: { nombre?: string; es_alergeno?: boolean | null }
) {
    return await actualizarIngrediente(id, datos);
}

export async function borrarIngrediente(id: number) {
    return await eliminarIngrediente(id);
}

export async function vincularIngredientesEnLote(
    productoId: number,
    lista: { nombre: string; es_alergeno: boolean }[]
) {
    return await asegurarYVincularIngredientes(productoId, lista);
}

export async function listarMenuCompletoIA() {
    return await obtenerMenuCompletoIA();
}