import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    ArrowRight,
    Banknote,
    Bot,
    Check,
    IdCard,
    Minus,
    Pencil,
    Plus,
    QrCode,
    ReceiptText,
    RefreshCw,
    Search,
    ShoppingBag,
    Smartphone,
    Sparkles,
    Trash2,
    User,
    Users,
    X,
} from "lucide-react";
import {
    crearPedido,
    obtenerMenu,
    obtenerMesaPorQR,
    obtenerPedidosPorMesa,
} from "../services/api";
import ChatIA from "./ChatIA";
import CategoryIcon from "./CategoryIcon";
import BoletaModal from "./BoletaModal";
import YapePagoModal from "./YapePagoModal";

const ESTADO_LABELS = {
    pendiente: "Pendiente · Yape",
    pendiente_caja: "Pendiente en Caja",
    pagado: "Pagado · En cocina",
    en_preparacion: "En preparación",
    listo: "Listo para entregar",
    entregado: "Entregado",
    cancelado: "Cancelado",
};

const ESTADOS_CON_BOLETA = new Set(["pagado", "en_preparacion", "listo", "entregado"]);

function formatearPrecio(valor) {
    const num = Number(valor) || 0;
    return `S/ ${num.toFixed(2)}`;
}

function formatearHora(fechaIso) {
    if (!fechaIso) return "";
    const fecha = new Date(fechaIso);
    if (Number.isNaN(fecha.getTime())) return fechaIso;
    return fecha.toLocaleTimeString("es-PE", {
        hour: "2-digit",
        minute: "2-digit",
    });
}

function leerJsonLocal(key, fallback) {
    try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return fallback;
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

function guardarJsonLocal(key, value) {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // ignorar si localStorage está lleno o restringido
    }
}

function DishImage({ src, alt, categoria, className = "dish-img" }) {
    const [imgError, setImgError] = useState(false);

    useEffect(() => {
        setImgError(false);
    }, [src]);

    if (src && !imgError) {
        return (
            <img
                className={className}
                src={src}
                alt={alt}
                loading="lazy"
                onError={() => setImgError(true)}
            />
        );
    }

    return (
        <div className="dish-img-fallback" aria-label={alt}>
            <div className="dish-fallback-icon">
                <CategoryIcon categoria={categoria} size={24} />
            </div>
            <span className="dish-fallback-label">{categoria || "Especialidad"}</span>
        </div>
    );
}

export default function VistaCliente({ codigoQrInicial }) {
    const codigoQrActivo = codigoQrInicial;
    const clienteStorageKey = `restaurante_cliente_v2_${codigoQrActivo}`;
    const carritoStorageKey = `restaurante_carrito_v2_${codigoQrActivo}`;
    const notasStorageKey = `restaurante_notas_v2_${codigoQrActivo}`;

    const inicialesCliente = useMemo(() => {
        const saved = leerJsonLocal(clienteStorageKey, { nombre: "", dni: "" });
        return {
            nombre: typeof saved?.nombre === "string" ? saved.nombre.trim() : "",
            dni: typeof saved?.dni === "string" ? saved.dni.trim() : "",
        };
    }, [clienteStorageKey]);

    const [clienteNombre, setClienteNombre] = useState(inicialesCliente.nombre);
    const [clienteDni, setClienteDni] = useState(inicialesCliente.dni);
    const [nombreDraft, setNombreDraft] = useState(inicialesCliente.nombre);
    const [dniDraft, setDniDraft] = useState(inicialesCliente.dni);
    const [errorRegistro, setErrorRegistro] = useState("");
    const [modalNombreAbierto, setModalNombreAbierto] = useState(
        !inicialesCliente.nombre || !/^\d{8}$/.test(inicialesCliente.dni)
    );

    const [boletaPedido, setBoletaPedido] = useState(null);
    const [yapePedido, setYapePedido] = useState(null);
    const [efectivoPedido, setEfectivoPedido] = useState(null);
    const [metodoEnviando, setMetodoEnviando] = useState("");
    const [chatIaAbierto, setChatIaAbierto] = useState(false);

    const [mesa, setMesa] = useState(null);
    const [mesaError, setMesaError] = useState("");
    const [cargandoMesa, setCargandoMesa] = useState(true);

    const [menu, setMenu] = useState([]);
    const [menuError, setMenuError] = useState("");
    const [cargandoMenu, setCargandoMenu] = useState(true);
    const [categoriaActiva, setCategoriaActiva] = useState("Todas");
    const [busqueda, setBusqueda] = useState("");

    const [carrito, setCarrito] = useState(() => {
        const saved = leerJsonLocal(carritoStorageKey, []);
        return Array.isArray(saved) ? saved : [];
    });
    const [notasPedido, setNotasPedido] = useState(() => {
        const saved = leerJsonLocal(notasStorageKey, "");
        return typeof saved === "string" ? saved : "";
    });
    const [recienteAgregadoId, setRecienteAgregadoId] = useState(null);
    const [carritoMovilAbierto, setCarritoMovilAbierto] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [feedback, setFeedback] = useState(null);

    const [pedidosMesa, setPedidosMesa] = useState([]);
    const [cargandoPedidos, setCargandoPedidos] = useState(false);

    // Persistir carrito y notas para evitar cualquier reinicio al recargar o cambiar de pestaña
    useEffect(() => {
        guardarJsonLocal(carritoStorageKey, carrito);
    }, [carritoStorageKey, carrito]);

    useEffect(() => {
        guardarJsonLocal(notasStorageKey, notasPedido);
    }, [notasStorageKey, notasPedido]);

    const mapaPlatos = useMemo(() => {
        const mapa = new Map();
        for (const plato of menu) {
            mapa.set(Number(plato.id), plato.nombre);
        }
        return mapa;
    }, [menu]);

    const cantidadesEnCarrito = useMemo(() => {
        const map = new Map();
        for (const item of carrito) {
            const id = Number(item.plato_id);
            map.set(id, (map.get(id) || 0) + item.cantidad);
        }
        return map;
    }, [carrito]);

    const categorias = useMemo(() => {
        const set = new Set(menu.map((p) => p.categoria).filter(Boolean));
        return ["Todas", ...Array.from(set)];
    }, [menu]);

    const menuFiltrado = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        return menu.filter((p) => {
            const matchCat =
                categoriaActiva === "Todas" || p.categoria === categoriaActiva;
            const matchTexto =
                !q ||
                (p.nombre || "").toLowerCase().includes(q) ||
                (p.descripcion || "").toLowerCase().includes(q);
            return matchCat && matchTexto;
        });
    }, [menu, categoriaActiva, busqueda]);

    const cargarPedidosMesa = useCallback(async (mesaId) => {
        setCargandoPedidos(true);
        try {
            const lista = await obtenerPedidosPorMesa(mesaId);
            setPedidosMesa(lista);
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setCargandoPedidos(false);
        }
    }, []);

    useEffect(() => {
        let activo = true;
        setCargandoMenu(true);
        setMenuError("");
        obtenerMenu()
            .then((data) => {
                if (activo) setMenu(data);
            })
            .catch((err) => {
                if (activo) setMenuError(err.message);
            })
            .finally(() => {
                if (activo) setCargandoMenu(false);
            });
        return () => {
            activo = false;
        };
    }, []);

    useEffect(() => {
        let activo = true;
        setCargandoMesa(true);
        setMesaError("");

        obtenerMesaPorQR(codigoQrActivo)
            .then((mesaData) => {
                if (!activo) return;
                setMesa(mesaData);
                cargarPedidosMesa(mesaData.id);
            })
            .catch((err) => {
                if (activo) {
                    setMesa(null);
                    setMesaError(err.message);
                }
            })
            .finally(() => {
                if (activo) setCargandoMesa(false);
            });

        return () => {
            activo = false;
        };
    }, [codigoQrActivo, cargarPedidosMesa]);

    const agregarAlCarrito = useCallback((plato) => {
        const platoId = Number(plato.id);
        setCarrito((prev) => {
            const idx = prev.findIndex((item) => Number(item.plato_id) === platoId);
            if (idx >= 0) {
                const copia = [...prev];
                copia[idx] = {
                    ...copia[idx],
                    cantidad: copia[idx].cantidad + 1,
                    imagen_url: plato.imagen_url ?? copia[idx].imagen_url ?? null,
                };
                return copia;
            }
            return [
                ...prev,
                {
                    key: `plato-${platoId}`,
                    plato_id: platoId,
                    nombre: plato.nombre,
                    categoria: plato.categoria || "",
                    imagen_url: plato.imagen_url || null,
                    precio_unitario: Number(plato.precio),
                    cantidad: 1,
                    observaciones: "",
                },
            ];
        });
        setRecienteAgregadoId(platoId);
        window.setTimeout(() => {
            setRecienteAgregadoId((curr) => (curr === platoId ? null : curr));
        }, 700);
        setFeedback(null);
    }, []);

    const cambiarCantidad = (key, delta) => {
        setCarrito((prev) =>
            prev
                .map((item) =>
                    item.key === key
                        ? { ...item, cantidad: item.cantidad + delta }
                        : item
                )
                .filter((item) => item.cantidad > 0)
        );
    };

    const actualizarObservacionItem = (key, valor) => {
        setCarrito((prev) =>
            prev.map((item) =>
                item.key === key ? { ...item, observaciones: valor } : item
            )
        );
    };

    const eliminarItem = (key) => {
        setCarrito((prev) => prev.filter((item) => item.key !== key));
    };

    const vaciarCarrito = () => {
        setCarrito([]);
        setNotasPedido("");
    };

    const totalItemsCarrito = useMemo(
        () => carrito.reduce((acc, item) => acc + item.cantidad, 0),
        [carrito]
    );

    const totalCarrito = useMemo(
        () =>
            carrito.reduce(
                (acc, item) => acc + item.precio_unitario * item.cantidad,
                0
            ),
        [carrito]
    );

    const guardarDatosCliente = (e) => {
        e.preventDefault();
        const nombreLimpio = nombreDraft.trim();
        const dniLimpio = dniDraft.replace(/\D/g, "").trim();

        if (!/^\d{8}$/.test(dniLimpio)) {
            setErrorRegistro("Ingresa un DNI válido de 8 dígitos.");
            return;
        }
        if (nombreLimpio.length < 2) {
            setErrorRegistro("Ingresa tu nombre completo.");
            return;
        }

        setErrorRegistro("");
        setClienteNombre(nombreLimpio);
        setClienteDni(dniLimpio);
        setModalNombreAbierto(false);
        guardarJsonLocal(clienteStorageKey, {
            nombre: nombreLimpio,
            dni: dniLimpio,
        });
    };

    const abrirEditorNombre = () => {
        setNombreDraft(clienteNombre);
        setDniDraft(clienteDni);
        setErrorRegistro("");
        setModalNombreAbierto(true);
    };

    const enviarPedido = async (metodoPago = "yape") => {
        if (!mesa || carrito.length === 0) return;
        if (!clienteNombre.trim() || !/^\d{8}$/.test(clienteDni)) {
            setModalNombreAbierto(true);
            return;
        }
        setEnviando(true);
        setMetodoEnviando(metodoPago);
        setFeedback(null);
        try {
            const payload = {
                mesa_id: mesa.id,
                cliente_nombre: clienteNombre.trim(),
                cliente_dni: clienteDni.trim(),
                metodo_pago: metodoPago,
                notas: notasPedido.trim() || undefined,
                items: carrito.map((item) => ({
                    plato_id: item.plato_id,
                    cantidad: item.cantidad,
                    precio_unitario: item.precio_unitario,
                    observaciones: item.observaciones?.trim() || undefined,
                })),
            };
            const creado = await crearPedido(payload);
            setCarrito([]);
            setNotasPedido("");
            setCarritoMovilAbierto(false);

            if (metodoPago === "efectivo") {
                setEfectivoPedido(creado);
                setFeedback({
                    type: "success",
                    message: `Pedido #${creado.id} registrado en Efectivo (${formatearPrecio(creado.total)}). Acércate a Caja del primer piso para cancelar y enviarlo a Cocina.`,
                });
            } else {
                setYapePedido(creado);
                setFeedback({
                    type: "success",
                    message: `Pedido #${creado.id} registrado (${formatearPrecio(creado.total)}). Escanea el QR de Yape para confirmar automáticamente.`,
                });
            }
            await cargarPedidosMesa(mesa.id);
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setEnviando(false);
            setMetodoEnviando("");
        }
    };

    const contenidoCarrito = (
        <>
            {carrito.length === 0 ? (
                <div className="empty-cart-box">
                    <div className="empty-cart-icon">
                        <ShoppingBag size={26} strokeWidth={1.8} />
                    </div>
                    <p className="empty-cart-title">Tu carrito está vacío</p>
                    <p className="empty-cart-sub">
                        Toca <strong>Ordenar</strong> en cualquier plato de la carta para agregarlo aquí.
                    </p>
                </div>
            ) : (
                <>
                    <div className="cart-items">
                        {carrito.map((item) => (
                            <div key={item.key} className="cart-item-v2">
                                <div className="cart-item-main">
                                    <div className="cart-thumb-wrap">
                                        {item.imagen_url ? (
                                            <img
                                                src={item.imagen_url}
                                                alt={item.nombre}
                                                className="cart-thumb"
                                            />
                                        ) : (
                                            <div className="cart-thumb-fallback">
                                                <CategoryIcon
                                                    categoria={item.categoria}
                                                    size={18}
                                                />
                                            </div>
                                        )}
                                    </div>

                                    <div className="cart-item-details">
                                        <div className="cart-item-top">
                                            <span className="cart-item-name">
                                                {item.nombre}
                                            </span>
                                            <button
                                                type="button"
                                                className="cart-remove-icon"
                                                aria-label={`Quitar ${item.nombre}`}
                                                onClick={() => eliminarItem(item.key)}
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>

                                        <div className="cart-item-price-row">
                                            <span className="cart-unit-tag">
                                                {formatearPrecio(item.precio_unitario)} c/u
                                            </span>
                                            <span className="cart-item-sub">
                                                {formatearPrecio(
                                                    item.precio_unitario * item.cantidad
                                                )}
                                            </span>
                                        </div>

                                        <div className="qty-controls">
                                            <div className="qty-group">
                                                <button
                                                    type="button"
                                                    className="qty-btn"
                                                    aria-label="Disminuir cantidad"
                                                    onClick={() => cambiarCantidad(item.key, -1)}
                                                >
                                                    <Minus size={13} />
                                                </button>
                                                <span className="qty-value">{item.cantidad}</span>
                                                <button
                                                    type="button"
                                                    className="qty-btn qty-btn-plus"
                                                    aria-label="Aumentar cantidad"
                                                    onClick={() => cambiarCantidad(item.key, 1)}
                                                >
                                                    <Plus size={13} />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <input
                                    className="input cart-note-input"
                                    type="text"
                                    maxLength={255}
                                    placeholder="Nota para cocina (ej. sin cebolla, poco ají)..."
                                    value={item.observaciones || ""}
                                    onChange={(e) =>
                                        actualizarObservacionItem(item.key, e.target.value)
                                    }
                                />
                            </div>
                        ))}
                    </div>

                    <div className="cart-summary">
                        <textarea
                            className="textarea cart-general-note"
                            placeholder="Notas generales del pedido (ej. traer cubiertos extra)"
                            value={notasPedido}
                            onChange={(e) => setNotasPedido(e.target.value)}
                        />

                        <div className="cart-totals-box">
                            <div className="cart-total-sub">
                                <span>Platos seleccionados</span>
                                <span>{totalItemsCarrito}</span>
                            </div>
                            <div className="total-row">
                                <span>Total a pagar</span>
                                <span className="total-amount">
                                    {formatearPrecio(totalCarrito)}
                                </span>
                            </div>
                        </div>

                        <div className="cart-pay-title">Elige cómo pagar para enviar a Cocina:</div>

                        <div className="cart-pay-actions">
                            <button
                                type="button"
                                className="btn btn-yape btn-full"
                                disabled={!mesa || enviando}
                                onClick={() => enviarPedido("yape")}
                            >
                                <Smartphone size={17} />
                                <span>
                                    {enviando && metodoEnviando === "yape"
                                        ? "Generando pago Yape..."
                                        : `Pagar con Yape · ${formatearPrecio(totalCarrito)}`}
                                </span>
                            </button>

                            <button
                                type="button"
                                className="btn btn-amber btn-full"
                                disabled={!mesa || enviando}
                                onClick={() => enviarPedido("efectivo")}
                            >
                                <Banknote size={17} />
                                <span>
                                    {enviando && metodoEnviando === "efectivo"
                                        ? "Registrando pedido..."
                                        : "Pagar en Efectivo en Caja"}
                                </span>
                            </button>
                        </div>

                        <button
                            type="button"
                            className="btn btn-secondary btn-sm btn-full"
                            disabled={enviando}
                            onClick={vaciarCarrito}
                        >
                            Vaciar carrito
                        </button>
                    </div>
                </>
            )}
        </>
    );

    return (
        <div className={`cliente-page ${totalItemsCarrito > 0 ? "has-floating-cart" : ""}`}>
            {/* Cabecera compacta de Mesa / Cliente */}
            <div className="mesa-bar">
                <div className="mesa-bar-left">
                    <div className="mesa-avatar">
                        {mesa ? `M${mesa.id}` : "QR"}
                    </div>

                    {cargandoMesa ? (
                        <div className="mesa-text-wrap">
                            <div className="mesa-title">Validando mesa...</div>
                            <div className="mesa-meta">{codigoQrActivo}</div>
                        </div>
                    ) : mesa ? (
                        <div className="mesa-text-wrap">
                            <div className="mesa-title-row">
                                <span className="mesa-title">{mesa.numero_mesa}</span>
                                <span className={`badge badge-${mesa.estado}`}>
                                    {mesa.estado}
                                </span>
                            </div>
                            <div className="mesa-chips">
                                {clienteNombre && (
                                    <button
                                        type="button"
                                        className="meta-chip meta-chip-btn"
                                        onClick={abrirEditorNombre}
                                        title="Editar tus datos de boleta"
                                    >
                                        <User size={12} />
                                        <span>
                                            {clienteNombre}
                                            {clienteDni ? ` · ${clienteDni}` : ""}
                                        </span>
                                        <Pencil size={11} />
                                    </button>
                                )}
                                <span className="meta-chip">
                                    <QrCode size={12} />
                                    <span>{mesa.codigo_qr}</span>
                                </span>
                                <span className="meta-chip">
                                    <Users size={12} />
                                    <span>{mesa.capacidad} pers.</span>
                                </span>
                            </div>
                        </div>
                    ) : (
                        <div className="mesa-text-wrap">
                            <div className="mesa-title">Mesa no encontrada</div>
                            <div className="mesa-meta">
                                {mesaError || "Verifica el código QR"}
                            </div>
                        </div>
                    )}
                </div>

                <div className="mesa-bar-right">
                    <button
                        type="button"
                        className="btn btn-dark btn-sm ia-header-btn"
                        onClick={() => setChatIaAbierto(true)}
                    >
                        <Sparkles size={15} />
                        <span>Asistente IA</span>
                    </button>
                </div>
            </div>

            {feedback && (
                <div className={`alert alert-${feedback.type}`}>
                    <span>{feedback.message}</span>
                    <button
                        className="btn btn-sm btn-secondary"
                        type="button"
                        onClick={() => setFeedback(null)}
                    >
                        <X size={15} />
                        <span>Cerrar</span>
                    </button>
                </div>
            )}

            {/* Layout principal: Carta estilo Most Ordered Food Menu + Carrito lateral en escritorio */}
            <div className="cliente-grid">
                <section className="menu-showcase">
                    {/* Título principal con marca El Sazón */}
                    <div className="catalog-header">
                        <h2 className="catalog-title">
                            Carta de <span className="catalog-title-accent">El Sazón</span>
                        </h2>
                        <p className="catalog-subtitle">
                            Platos gourmet preparados al momento para {mesa ? mesa.numero_mesa : "tu mesa"}
                        </p>

                        <div className="catalog-search-wrap">
                            <Search size={16} className="foodie-search-icon" aria-hidden="true" />
                            <input
                                className="input catalog-search-input"
                                type="search"
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                placeholder="Buscar plato en la carta..."
                                aria-label="Buscar plato en la carta"
                            />
                        </div>
                    </div>

                    {/* Filtros de categoría sin desbordamiento */}
                    <div className="categories-block">
                        <div className="cat-pill-strip">
                            {categorias.map((cat) => (
                                <button
                                    key={cat}
                                    type="button"
                                    className={`cat-chip-v2 ${
                                        categoriaActiva === cat ? "active" : ""
                                    }`}
                                    onClick={() => setCategoriaActiva(cat)}
                                >
                                    <CategoryIcon categoria={cat} size={15} strokeWidth={2} />
                                    <span>{cat}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Grilla de platos estilo tarjeta limpia con borde ámbar y botón naranja */}
                    {cargandoMenu ? (
                        <div className="card empty-state">Cargando carta...</div>
                    ) : menuError ? (
                        <div className="alert alert-error">{menuError}</div>
                    ) : menuFiltrado.length === 0 ? (
                        <div className="card empty-state">
                            No se encontraron platos para este filtro.
                        </div>
                    ) : (
                        <div className="menu-list-v2">
                            {menuFiltrado.map((plato) => {
                                const platoId = Number(plato.id);
                                const enCarrito = cantidadesEnCarrito.get(platoId) || 0;
                                const recienAgregado = recienteAgregadoId === platoId;

                                return (
                                    <article key={plato.id} className="product-card-v2">
                                        <div className="product-media-v2">
                                            <DishImage
                                                src={plato.imagen_url}
                                                alt={plato.nombre}
                                                categoria={plato.categoria}
                                                className="product-img-v2"
                                            />
                                            {enCarrito > 0 && (
                                                <span className="product-qty-badge">
                                                    {enCarrito} en carrito
                                                </span>
                                            )}
                                        </div>

                                        <div className="product-body-v2">
                                            <span className="product-cat-label">
                                                {plato.categoria}
                                            </span>
                                            <h3 className="product-name-v2">
                                                {plato.nombre}
                                            </h3>
                                            {plato.descripcion && (
                                                <p className="product-desc-v2">
                                                    {plato.descripcion}
                                                </p>
                                            )}

                                            <div className="product-price-v2">
                                                {formatearPrecio(plato.precio)}
                                            </div>

                                            <button
                                                type="button"
                                                className={`btn btn-amber product-order-btn ${
                                                    recienAgregado ? "btn-added" : ""
                                                }`}
                                                disabled={!mesa}
                                                onClick={() => agregarAlCarrito(plato)}
                                            >
                                                {recienAgregado ? (
                                                    <>
                                                        <Check size={15} strokeWidth={2.5} />
                                                        <span>Agregado</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Plus size={15} strokeWidth={2.4} />
                                                        <span>Ordenar</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* Carrito lateral visible en escritorio */}
                <aside className="card cart-panel cart-desktop">
                    <div className="section-header" style={{ marginBottom: 0 }}>
                        <h2 className="cart-heading">
                            <ShoppingBag size={18} />
                            <span>Tu pedido</span>
                        </h2>
                        <span className="cart-badge-count">
                            {totalItemsCarrito}{" "}
                            {totalItemsCarrito === 1 ? "ítem" : "ítems"}
                        </span>
                    </div>
                    {contenidoCarrito}
                </aside>
            </div>

            {/* Pedidos actuales de la mesa */}
            <section className="orders-section">
                <div className="section-header">
                    <h2>Pedidos de {mesa ? mesa.numero_mesa : "la mesa"}</h2>
                    {mesa && (
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={cargandoPedidos}
                            onClick={() => cargarPedidosMesa(mesa.id)}
                        >
                            <RefreshCw size={14} />
                            <span>{cargandoPedidos ? "Actualizando..." : "Actualizar"}</span>
                        </button>
                    )}
                </div>

                {!mesa ? (
                    <div className="card empty-state">
                        Valida una mesa QR para ver sus pedidos activos.
                    </div>
                ) : cargandoPedidos && pedidosMesa.length === 0 ? (
                    <div className="card empty-state">Cargando pedidos de la mesa...</div>
                ) : pedidosMesa.length === 0 ? (
                    <div className="card empty-state">
                        Aún no hay pedidos registrados para {mesa.numero_mesa}.
                    </div>
                ) : (
                    <div className="orders-grid">
                        {pedidosMesa.map((pedido) => (
                            <article key={pedido.id} className="order-card">
                                <div className="order-head">
                                    <div>
                                        <div className="order-id">
                                            Pedido #{pedido.id}
                                            {pedido.cliente_nombre
                                                ? ` · ${pedido.cliente_nombre}`
                                                : ""}
                                        </div>
                                        <div className="order-meta">
                                            {formatearHora(pedido.creado_en)}
                                        </div>
                                    </div>
                                    <span className={`badge badge-${pedido.estado}`}>
                                        {ESTADO_LABELS[pedido.estado] || pedido.estado}
                                    </span>
                                </div>

                                <ul className="order-items-list">
                                    {(pedido.items || []).map((item) => (
                                        <li key={item.id} className="order-item-row">
                                            <div>
                                                <strong>{item.cantidad}x</strong>{" "}
                                                {mapaPlatos.get(Number(item.plato_id)) ||
                                                    `Plato #${item.plato_id}`}
                                                {item.observaciones && (
                                                    <div className="order-item-note">
                                                        Nota: {item.observaciones}
                                                    </div>
                                                )}
                                            </div>
                                            <span>{formatearPrecio(item.subtotal)}</span>
                                        </li>
                                    ))}
                                </ul>

                                {pedido.notas && (
                                    <div className="order-note-box">
                                        <strong>Notas:</strong> {pedido.notas}
                                    </div>
                                )}

                                <div className="order-footer">
                                    <span>Total</span>
                                    <span>{formatearPrecio(pedido.total)}</span>
                                </div>

                                {pedido.estado === "pendiente" && (
                                    <button
                                        type="button"
                                        className="btn btn-yape btn-sm btn-full"
                                        onClick={() => setYapePedido(pedido)}
                                    >
                                        <QrCode size={15} />
                                        <span>Pagar con Yape ({formatearPrecio(pedido.total)})</span>
                                    </button>
                                )}

                                {pedido.estado === "pendiente_caja" && (
                                    <div className="cash-notice-box">
                                        <Banknote size={16} />
                                        <span>
                                            Acércate a <strong>Caja del primer piso</strong> para pagar{" "}
                                            <strong>{formatearPrecio(pedido.total)}</strong> en efectivo y enviarlo a Cocina.
                                        </span>
                                    </div>
                                )}

                                {ESTADOS_CON_BOLETA.has(pedido.estado) && (
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm btn-full"
                                        onClick={() => setBoletaPedido(pedido)}
                                    >
                                        <ReceiptText size={15} />
                                        <span>Ver Boleta</span>
                                    </button>
                                )}
                            </article>
                        ))}
                    </div>
                )}
            </section>

            {/* Barra flotante de carrito mejorada para teléfono */}
            {totalItemsCarrito > 0 && (
                <div className="mobile-cart-bar-wrap">
                    <button
                        type="button"
                        className="mobile-cart-bar mobile-cart-bar-amber"
                        onClick={() => setCarritoMovilAbierto(true)}
                    >
                        <span className="mobile-cart-count">{totalItemsCarrito}</span>
                        <span className="mobile-cart-label">
                            <ShoppingBag size={16} />
                            <span>Ver tu carrito</span>
                        </span>
                        <span className="mobile-cart-total">
                            {formatearPrecio(totalCarrito)}
                        </span>
                    </button>
                </div>
            )}

            {/* Bottom Sheet Drawer del carrito en teléfono */}
            {carritoMovilAbierto && (
                <div
                    className="cart-sheet-backdrop"
                    onClick={() => setCarritoMovilAbierto(false)}
                >
                    <div
                        className="cart-sheet"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Tu pedido"
                    >
                        <div className="cart-sheet-handle" />
                        <div className="section-header" style={{ marginBottom: "0.75rem" }}>
                            <h2 className="cart-heading">
                                <ShoppingBag size={18} />
                                <span>Tu pedido ({totalItemsCarrito})</span>
                            </h2>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setCarritoMovilAbierto(false)}
                            >
                                <X size={15} />
                                <span>Cerrar</span>
                            </button>
                        </div>
                        {contenidoCarrito}
                    </div>
                </div>
            )}

            {/* Botón flotante y modal del Mesero Virtual IA */}
            <button
                type="button"
                className={`ia-fab ${totalItemsCarrito > 0 ? "ia-fab-raised" : ""}`}
                onClick={() => setChatIaAbierto(true)}
                aria-label="Abrir Asistente IA del restaurante"
            >
                <Bot size={18} strokeWidth={2} aria-hidden="true" />
                <span>Mesero IA</span>
            </button>

            <ChatIA
                abierto={chatIaAbierto}
                onCerrar={() => setChatIaAbierto(false)}
                mesaNombre={mesa?.numero_mesa}
                clienteNombre={clienteNombre}
                menu={menu}
                onAgregarPlato={mesa ? agregarAlCarrito : null}
            />

            {/* Modal obligatorio de Nombre y DNI al escanear el QR */}
            {mesa && modalNombreAbierto && (
                <div className="welcome-backdrop">
                    <div
                        className="welcome-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="welcome-mesa-title"
                    >
                        <div className="welcome-top">
                            <div className="welcome-logo-box">
                                <img
                                    src="/logo-el-sazon.jpg"
                                    alt="Logo El Sazón"
                                    className="welcome-logo-img"
                                />
                            </div>
                            <span className="welcome-mesa-badge">
                                <QrCode size={13} />
                                <span>
                                    {mesa.numero_mesa} · {mesa.codigo_qr}
                                </span>
                            </span>
                            <h2 id="welcome-mesa-title" className="welcome-title">
                                ¡Bienvenido a El Sazón!
                            </h2>
                            <p className="welcome-subtitle">
                                Estás en <strong>{mesa.numero_mesa}</strong>. Ingresa tu DNI y nombre para identificar tu pedido y emitir tu boleta automáticamente.
                            </p>
                        </div>

                        <form className="welcome-form" onSubmit={guardarDatosCliente}>
                            <div>
                                <label className="welcome-label" htmlFor="cliente-dni-input">
                                    DNI (8 dígitos) *
                                </label>
                                <div className="welcome-input-wrap">
                                    <IdCard
                                        size={16}
                                        className="welcome-input-icon"
                                        aria-hidden="true"
                                    />
                                    <input
                                        id="cliente-dni-input"
                                        className="input welcome-input"
                                        type="text"
                                        inputMode="numeric"
                                        pattern="\d{8}"
                                        maxLength={8}
                                        required
                                        autoFocus
                                        placeholder="Ej. 74859612"
                                        value={dniDraft}
                                        onChange={(e) => {
                                            const soloDigitos = e.target.value
                                                .replace(/\D/g, "")
                                                .slice(0, 8);
                                            setDniDraft(soloDigitos);
                                            setErrorRegistro("");
                                        }}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="welcome-label" htmlFor="cliente-nombre-input">
                                    Nombre completo *
                                </label>
                                <div className="welcome-input-wrap">
                                    <User
                                        size={16}
                                        className="welcome-input-icon"
                                        aria-hidden="true"
                                    />
                                    <input
                                        id="cliente-nombre-input"
                                        className="input welcome-input"
                                        type="text"
                                        required
                                        maxLength={80}
                                        placeholder="Ej. Carlos Mendoza"
                                        value={nombreDraft}
                                        onChange={(e) => {
                                            setNombreDraft(e.target.value);
                                            setErrorRegistro("");
                                        }}
                                    />
                                </div>
                            </div>

                            {errorRegistro && (
                                <div className="alert alert-error" style={{ marginBottom: 0 }}>
                                    <span>{errorRegistro}</span>
                                </div>
                            )}

                            <button
                                type="submit"
                                className="btn btn-amber btn-full"
                                disabled={!/^\d{8}$/.test(dniDraft) || !nombreDraft.trim()}
                            >
                                <span>Ingresar a la carta</span>
                                <ArrowRight size={16} />
                            </button>

                            {clienteNombre && /^\d{8}$/.test(clienteDni) && (
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm btn-full"
                                    onClick={() => setModalNombreAbierto(false)}
                                >
                                    Cancelar
                                </button>
                            )}
                        </form>
                    </div>
                </div>
            )}

            {/* Modal de aviso cuando elige Pagar en Efectivo en Caja */}
            {efectivoPedido && (
                <div
                    className="welcome-backdrop"
                    onClick={() => setEfectivoPedido(null)}
                >
                    <div
                        className="welcome-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Pago en Efectivo en Caja"
                    >
                        <div className="welcome-top">
                            <div className="welcome-icon">
                                <Banknote size={26} />
                            </div>
                            <span className="welcome-mesa-badge">
                                Pedido #{efectivoPedido.id} · {mesa?.numero_mesa}
                            </span>
                            <h2 className="welcome-title">Acércate a Caja del 1er piso</h2>
                            <p className="welcome-subtitle">
                                Indica tu número de pedido <strong>#{efectivoPedido.id}</strong> y cancela{" "}
                                <strong>{formatearPrecio(efectivoPedido.total)}</strong> en efectivo. Apenas Caja confirme el cobro, tu pedido pasará automáticamente a Cocina.
                            </p>
                        </div>
                        <div className="welcome-form">
                            <button
                                type="button"
                                className="btn btn-dark btn-full"
                                onClick={() => setEfectivoPedido(null)}
                            >
                                Entendido, volver a mi mesa
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <YapePagoModal
                pedido={yapePedido}
                mesaId={mesa?.id}
                numeroMesa={mesa?.numero_mesa}
                onCerrar={() => setYapePedido(null)}
                onPagoConfirmado={(pedidoPagado) => {
                    setPedidosMesa((prev) =>
                        prev.map((p) =>
                            Number(p.id) === Number(pedidoPagado.id) ? pedidoPagado : p
                        )
                    );
                    setFeedback({
                        type: "success",
                        message: `¡Pago verificado! Tu pedido #${pedidoPagado.id} pasó a Cocina.`,
                    });
                }}
                onVerBoleta={(pedidoPagado) => setBoletaPedido(pedidoPagado)}
            />

            <BoletaModal
                pedido={boletaPedido}
                mapaPlatos={mapaPlatos}
                numeroMesaFallback={mesa?.numero_mesa}
                onCerrar={() => setBoletaPedido(null)}
            />
        </div>
    );
}
