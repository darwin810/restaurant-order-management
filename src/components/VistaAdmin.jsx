import React, { useCallback, useEffect, useState } from "react";
import {
    AlertTriangle,
    Check,
    Leaf,
    Package,
    Pencil,
    Plus,
    QrCode,
    RefreshCw,
    Sparkles,
    Tag,
    TicketPercent,
    Trash2,
    Upload,
    Utensils,
    X,
} from "lucide-react";
import {
    actualizarCategoria,
    actualizarCupon,
    actualizarDisponibilidadProducto,
    actualizarEstadoCategoria,
    actualizarIngrediente,
    actualizarProducto,
    asignarIngredienteProducto,
    asignarIngredientesLote,
    crearCategoria,
    crearCupon,
    crearIngrediente,
    crearMesa,
    crearProducto,
    eliminarCupon,
    eliminarIngrediente,
    obtenerCategorias,
    obtenerCupones,
    obtenerIngredientes,
    obtenerMesas,
    obtenerProductosAdmin,
    quitarIngredienteProducto,
    subirImagenProducto,
    sugerirIngredientesIA,
} from "../services/api";
import MesaQRCard from "./MesaQRCard";

const DEFAULT_LAN_ORIGIN = "http://10.131.189.144:5173";

function formatearPrecio(valor) {
    return `S/ ${(Number(valor) || 0).toFixed(2)}`;
}

export default function VistaAdmin({ onAbrirMesaCliente }) {
    const [subVista, setSubVista] = useState("platos");
    const [urlBaseQr, setUrlBaseQr] = useState(() => {
        const origin = window.location.origin;
        if (origin.includes("localhost") || origin.includes("127.0.0.1")) {
            return DEFAULT_LAN_ORIGIN;
        }
        return origin;
    });
    const [productos, setProductos] = useState([]);
    const [categorias, setCategorias] = useState([]);
    const [ingredientesCatalogo, setIngredientesCatalogo] = useState([]);
    const [cupones, setCupones] = useState([]);
    const [mesas, setMesas] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [feedback, setFeedback] = useState(null);

    // Form nuevo plato
    const [platoNombre, setPlatoNombre] = useState("");
    const [platoDesc, setPlatoDesc] = useState("");
    const [platoPrecio, setPlatoPrecio] = useState("");
    const [platoStock, setPlatoStock] = useState("");
    const [platoCategoriaId, setPlatoCategoriaId] = useState("");
    const [platoArchivo, setPlatoArchivo] = useState(null);
    const [autoDetectarIA, setAutoDetectarIA] = useState(true);
    const [guardandoPlato, setGuardandoPlato] = useState(false);
    const [subiendoId, setSubiendoId] = useState(null);

    // Modal editar plato (PATCH /api/menu/productos/:id)
    const [platoEditando, setPlatoEditando] = useState(null);
    const [editNombre, setEditNombre] = useState("");
    const [editDesc, setEditDesc] = useState("");
    const [editPrecio, setEditPrecio] = useState("");
    const [editStock, setEditStock] = useState("");
    const [editCatId, setEditCatId] = useState("");
    const [guardandoEdicion, setGuardandoEdicion] = useState(false);

    // Form nuevo cupón promocional
    const [cuponCodigo, setCuponCodigo] = useState("");
    const [cuponPorcentaje, setCuponPorcentaje] = useState("15");
    const [cuponUsosMax, setCuponUsosMax] = useState("20");
    const [cuponDias, setCuponDias] = useState("30");
    const [guardandoCupon, setGuardandoCupon] = useState(false);

    // Modal ingredientes del plato + detección con IA
    const [platoIngId, setPlatoIngId] = useState(null);
    const [ingSeleccionadoId, setIngSeleccionadoId] = useState("");
    const [nuevoIngNombre, setNuevoIngNombre] = useState("");
    const [nuevoIngAlergeno, setNuevoIngAlergeno] = useState(false);
    const [sugiriendoIA, setSugiriendoIA] = useState(false);
    const [sugerenciasIA, setSugerenciasIA] = useState([]);
    const [guardandoIng, setGuardandoIng] = useState(false);

    // Form catálogo global de ingredientes
    const [catIngNombre, setCatIngNombre] = useState("");
    const [catIngAlergeno, setCatIngAlergeno] = useState(false);
    const [guardandoCatIng, setGuardandoCatIng] = useState(false);

    // Form nueva / editar categoría
    const [catNombre, setCatNombre] = useState("");
    const [guardandoCat, setGuardandoCat] = useState(false);
    const [editandoCatId, setEditandoCatId] = useState(null);
    const [editandoCatNombre, setEditandoCatNombre] = useState("");

    // Form nueva mesa
    const [mesaNumero, setMesaNumero] = useState("");
    const [mesaQr, setMesaQr] = useState("");
    const [mesaCapacidad, setMesaCapacidad] = useState("4");
    const [guardandoMesa, setGuardandoMesa] = useState(false);

    const cargarDatos = useCallback(async () => {
        setCargando(true);
        try {
            const [listaProd, listaCat, listaIng, listaMesas, listaCupones] =
                await Promise.all([
                    obtenerProductosAdmin(),
                    obtenerCategorias(),
                    obtenerIngredientes(),
                    obtenerMesas(),
                    obtenerCupones().catch(() => []),
                ]);
            setProductos(listaProd);
            setCategorias(listaCat);
            setIngredientesCatalogo(listaIng);
            setMesas(listaMesas);
            setCupones(Array.isArray(listaCupones) ? listaCupones : []);
            if (!platoCategoriaId && listaCat.length > 0) {
                setPlatoCategoriaId(String(listaCat[0].id));
            }
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setCargando(false);
        }
    }, [platoCategoriaId]);

    useEffect(() => {
        cargarDatos();
    }, [cargarDatos]);

    const platoIngActivo = productos.find((p) => p.id === platoIngId) || null;

    const handleCrearPlato = async (e) => {
        e.preventDefault();
        setGuardandoPlato(true);
        setFeedback(null);
        try {
            const nombreLimpio = platoNombre.trim();
            const descLimpia = platoDesc.trim();
            const nuevo = await crearProducto({
                categoria_id: Number(platoCategoriaId),
                nombre: nombreLimpio,
                descripcion: descLimpia || null,
                precio: Number(platoPrecio),
                stock: platoStock === "" ? null : Number(platoStock),
            });

            if (platoArchivo && nuevo?.id) {
                await subirImagenProducto(nuevo.id, platoArchivo);
            }

            let notaIA = "";
            if (autoDetectarIA && nuevo?.id) {
                try {
                    const respIA = await sugerirIngredientesIA(nombreLimpio, descLimpia);
                    if (Array.isArray(respIA?.ingredientes) && respIA.ingredientes.length > 0) {
                        await asignarIngredientesLote(nuevo.id, respIA.ingredientes);
                        notaIA = ` y ${respIA.ingredientes.length} ingredientes detectados por IA`;
                    }
                } catch {
                    // no bloquear creación si la IA tarda
                }
            }

            setPlatoNombre("");
            setPlatoDesc("");
            setPlatoPrecio("");
            setPlatoStock("");
            setPlatoArchivo(null);
            setFeedback({
                type: "success",
                message: `Plato "${nuevo.nombre}" creado correctamente${
                    platoArchivo ? " con foto en Cloudinary" : ""
                }${notaIA}.`,
            });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setGuardandoPlato(false);
        }
    };

    const abrirEditarPlato = (plato) => {
        setPlatoEditando(plato);
        setEditNombre(plato.nombre || "");
        setEditDesc(plato.descripcion || "");
        setEditPrecio(String(plato.precio ?? ""));
        setEditStock(plato.stock === null || plato.stock === undefined ? "" : String(plato.stock));
        setEditCatId(String(plato.categoria_id ?? ""));
    };

    const handleGuardarEdicionPlato = async (e) => {
        e.preventDefault();
        if (!platoEditando) return;
        setGuardandoEdicion(true);
        setFeedback(null);
        try {
            await actualizarProducto(platoEditando.id, {
                categoria_id: Number(editCatId),
                nombre: editNombre.trim(),
                descripcion: editDesc.trim() || null,
                precio: Number(editPrecio),
                stock: editStock === "" ? null : Number(editStock),
            });
            setPlatoEditando(null);
            setFeedback({
                type: "success",
                message: `Plato "${editNombre.trim()}" actualizado correctamente.`,
            });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setGuardandoEdicion(false);
        }
    };

    const handleAjusteRapidoStock = async (plato, nuevoStock) => {
        setFeedback(null);
        try {
            await actualizarProducto(plato.id, { stock: nuevoStock });
            setFeedback({
                type: "success",
                message:
                    nuevoStock === null
                        ? `Stock de "${plato.nombre}" cambiado a ilimitado.`
                        : nuevoStock === 0
                        ? `"${plato.nombre}" marcado como agotado (0).`
                        : `Stock de "${plato.nombre}" actualizado a ${nuevoStock}.`,
            });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        }
    };

    const handleCrearCupon = async (e) => {
        e.preventDefault();
        if (!cuponCodigo.trim()) return;
        setGuardandoCupon(true);
        setFeedback(null);
        try {
            const creado = await crearCupon({
                codigo: cuponCodigo.trim().toUpperCase(),
                porcentaje: Number(cuponPorcentaje),
                usos_maximos: Number(cuponUsosMax) || 1,
                dias_vigencia: cuponDias === "" ? null : Number(cuponDias),
            });
            setCuponCodigo("");
            setCuponPorcentaje("15");
            setCuponUsosMax("20");
            setCuponDias("30");
            setFeedback({
                type: "success",
                message: `Cupón "${creado.codigo}" (-${creado.porcentaje}%) creado correctamente.`,
            });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setGuardandoCupon(false);
        }
    };

    const handleToggleCupon = async (cupon) => {
        setFeedback(null);
        try {
            await actualizarCupon(cupon.id, { activo: !cupon.activo });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        }
    };

    const handleEliminarCupon = async (cupon) => {
        setFeedback(null);
        try {
            await eliminarCupon(cupon.id);
            setFeedback({ type: "success", message: `Cupón "${cupon.codigo}" eliminado.` });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        }
    };

    const handleSubirFotoPlato = async (plato, evento) => {
        const archivo = evento.target.files?.[0];
        evento.target.value = "";
        if (!archivo) return;

        setSubiendoId(plato.id);
        setFeedback(null);
        try {
            await subirImagenProducto(plato.id, archivo);
            setFeedback({
                type: "success",
                message: `Foto subida a Cloudinary para "${plato.nombre}".`,
            });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setSubiendoId(null);
        }
    };

    const handleToggleDisponible = async (plato) => {
        setFeedback(null);
        try {
            await actualizarDisponibilidadProducto(plato.id, !plato.disponible);
            setFeedback({
                type: "success",
                message: `Plato "${plato.nombre}" marcado como ${
                    !plato.disponible ? "activo" : "oculto"
                }.`,
            });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        }
    };

    // Gestión de ingredientes por plato
    const abrirModalIngredientes = (plato) => {
        setPlatoIngId(plato.id);
        setIngSeleccionadoId("");
        setNuevoIngNombre("");
        setNuevoIngAlergeno(false);
        setSugerenciasIA([]);
    };

    const handleDetectarIngredientesIA = async () => {
        if (!platoIngActivo) return;
        setSugiriendoIA(true);
        setFeedback(null);
        try {
            const resp = await sugerirIngredientesIA(
                platoIngActivo.nombre,
                platoIngActivo.descripcion || ""
            );
            const lista = Array.isArray(resp?.ingredientes) ? resp.ingredientes : [];
            setSugerenciasIA(lista.map((item) => ({ ...item, seleccionado: true })));
            if (lista.length === 0) {
                setFeedback({
                    type: "error",
                    message:
                        resp?.mensaje ||
                        "La IA no encontró sugerencias automáticas; agrégalos manualmente.",
                });
            }
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setSugiriendoIA(false);
        }
    };

    const handleGuardarSugerenciasIA = async () => {
        if (!platoIngActivo) return;
        const seleccionados = sugerenciasIA
            .filter((s) => s.seleccionado)
            .map(({ nombre, es_alergeno }) => ({ nombre, es_alergeno }));
        if (seleccionados.length === 0) return;

        setGuardandoIng(true);
        setFeedback(null);
        try {
            await asignarIngredientesLote(platoIngActivo.id, seleccionados);
            setSugerenciasIA([]);
            setFeedback({
                type: "success",
                message: `Se guardaron ${seleccionados.length} ingredientes en "${platoIngActivo.nombre}".`,
            });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setGuardandoIng(false);
        }
    };

    const handleAsignarIngredienteExistente = async (e) => {
        e.preventDefault();
        if (!platoIngActivo || !ingSeleccionadoId) return;
        setGuardandoIng(true);
        setFeedback(null);
        try {
            await asignarIngredienteProducto(platoIngActivo.id, Number(ingSeleccionadoId));
            setIngSeleccionadoId("");
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setGuardandoIng(false);
        }
    };

    const handleCrearYAsignarIngrediente = async (e) => {
        e.preventDefault();
        if (!platoIngActivo || !nuevoIngNombre.trim()) return;
        setGuardandoIng(true);
        setFeedback(null);
        try {
            await asignarIngredientesLote(platoIngActivo.id, [
                { nombre: nuevoIngNombre.trim(), es_alergeno: nuevoIngAlergeno },
            ]);
            setNuevoIngNombre("");
            setNuevoIngAlergeno(false);
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setGuardandoIng(false);
        }
    };

    const handleQuitarIngredienteDePlato = async (productoId, ingredienteId) => {
        setFeedback(null);
        try {
            await quitarIngredienteProducto(productoId, ingredienteId);
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        }
    };

    // Catálogo global de ingredientes
    const handleCrearIngredienteGlobal = async (e) => {
        e.preventDefault();
        if (!catIngNombre.trim()) return;
        setGuardandoCatIng(true);
        setFeedback(null);
        try {
            await crearIngrediente({
                nombre: catIngNombre.trim(),
                es_alergeno: catIngAlergeno,
            });
            setCatIngNombre("");
            setCatIngAlergeno(false);
            setFeedback({ type: "success", message: "Ingrediente registrado en el catálogo." });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setGuardandoCatIng(false);
        }
    };

    const handleToggleAlergenoGlobal = async (ing) => {
        setFeedback(null);
        try {
            await actualizarIngrediente(ing.id, { es_alergeno: !ing.es_alergeno });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        }
    };

    const handleEliminarIngredienteGlobal = async (ing) => {
        setFeedback(null);
        try {
            await eliminarIngrediente(ing.id);
            setFeedback({ type: "success", message: `Ingrediente "${ing.nombre}" eliminado.` });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        }
    };

    // Categorías
    const handleCrearCategoria = async (e) => {
        e.preventDefault();
        if (!catNombre.trim()) return;
        setGuardandoCat(true);
        setFeedback(null);
        try {
            await crearCategoria(catNombre.trim());
            setCatNombre("");
            setFeedback({ type: "success", message: "Categoría creada." });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setGuardandoCat(false);
        }
    };

    const handleGuardarNombreCategoria = async (id) => {
        if (!editandoCatNombre.trim()) return;
        setFeedback(null);
        try {
            await actualizarCategoria(id, editandoCatNombre.trim());
            setEditandoCatId(null);
            setEditandoCatNombre("");
            setFeedback({ type: "success", message: "Categoría actualizada." });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        }
    };

    const handleToggleCategoria = async (cat) => {
        setFeedback(null);
        try {
            await actualizarEstadoCategoria(cat.id, !cat.activo);
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        }
    };

    // Mesas
    const handleCrearMesa = async (e) => {
        e.preventDefault();
        setGuardandoMesa(true);
        setFeedback(null);
        try {
            const nueva = await crearMesa({
                numero_mesa: mesaNumero.trim(),
                codigo_qr: mesaQr.trim(),
                capacidad: Number(mesaCapacidad) || 4,
            });
            setMesaNumero("");
            setMesaQr("");
            setMesaCapacidad("4");
            setFeedback({
                type: "success",
                message: `Mesa "${nueva.numero_mesa}" (${nueva.codigo_qr}) creada.`,
            });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setGuardandoMesa(false);
        }
    };

    return (
        <div>
            <div className="card" style={{ marginBottom: "1.25rem" }}>
                <div className="section-header">
                    <div>
                        <h2>Panel de Administrador</h2>
                        <p className="mesa-meta">
                            Administra platos, edición, fotos en Cloudinary, ingredientes/alérgenos para la IA y mesas QR.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={cargando}
                        onClick={cargarDatos}
                    >
                        <RefreshCw size={14} className={cargando ? "spin-icon" : ""} />
                        <span>{cargando ? "Actualizando..." : "Actualizar"}</span>
                    </button>
                </div>

                <div className="category-pills" style={{ marginBottom: 0 }}>
                    <button
                        type="button"
                        className={`pill ${subVista === "platos" ? "active" : ""}`}
                        onClick={() => setSubVista("platos")}
                    >
                        <Utensils size={14} style={{ marginRight: 5, verticalAlign: -2 }} />
                        Platos y Fotos ({productos.length})
                    </button>
                    <button
                        type="button"
                        className={`pill ${subVista === "ingredientes" ? "active" : ""}`}
                        onClick={() => setSubVista("ingredientes")}
                    >
                        <Leaf size={14} style={{ marginRight: 5, verticalAlign: -2 }} />
                        Ingredientes y Alérgenos ({ingredientesCatalogo.length})
                    </button>
                    <button
                        type="button"
                        className={`pill ${subVista === "categorias" ? "active" : ""}`}
                        onClick={() => setSubVista("categorias")}
                    >
                        <Tag size={14} style={{ marginRight: 5, verticalAlign: -2 }} />
                        Categorías ({categorias.length})
                    </button>
                    <button
                        type="button"
                        className={`pill ${subVista === "cupones" ? "active" : ""}`}
                        onClick={() => setSubVista("cupones")}
                    >
                        <TicketPercent size={14} style={{ marginRight: 5, verticalAlign: -2 }} />
                        Cupones ({cupones.length})
                    </button>
                    <button
                        type="button"
                        className={`pill ${subVista === "mesas" ? "active" : ""}`}
                        onClick={() => setSubVista("mesas")}
                    >
                        <QrCode size={14} style={{ marginRight: 5, verticalAlign: -2 }} />
                        Mesas ({mesas.length})
                    </button>
                </div>
            </div>

            {feedback && (
                <div className={`alert alert-${feedback.type}`}>
                    <span>{feedback.message}</span>
                    <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={() => setFeedback(null)}
                    >
                        Cerrar
                    </button>
                </div>
            )}

            {subVista === "platos" && (
                <div className="admin-stack">
                    <form className="card admin-form" onSubmit={handleCrearPlato}>
                        <div className="section-header">
                            <h2>Nuevo plato</h2>
                        </div>
                        <div className="form-grid">
                            <input
                                className="input"
                                type="text"
                                required
                                placeholder="Nombre del plato (ej. Ají de Gallina)"
                                value={platoNombre}
                                onChange={(e) => setPlatoNombre(e.target.value)}
                            />
                            <select
                                className="input"
                                required
                                value={platoCategoriaId}
                                onChange={(e) => setPlatoCategoriaId(e.target.value)}
                            >
                                <option value="" disabled>
                                    Selecciona categoría
                                </option>
                                {categorias.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.nombre}
                                    </option>
                                ))}
                            </select>
                            <input
                                className="input"
                                type="number"
                                step="0.10"
                                min="0"
                                required
                                placeholder="Precio (S/)"
                                value={platoPrecio}
                                onChange={(e) => setPlatoPrecio(e.target.value)}
                            />
                            <input
                                className="input"
                                type="number"
                                step="1"
                                min="0"
                                placeholder="Stock diario (vacío = ilimitado)"
                                value={platoStock}
                                onChange={(e) => setPlatoStock(e.target.value)}
                            />
                            <input
                                className="input"
                                type="file"
                                accept="image/*"
                                onChange={(e) =>
                                    setPlatoArchivo(e.target.files?.[0] || null)
                                }
                            />
                        </div>
                        <input
                            className="input"
                            type="text"
                            placeholder="Descripción corta (opcional)"
                            value={platoDesc}
                            onChange={(e) => setPlatoDesc(e.target.value)}
                        />
                        <label className="admin-check-row">
                            <input
                                type="checkbox"
                                checked={autoDetectarIA}
                                onChange={(e) => setAutoDetectarIA(e.target.checked)}
                            />
                            <Sparkles size={15} />
                            <span>
                                Detectar y guardar automáticamente ingredientes y alérgenos con IA al crear el plato
                            </span>
                        </label>
                        <div>
                            <button
                                type="submit"
                                className="btn btn-primary btn-sm"
                                disabled={guardandoPlato || !platoCategoriaId}
                            >
                                <Plus size={15} />
                                <span>{guardandoPlato ? "Guardando..." : "Crear plato"}</span>
                            </button>
                        </div>
                    </form>

                    <div className="card">
                        <div className="section-header">
                            <h2>Catálogo de platos, fotos e ingredientes</h2>
                        </div>
                        {productos.length === 0 ? (
                            <div className="empty-state">No hay platos registrados.</div>
                        ) : (
                            <div className="photos-grid">
                                {productos.map((plato) => {
                                    const subiendo = subiendoId === plato.id;
                                    const listaIng = Array.isArray(plato.ingredientes)
                                        ? plato.ingredientes
                                        : [];
                                    return (
                                        <div key={plato.id} className="photo-item-card">
                                            {plato.imagen_url ? (
                                                <img
                                                    className="photo-thumb"
                                                    src={plato.imagen_url}
                                                    alt={plato.nombre}
                                                />
                                            ) : (
                                                <div className="photo-thumb dish-img-fallback">
                                                    <span className="dish-fallback-label">
                                                        Sin foto
                                                    </span>
                                                </div>
                                            )}
                                            <div className="photo-item-body">
                                                <div className="order-head">
                                                    <div className="photo-item-name">
                                                        {plato.nombre}
                                                    </div>
                                                    <span
                                                        className={`badge ${
                                                            plato.disponible
                                                                ? "badge-listo"
                                                                : "badge-cancelado"
                                                        }`}
                                                    >
                                                        {plato.disponible
                                                            ? "Activo"
                                                            : "Oculto"}
                                                    </span>
                                                </div>
                                                <span className="mesa-meta">
                                                    {plato.categoria} ·{" "}
                                                    {formatearPrecio(plato.precio)}
                                                </span>

                                                {/* Control rápido de stock diario */}
                                                <div className="admin-stock-bar">
                                                    <span
                                                        className={`badge ${
                                                            plato.stock === null ||
                                                            plato.stock === undefined
                                                                ? "badge-entregado"
                                                                : Number(plato.stock) <= 0
                                                                ? "badge-cancelado"
                                                                : Number(plato.stock) <= 5
                                                                ? "badge-pendiente"
                                                                : "badge-listo"
                                                        }`}
                                                    >
                                                        <Package size={11} />
                                                        <span>
                                                            {plato.stock === null ||
                                                            plato.stock === undefined
                                                                ? "Stock ilimitado"
                                                                : Number(plato.stock) <= 0
                                                                ? "Agotado (0)"
                                                                : `Stock: ${plato.stock}`}
                                                        </span>
                                                    </span>
                                                    <div className="admin-stock-btns">
                                                        <button
                                                            type="button"
                                                            className="stock-mini-btn"
                                                            title="Sumar 5 al stock"
                                                            onClick={() =>
                                                                handleAjusteRapidoStock(
                                                                    plato,
                                                                    (Number(plato.stock) || 0) + 5
                                                                )
                                                            }
                                                        >
                                                            +5
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="stock-mini-btn"
                                                            title="Marcar como agotado (0)"
                                                            onClick={() =>
                                                                handleAjusteRapidoStock(plato, 0)
                                                            }
                                                        >
                                                            0
                                                        </button>
                                                        {plato.stock !== null &&
                                                            plato.stock !== undefined && (
                                                                <button
                                                                    type="button"
                                                                    className="stock-mini-btn"
                                                                    title="Dejar sin límite de stock"
                                                                    onClick={() =>
                                                                        handleAjusteRapidoStock(
                                                                            plato,
                                                                            null
                                                                        )
                                                                    }
                                                                >
                                                                    ∞
                                                                </button>
                                                            )}
                                                    </div>
                                                </div>
                                                {plato.descripcion && (
                                                    <p className="admin-dish-desc">
                                                        {plato.descripcion}
                                                    </p>
                                                )}

                                                {/* Ingredientes asignados */}
                                                <div className="ing-chips-wrap">
                                                    {listaIng.length === 0 ? (
                                                        <span className="ing-empty-note">
                                                            Sin ingredientes (la IA usará receta típica)
                                                        </span>
                                                    ) : (
                                                        listaIng.map((ing) => (
                                                            <span
                                                                key={ing.id}
                                                                className={`ing-chip ${
                                                                    ing.es_alergeno
                                                                        ? "ing-chip-alergeno"
                                                                        : ""
                                                                }`}
                                                            >
                                                                {ing.es_alergeno && (
                                                                    <AlertTriangle size={11} />
                                                                )}
                                                                <span>{ing.nombre}</span>
                                                                <button
                                                                    type="button"
                                                                    className="ing-chip-remove"
                                                                    title="Quitar ingrediente"
                                                                    onClick={() =>
                                                                        handleQuitarIngredienteDePlato(
                                                                            plato.id,
                                                                            ing.id
                                                                        )
                                                                    }
                                                                >
                                                                    <X size={11} />
                                                                </button>
                                                            </span>
                                                        ))
                                                    )}
                                                </div>

                                                <div className="photo-actions-row">
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => abrirEditarPlato(plato)}
                                                    >
                                                        <Pencil size={13} />
                                                        <span>Editar</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn btn-dark btn-sm"
                                                        onClick={() =>
                                                            abrirModalIngredientes(plato)
                                                        }
                                                    >
                                                        <Sparkles size={13} />
                                                        <span>Ingredientes</span>
                                                    </button>
                                                </div>

                                                <label
                                                    className={`upload-label ${
                                                        subiendo ? "disabled" : ""
                                                    }`}
                                                >
                                                    <Upload size={13} />
                                                    <span>
                                                        {subiendo
                                                            ? "Subiendo a Cloudinary..."
                                                            : plato.imagen_url
                                                            ? "Cambiar foto"
                                                            : "Subir foto"}
                                                    </span>
                                                    <input
                                                        type="file"
                                                        accept="image/*"
                                                        hidden
                                                        disabled={subiendo}
                                                        onChange={(e) =>
                                                            handleSubirFotoPlato(plato, e)
                                                        }
                                                    />
                                                </label>
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary btn-sm btn-full"
                                                    onClick={() =>
                                                        handleToggleDisponible(plato)
                                                    }
                                                >
                                                    {plato.disponible
                                                        ? "Desactivar plato"
                                                        : "Activar plato"}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {subVista === "ingredientes" && (
                <div className="admin-stack">
                    <form className="card admin-form" onSubmit={handleCrearIngredienteGlobal}>
                        <div className="section-header">
                            <h2>Nuevo ingrediente / alérgeno</h2>
                        </div>
                        <div className="inline-form">
                            <input
                                className="input"
                                type="text"
                                required
                                placeholder="Ej. Leche evaporada, Maní, Queso parmesano, Pan (gluten)"
                                value={catIngNombre}
                                onChange={(e) => setCatIngNombre(e.target.value)}
                            />
                            <label className="admin-check-inline">
                                <input
                                    type="checkbox"
                                    checked={catIngAlergeno}
                                    onChange={(e) => setCatIngAlergeno(e.target.checked)}
                                />
                                <span>Es alérgeno</span>
                            </label>
                            <button
                                type="submit"
                                className="btn btn-primary btn-sm"
                                disabled={guardandoCatIng}
                            >
                                <Plus size={14} />
                                <span>{guardandoCatIng ? "Guardando..." : "Agregar"}</span>
                            </button>
                        </div>
                    </form>

                    <div className="card">
                        <div className="section-header">
                            <div>
                                <h2>Catálogo global de ingredientes</h2>
                                <p className="mesa-meta">
                                    La IA consulta estos ingredientes y sus alertas de alérgenos al recomendar platos.
                                </p>
                            </div>
                        </div>
                        {ingredientesCatalogo.length === 0 ? (
                            <div className="empty-state">
                                Aún no hay ingredientes registrados. Puedes crearlos aquí o usar el botón "Ingredientes" en cada plato para detectarlos con IA.
                            </div>
                        ) : (
                            <div className="simple-list">
                                {ingredientesCatalogo.map((ing) => (
                                    <div key={ing.id} className="simple-list-row">
                                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                                            <strong>{ing.nombre}</strong>
                                            <span
                                                className={`badge ${
                                                    ing.es_alergeno
                                                        ? "badge-cancelado"
                                                        : "badge-listo"
                                                }`}
                                            >
                                                {ing.es_alergeno ? "Alérgeno" : "Normal"}
                                            </span>
                                        </div>
                                        <div className="toolbar-actions">
                                            <button
                                                type="button"
                                                className="btn btn-secondary btn-sm"
                                                onClick={() => handleToggleAlergenoGlobal(ing)}
                                            >
                                                {ing.es_alergeno
                                                    ? "Quitar alérgeno"
                                                    : "Marcar alérgeno"}
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-secondary btn-sm"
                                                title="Eliminar ingrediente"
                                                onClick={() => handleEliminarIngredienteGlobal(ing)}
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {subVista === "categorias" && (
                <div className="admin-stack">
                    <form className="card admin-form" onSubmit={handleCrearCategoria}>
                        <div className="section-header">
                            <h2>Nueva categoría</h2>
                        </div>
                        <div className="inline-form">
                            <input
                                className="input"
                                type="text"
                                required
                                placeholder="Ej. Bebidas, Parrillas, Postres"
                                value={catNombre}
                                onChange={(e) => setCatNombre(e.target.value)}
                            />
                            <button
                                type="submit"
                                className="btn btn-primary btn-sm"
                                disabled={guardandoCat}
                            >
                                <Plus size={14} />
                                <span>{guardandoCat ? "Guardando..." : "Agregar"}</span>
                            </button>
                        </div>
                    </form>

                    <div className="card">
                        <div className="section-header">
                            <h2>Categorías registradas</h2>
                        </div>
                        <div className="simple-list">
                            {categorias.map((cat) => {
                                const editando = editandoCatId === cat.id;
                                return (
                                    <div key={cat.id} className="simple-list-row">
                                        {editando ? (
                                            <div className="inline-form" style={{ flex: 1 }}>
                                                <input
                                                    className="input"
                                                    type="text"
                                                    value={editandoCatNombre}
                                                    onChange={(e) =>
                                                        setEditandoCatNombre(e.target.value)
                                                    }
                                                />
                                                <button
                                                    type="button"
                                                    className="btn btn-primary btn-sm"
                                                    onClick={() =>
                                                        handleGuardarNombreCategoria(cat.id)
                                                    }
                                                >
                                                    <Check size={14} />
                                                    <span>Guardar</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary btn-sm"
                                                    onClick={() => setEditandoCatId(null)}
                                                >
                                                    Cancelar
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                <div>
                                                    <strong>{cat.nombre}</strong>
                                                    <span className="mesa-meta">
                                                        {" "}
                                                        · ID #{cat.id}
                                                    </span>
                                                </div>
                                                <div className="toolbar-actions">
                                                    <span
                                                        className={`badge ${
                                                            cat.activo
                                                                ? "badge-listo"
                                                                : "badge-cancelado"
                                                        }`}
                                                    >
                                                        {cat.activo ? "Activa" : "Inactiva"}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => {
                                                            setEditandoCatId(cat.id);
                                                            setEditandoCatNombre(cat.nombre);
                                                        }}
                                                    >
                                                        <Pencil size={13} />
                                                        <span>Editar</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() =>
                                                            handleToggleCategoria(cat)
                                                        }
                                                    >
                                                        {cat.activo ? "Desactivar" : "Activar"}
                                                    </button>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {subVista === "cupones" && (
                <div className="admin-stack">
                    <form className="card admin-form" onSubmit={handleCrearCupon}>
                        <div className="section-header">
                            <div>
                                <h2>Nuevo cupón de descuento</h2>
                                <p className="mesa-meta">
                                    Crea códigos promocionales (los cupones SAZON10-XXXX se generan automáticamente al pagar cada boleta).
                                </p>
                            </div>
                        </div>
                        <div className="form-grid">
                            <input
                                className="input"
                                type="text"
                                required
                                placeholder="Código (ej. FINDE20, 2X1CHICHA)"
                                value={cuponCodigo}
                                onChange={(e) =>
                                    setCuponCodigo(e.target.value.toUpperCase())
                                }
                            />
                            <input
                                className="input"
                                type="number"
                                min="1"
                                max="90"
                                required
                                placeholder="Descuento (%)"
                                value={cuponPorcentaje}
                                onChange={(e) => setCuponPorcentaje(e.target.value)}
                            />
                            <input
                                className="input"
                                type="number"
                                min="1"
                                required
                                placeholder="Usos máximos (ej. 20)"
                                value={cuponUsosMax}
                                onChange={(e) => setCuponUsosMax(e.target.value)}
                            />
                            <input
                                className="input"
                                type="number"
                                min="1"
                                placeholder="Vigencia en días (vacío = sin límite)"
                                value={cuponDias}
                                onChange={(e) => setCuponDias(e.target.value)}
                            />
                        </div>
                        <div>
                            <button
                                type="submit"
                                className="btn btn-primary btn-sm"
                                disabled={guardandoCupon}
                            >
                                <Plus size={14} />
                                <span>
                                    {guardandoCupon ? "Guardando..." : "Crear cupón"}
                                </span>
                            </button>
                        </div>
                    </form>

                    <div className="card">
                        <div className="section-header">
                            <h2>Cupones registrados en base de datos ({cupones.length})</h2>
                        </div>
                        {cupones.length === 0 ? (
                            <div className="empty-state">No hay cupones registrados aún.</div>
                        ) : (
                            <div className="simple-list">
                                {cupones.map((cup) => {
                                    const expirado =
                                        cup.expira_en &&
                                        new Date(cup.expira_en).getTime() < Date.now();
                                    const agotado = cup.usos_actuales >= cup.usos_maximos;
                                    const estadoLabel = !cup.activo
                                        ? "Inactivo"
                                        : agotado
                                        ? "Usado"
                                        : expirado
                                        ? "Expirado"
                                        : "Disponible";
                                    const badgeClass =
                                        estadoLabel === "Disponible"
                                            ? "badge-listo"
                                            : estadoLabel === "Usado"
                                            ? "badge-entregado"
                                            : "badge-cancelado";
                                    const fechaExp = cup.expira_en
                                        ? new Date(cup.expira_en).toLocaleDateString("es-PE")
                                        : "Sin vencimiento";

                                    return (
                                        <div key={cup.id} className="simple-list-row">
                                            <div>
                                                <strong style={{ fontFamily: "monospace", fontSize: "0.95rem" }}>
                                                    {cup.codigo}
                                                </strong>
                                                <span className="mesa-meta">
                                                    {" "}
                                                    · -{cup.porcentaje}% · Usos: {cup.usos_actuales}/{cup.usos_maximos} · Vence: {fechaExp}
                                                </span>
                                            </div>
                                            <div className="toolbar-actions">
                                                <span className={`badge ${badgeClass}`}>
                                                    {estadoLabel}
                                                </span>
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary btn-sm"
                                                    onClick={() => handleToggleCupon(cup)}
                                                >
                                                    {cup.activo ? "Desactivar" : "Activar"}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary btn-sm"
                                                    title="Eliminar cupón"
                                                    onClick={() => handleEliminarCupon(cup)}
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {subVista === "mesas" && (
                <div className="admin-stack">
                    <form className="card admin-form" onSubmit={handleCrearMesa}>
                        <div className="section-header">
                            <h2>Nueva mesa QR</h2>
                        </div>
                        <div className="form-grid">
                            <input
                                className="input"
                                type="text"
                                required
                                placeholder="Número (ej. Mesa 06)"
                                value={mesaNumero}
                                onChange={(e) => setMesaNumero(e.target.value)}
                            />
                            <input
                                className="input"
                                type="text"
                                required
                                placeholder="Código QR (ej. QR-MESA-06)"
                                value={mesaQr}
                                onChange={(e) => setMesaQr(e.target.value)}
                            />
                            <input
                                className="input"
                                type="number"
                                min="1"
                                required
                                placeholder="Capacidad"
                                value={mesaCapacidad}
                                onChange={(e) => setMesaCapacidad(e.target.value)}
                            />
                            <button
                                type="submit"
                                className="btn btn-primary btn-sm"
                                disabled={guardandoMesa}
                            >
                                <Plus size={14} />
                                <span>{guardandoMesa ? "Creando..." : "Crear mesa"}</span>
                            </button>
                        </div>
                    </form>

                    <div className="card">
                        <div className="section-header">
                            <div>
                                <h2>Códigos QR escaneables por mesa</h2>
                                <p className="mesa-meta">
                                    Escanea cualquier QR con la cámara de tu teléfono para abrir directo la carta de esa mesa.
                                </p>
                            </div>
                        </div>

                        <div className="qr-base-config">
                            <label className="mesa-meta" htmlFor="qr-base-url">
                                URL base de los QR (debe ser la IP local o dominio para que el teléfono pueda abrirlo):
                            </label>
                            <div className="inline-form">
                                <input
                                    id="qr-base-url"
                                    className="input"
                                    type="url"
                                    value={urlBaseQr}
                                    onChange={(e) => setUrlBaseQr(e.target.value)}
                                    placeholder="https://el-sazon-gamma.vercel.app"
                                />
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => setUrlBaseQr(window.location.origin)}
                                >
                                    Usar dominio actual
                                </button>
                            </div>
                        </div>

                        {mesas.length === 0 ? (
                            <div className="empty-state">No hay mesas activas.</div>
                        ) : (
                            <div className="qr-grid">
                                {mesas.map((m) => (
                                    <MesaQRCard
                                        key={m.id}
                                        mesa={m}
                                        baseUrl={urlBaseQr}
                                        onAbrirMesa={onAbrirMesaCliente}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Modal Editar Plato (PATCH /api/menu/productos/:id) */}
            {platoEditando && (
                <div
                    className="ia-backdrop"
                    onClick={() => setPlatoEditando(null)}
                >
                    <div
                        className="admin-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Editar plato"
                    >
                        <div className="admin-modal-header">
                            <div>
                                <h3>Editar plato</h3>
                                <p className="mesa-meta">ID #{platoEditando.id}</p>
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setPlatoEditando(null)}
                            >
                                <X size={15} />
                            </button>
                        </div>

                        <form className="admin-modal-body" onSubmit={handleGuardarEdicionPlato}>
                            <label className="admin-field-label">
                                Nombre del plato
                                <input
                                    className="input"
                                    type="text"
                                    required
                                    value={editNombre}
                                    onChange={(e) => setEditNombre(e.target.value)}
                                />
                            </label>

                            <label className="admin-field-label">
                                Categoría
                                <select
                                    className="input"
                                    required
                                    value={editCatId}
                                    onChange={(e) => setEditCatId(e.target.value)}
                                >
                                    {categorias.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.nombre}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="admin-field-label">
                                Precio (S/)
                                <input
                                    className="input"
                                    type="number"
                                    step="0.10"
                                    min="0"
                                    required
                                    value={editPrecio}
                                    onChange={(e) => setEditPrecio(e.target.value)}
                                />
                            </label>

                            <label className="admin-field-label">
                                Stock diario (dejar vacío para ilimitado; 0 = Agotado)
                                <input
                                    className="input"
                                    type="number"
                                    step="1"
                                    min="0"
                                    placeholder="Ilimitado"
                                    value={editStock}
                                    onChange={(e) => setEditStock(e.target.value)}
                                />
                            </label>

                            <label className="admin-field-label">
                                Descripción
                                <input
                                    className="input"
                                    type="text"
                                    placeholder="Descripción del plato (opcional)"
                                    value={editDesc}
                                    onChange={(e) => setEditDesc(e.target.value)}
                                />
                            </label>

                            <div className="admin-modal-actions">
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => setPlatoEditando(null)}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="btn btn-primary btn-sm"
                                    disabled={guardandoEdicion}
                                >
                                    <Check size={14} />
                                    <span>
                                        {guardandoEdicion ? "Guardando..." : "Guardar cambios"}
                                    </span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Ingredientes y Alérgenos del Plato + IA */}
            {platoIngActivo && (
                <div className="ia-backdrop" onClick={() => setPlatoIngId(null)}>
                    <div
                        className="admin-modal admin-modal-lg"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Ingredientes del plato"
                    >
                        <div className="admin-modal-header">
                            <div>
                                <h3>Ingredientes: {platoIngActivo.nombre}</h3>
                                <p className="mesa-meta">
                                    Configura los ingredientes y alérgenos para que la IA filtre recomendaciones con precisión.
                                </p>
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setPlatoIngId(null)}
                            >
                                <X size={15} />
                            </button>
                        </div>

                        <div className="admin-modal-body">
                            {/* Sección IA: detectar ingredientes automáticamente */}
                            <div className="ia-ing-box">
                                <div className="ia-ing-box-head">
                                    <div>
                                        <strong>Asistente de receta con IA</strong>
                                        <p className="mesa-meta">
                                            Detecta automáticamente ingredientes y alérgenos típicos de "{platoIngActivo.nombre}".
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        className="btn btn-dark btn-sm"
                                        disabled={sugiriendoIA}
                                        onClick={handleDetectarIngredientesIA}
                                    >
                                        <Sparkles size={14} />
                                        <span>
                                            {sugiriendoIA
                                                ? "Analizando..."
                                                : "Detectar con IA"}
                                        </span>
                                    </button>
                                </div>

                                {sugerenciasIA.length > 0 && (
                                    <div className="ia-ing-preview">
                                        <div className="ia-ing-list">
                                            {sugerenciasIA.map((sug, idx) => (
                                                <div key={idx} className="ia-ing-row">
                                                    <label className="ia-ing-check">
                                                        <input
                                                            type="checkbox"
                                                            checked={sug.seleccionado}
                                                            onChange={(e) => {
                                                                const checked = e.target.checked;
                                                                setSugerenciasIA((prev) =>
                                                                    prev.map((item, i) =>
                                                                        i === idx
                                                                            ? {
                                                                                  ...item,
                                                                                  seleccionado:
                                                                                      checked,
                                                                              }
                                                                            : item
                                                                    )
                                                                );
                                                            }}
                                                        />
                                                        <span>{sug.nombre}</span>
                                                    </label>
                                                    <button
                                                        type="button"
                                                        className={`ing-chip ${
                                                            sug.es_alergeno
                                                                ? "ing-chip-alergeno"
                                                                : ""
                                                        }`}
                                                        onClick={() =>
                                                            setSugerenciasIA((prev) =>
                                                                prev.map((item, i) =>
                                                                    i === idx
                                                                        ? {
                                                                              ...item,
                                                                              es_alergeno:
                                                                                  !item.es_alergeno,
                                                                          }
                                                                        : item
                                                                )
                                                            )
                                                        }
                                                    >
                                                        {sug.es_alergeno && (
                                                            <AlertTriangle size={11} />
                                                        )}
                                                        <span>
                                                            {sug.es_alergeno
                                                                ? "Alérgeno"
                                                                : "Normal"}
                                                        </span>
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            className="btn btn-primary btn-sm btn-full"
                                            disabled={guardandoIng}
                                            onClick={handleGuardarSugerenciasIA}
                                        >
                                            <Check size={14} />
                                            <span>
                                                {guardandoIng
                                                    ? "Guardando..."
                                                    : "Guardar ingredientes seleccionados"}
                                            </span>
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* Ingredientes actuales del plato */}
                            <div>
                                <div className="admin-field-label" style={{ marginBottom: "0.45rem" }}>
                                    Ingredientes actuales ({(platoIngActivo.ingredientes || []).length})
                                </div>
                                <div className="ing-chips-wrap">
                                    {(platoIngActivo.ingredientes || []).length === 0 ? (
                                        <span className="ing-empty-note">
                                            Aún no tiene ingredientes vinculados.
                                        </span>
                                    ) : (
                                        (platoIngActivo.ingredientes || []).map((ing) => (
                                            <span
                                                key={ing.id}
                                                className={`ing-chip ${
                                                    ing.es_alergeno ? "ing-chip-alergeno" : ""
                                                }`}
                                            >
                                                {ing.es_alergeno && <AlertTriangle size={11} />}
                                                <span>{ing.nombre}</span>
                                                <button
                                                    type="button"
                                                    className="ing-chip-remove"
                                                    onClick={() =>
                                                        handleQuitarIngredienteDePlato(
                                                            platoIngActivo.id,
                                                            ing.id
                                                        )
                                                    }
                                                >
                                                    <X size={11} />
                                                </button>
                                            </span>
                                        ))
                                    )}
                                </div>
                            </div>

                            {/* Asignar ingrediente existente */}
                            {ingredientesCatalogo.length > 0 && (
                                <form
                                    className="inline-form"
                                    onSubmit={handleAsignarIngredienteExistente}
                                >
                                    <select
                                        className="input"
                                        value={ingSeleccionadoId}
                                        onChange={(e) => setIngSeleccionadoId(e.target.value)}
                                    >
                                        <option value="">
                                            Elegir ingrediente existente...
                                        </option>
                                        {ingredientesCatalogo.map((ing) => (
                                            <option key={ing.id} value={ing.id}>
                                                {ing.nombre}
                                                {ing.es_alergeno ? " (Alérgeno)" : ""}
                                            </option>
                                        ))}
                                    </select>
                                    <button
                                        type="submit"
                                        className="btn btn-secondary btn-sm"
                                        disabled={!ingSeleccionadoId || guardandoIng}
                                    >
                                        <Plus size={14} />
                                        <span>Vincular</span>
                                    </button>
                                </form>
                            )}

                            {/* Crear y asignar ingrediente nuevo */}
                            <form
                                className="inline-form"
                                onSubmit={handleCrearYAsignarIngrediente}
                            >
                                <input
                                    className="input"
                                    type="text"
                                    placeholder="Escribir nuevo ingrediente (ej. Leche evaporada)"
                                    value={nuevoIngNombre}
                                    onChange={(e) => setNuevoIngNombre(e.target.value)}
                                />
                                <label className="admin-check-inline">
                                    <input
                                        type="checkbox"
                                        checked={nuevoIngAlergeno}
                                        onChange={(e) =>
                                            setNuevoIngAlergeno(e.target.checked)
                                        }
                                    />
                                    <span>Alérgeno</span>
                                </label>
                                <button
                                    type="submit"
                                    className="btn btn-primary btn-sm"
                                    disabled={!nuevoIngNombre.trim() || guardandoIng}
                                >
                                    <Plus size={14} />
                                    <span>Agregar</span>
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
