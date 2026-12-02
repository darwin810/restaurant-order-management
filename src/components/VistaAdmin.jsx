import React, { useCallback, useEffect, useState } from "react";
import {
    actualizarDisponibilidadProducto,
    actualizarEstadoCategoria,
    crearCategoria,
    crearMesa,
    crearProducto,
    obtenerCategorias,
    obtenerMesas,
    obtenerProductosAdmin,
    subirImagenProducto,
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
    const [mesas, setMesas] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [feedback, setFeedback] = useState(null);

    // Form nuevo plato
    const [platoNombre, setPlatoNombre] = useState("");
    const [platoDesc, setPlatoDesc] = useState("");
    const [platoPrecio, setPlatoPrecio] = useState("");
    const [platoCategoriaId, setPlatoCategoriaId] = useState("");
    const [platoArchivo, setPlatoArchivo] = useState(null);
    const [guardandoPlato, setGuardandoPlato] = useState(false);
    const [subiendoId, setSubiendoId] = useState(null);

    // Form nueva categoría
    const [catNombre, setCatNombre] = useState("");
    const [guardandoCat, setGuardandoCat] = useState(false);

    // Form nueva mesa
    const [mesaNumero, setMesaNumero] = useState("");
    const [mesaQr, setMesaQr] = useState("");
    const [mesaCapacidad, setMesaCapacidad] = useState("4");
    const [guardandoMesa, setGuardandoMesa] = useState(false);

    const cargarDatos = useCallback(async () => {
        setCargando(true);
        try {
            const [listaProd, listaCat, listaMesas] = await Promise.all([
                obtenerProductosAdmin(),
                obtenerCategorias(),
                obtenerMesas(),
            ]);
            setProductos(listaProd);
            setCategorias(listaCat);
            setMesas(listaMesas);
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

    const handleCrearPlato = async (e) => {
        e.preventDefault();
        setGuardandoPlato(true);
        setFeedback(null);
        try {
            const nuevo = await crearProducto({
                categoria_id: Number(platoCategoriaId),
                nombre: platoNombre.trim(),
                descripcion: platoDesc.trim() || null,
                precio: Number(platoPrecio),
            });

            if (platoArchivo && nuevo?.id) {
                await subirImagenProducto(nuevo.id, platoArchivo);
            }

            setPlatoNombre("");
            setPlatoDesc("");
            setPlatoPrecio("");
            setPlatoArchivo(null);
            setFeedback({
                type: "success",
                message: `Plato "${nuevo.nombre}" creado correctamente${platoArchivo ? " con foto en Cloudinary" : ""}.`,
            });
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setGuardandoPlato(false);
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
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        }
    };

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

    const handleToggleCategoria = async (cat) => {
        setFeedback(null);
        try {
            await actualizarEstadoCategoria(cat.id, !cat.activo);
            await cargarDatos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        }
    };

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
                            Administra platos, fotos en Cloudinary, categorías y mesas QR.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={cargando}
                        onClick={cargarDatos}
                    >
                        {cargando ? "Actualizando..." : "Actualizar"}
                    </button>
                </div>

                <div className="category-pills" style={{ marginBottom: 0 }}>
                    <button
                        type="button"
                        className={`pill ${subVista === "platos" ? "active" : ""}`}
                        onClick={() => setSubVista("platos")}
                    >
                        Platos y Fotos ({productos.length})
                    </button>
                    <button
                        type="button"
                        className={`pill ${subVista === "categorias" ? "active" : ""}`}
                        onClick={() => setSubVista("categorias")}
                    >
                        Categorías ({categorias.length})
                    </button>
                    <button
                        type="button"
                        className={`pill ${subVista === "mesas" ? "active" : ""}`}
                        onClick={() => setSubVista("mesas")}
                    >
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
                                placeholder="Nombre del plato (ej. Lomo Saltado)"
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
                        <div>
                            <button
                                type="submit"
                                className="btn btn-primary btn-sm"
                                disabled={guardandoPlato || !platoCategoriaId}
                            >
                                {guardandoPlato ? "Guardando..." : "+ Crear plato"}
                            </button>
                        </div>
                    </form>

                    <div className="card">
                        <div className="section-header">
                            <h2>Catálogo de platos y fotos (Cloudinary)</h2>
                        </div>
                        {productos.length === 0 ? (
                            <div className="empty-state">No hay platos registrados.</div>
                        ) : (
                            <div className="photos-grid">
                                {productos.map((plato) => {
                                    const subiendo = subiendoId === plato.id;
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
                                                <label
                                                    className={`upload-label ${
                                                        subiendo ? "disabled" : ""
                                                    }`}
                                                >
                                                    {subiendo
                                                        ? "Subiendo a Cloudinary..."
                                                        : plato.imagen_url
                                                        ? "Cambiar foto"
                                                        : "Subir foto"}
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
                                {guardandoCat ? "Guardando..." : "+ Agregar"}
                            </button>
                        </div>
                    </form>

                    <div className="card">
                        <div className="section-header">
                            <h2>Categorías registradas</h2>
                        </div>
                        <div className="simple-list">
                            {categorias.map((cat) => (
                                <div key={cat.id} className="simple-list-row">
                                    <div>
                                        <strong>{cat.nombre}</strong>
                                        <span className="mesa-meta"> · ID #{cat.id}</span>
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
                                            onClick={() => handleToggleCategoria(cat)}
                                        >
                                            {cat.activo ? "Desactivar" : "Activar"}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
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
                                {guardandoMesa ? "Creando..." : "+ Crear mesa"}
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
                                    placeholder="http://192.168.1.15:5173"
                                />
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => setUrlBaseQr(DEFAULT_LAN_ORIGIN)}
                                >
                                    Usar IP de red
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
        </div>
    );
}
