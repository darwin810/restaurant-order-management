const API_BASE = "/api";

async function parseResponse(res) {
    const contentType = res.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
        ? await res.json()
        : await res.text();

    if (!res.ok) {
        const message =
            (typeof data === "object" && data !== null && (data.error || data.mensaje)) ||
            (typeof data === "string" && data) ||
            `Error HTTP ${res.status}`;
        throw new Error(message);
    }
    return data;
}

// Menú público y administración de carta
export async function obtenerMenu() {
    const res = await fetch(`${API_BASE}/menu`);
    return parseResponse(res);
}

export async function obtenerProductosAdmin() {
    const res = await fetch(`${API_BASE}/menu/productos`);
    return parseResponse(res);
}

export async function crearProducto(payload) {
    const res = await fetch(`${API_BASE}/menu/productos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    return parseResponse(res);
}

export async function actualizarDisponibilidadProducto(id, disponible) {
    const res = await fetch(`${API_BASE}/menu/productos/${id}/estado`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disponible }),
    });
    return parseResponse(res);
}

export async function actualizarProducto(id, payload) {
    const res = await fetch(`${API_BASE}/menu/productos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    return parseResponse(res);
}

export async function subirImagenProducto(productoId, archivo) {
    const formData = new FormData();
    formData.append("imagen", archivo);
    const res = await fetch(`${API_BASE}/menu/productos/${productoId}/imagen`, {
        method: "PATCH",
        body: formData,
    });
    return parseResponse(res);
}

export async function obtenerCategorias() {
    const res = await fetch(`${API_BASE}/menu/categorias`);
    return parseResponse(res);
}

export async function crearCategoria(nombre) {
    const res = await fetch(`${API_BASE}/menu`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre }),
    });
    return parseResponse(res);
}

export async function actualizarCategoria(id, nombre) {
    const res = await fetch(`${API_BASE}/menu/categorias/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre }),
    });
    return parseResponse(res);
}

export async function actualizarEstadoCategoria(id, activo) {
    const res = await fetch(`${API_BASE}/menu/categorias/${id}/estado`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activo }),
    });
    return parseResponse(res);
}

// Ingredientes y alérgenos
export async function obtenerIngredientes() {
    const res = await fetch(`${API_BASE}/menu/ingredientes`);
    return parseResponse(res);
}

export async function crearIngrediente(payload) {
    const res = await fetch(`${API_BASE}/menu/ingredientes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    return parseResponse(res);
}

export async function actualizarIngrediente(id, payload) {
    const res = await fetch(`${API_BASE}/menu/ingredientes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    return parseResponse(res);
}

export async function eliminarIngrediente(id) {
    const res = await fetch(`${API_BASE}/menu/ingredientes/${id}`, {
        method: "DELETE",
    });
    return parseResponse(res);
}

export async function asignarIngredienteProducto(productoId, ingredienteId) {
    const res = await fetch(`${API_BASE}/menu/productos/${productoId}/ingredientes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingrediente_id: ingredienteId }),
    });
    return parseResponse(res);
}

export async function asignarIngredientesLote(productoId, ingredientes) {
    const res = await fetch(`${API_BASE}/menu/productos/${productoId}/ingredientes/lote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingredientes }),
    });
    return parseResponse(res);
}

export async function quitarIngredienteProducto(productoId, ingredienteId) {
    const res = await fetch(
        `${API_BASE}/menu/productos/${productoId}/ingredientes/${ingredienteId}`,
        { method: "DELETE" }
    );
    return parseResponse(res);
}

export async function sugerirIngredientesIA(nombre, descripcion = "") {
    const res = await fetch(`${API_BASE}/ia/sugerir-ingredientes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre, descripcion }),
    });
    return parseResponse(res);
}

// Mesas
export async function obtenerMesas() {
    const res = await fetch(`${API_BASE}/mesas`);
    return parseResponse(res);
}

export async function obtenerMesaPorQR(codigoQr) {
    const res = await fetch(`${API_BASE}/mesas/qr/${encodeURIComponent(codigoQr)}`);
    return parseResponse(res);
}

export async function crearMesa(payload) {
    const res = await fetch(`${API_BASE}/mesas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    return parseResponse(res);
}

export async function actualizarEstadoMesa(id, estado) {
    const res = await fetch(`${API_BASE}/mesas/${id}/estado`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado }),
    });
    return parseResponse(res);
}

// Llamadas al mesero
export async function llamarMesero(mesaId, payload = {}) {
    const res = await fetch(`${API_BASE}/mesas/${mesaId}/llamar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    return parseResponse(res);
}

export async function obtenerLlamadasMesero() {
    const res = await fetch(`${API_BASE}/mesas/llamadas`);
    return parseResponse(res);
}

export async function atenderLlamadaMesero(llamadaId) {
    const res = await fetch(`${API_BASE}/mesas/llamadas/${llamadaId}/atender`, {
        method: "PATCH",
    });
    return parseResponse(res);
}

// Cupones de descuento reales en BD
export async function obtenerCupones() {
    const res = await fetch(`${API_BASE}/cupones`);
    return parseResponse(res);
}

export async function crearCupon(payload) {
    const res = await fetch(`${API_BASE}/cupones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    return parseResponse(res);
}

export async function validarCupon(codigo) {
    const res = await fetch(`${API_BASE}/cupones/validar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo }),
    });
    return parseResponse(res);
}

export async function actualizarCupon(id, payload) {
    const res = await fetch(`${API_BASE}/cupones/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    return parseResponse(res);
}

export async function eliminarCupon(id) {
    const res = await fetch(`${API_BASE}/cupones/${id}`, {
        method: "DELETE",
    });
    return parseResponse(res);
}

// Autenticación por PIN para roles del personal (Admin, Caja, Cocina, Mesero)
export async function verificarPinStaff(pin, rol = "") {
    const res = await fetch(`${API_BASE}/auth/verificar-pin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin, rol }),
    });
    return parseResponse(res);
}

// Pedidos
export async function crearPedido(payload) {
    const res = await fetch(`${API_BASE}/pedidos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    return parseResponse(res);
}

export async function obtenerPedidosPorMesa(mesaId, sesionId = "") {
    const query = sesionId ? `?sesion_id=${encodeURIComponent(sesionId)}` : "";
    const res = await fetch(`${API_BASE}/pedidos/mesa/${mesaId}${query}`);
    return parseResponse(res);
}

export async function obtenerPedidos(estado = "") {
    const query = estado ? `?estado=${encodeURIComponent(estado)}` : "";
    const res = await fetch(`${API_BASE}/pedidos${query}`);
    return parseResponse(res);
}

export async function actualizarEstadoPedido(id, estado) {
    const res = await fetch(`${API_BASE}/pedidos/${id}/estado`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado }),
    });
    return parseResponse(res);
}

// Asistente IA del restaurante
export async function enviarMensajeIA(mensaje, historial = [], carrito = []) {
    const res = await fetch(`${API_BASE}/ia/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensaje, historial, carrito }),
    });
    return parseResponse(res);
}
