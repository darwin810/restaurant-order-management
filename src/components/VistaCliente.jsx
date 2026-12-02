import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    AlertCircle,
    ArrowRight,
    Banknote,
    BellRing,
    Bot,
    Check,
    ClipboardList,
    Clock,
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
    Trash2,
    User,
    Users,
    UtensilsCrossed,
    X,
} from "lucide-react";
import {
    crearPedido,
    llamarMesero,
    obtenerMenu,
    obtenerMesaPorQR,
    obtenerMesas,
    obtenerPedidosPorMesa,
    validarCupon,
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

const FILTROS_MIS_PEDIDOS = [
    { value: "todos", label: "Todos" },
    { value: "por_pagar", label: "Por pagar" },
    { value: "en_curso", label: "En cocina" },
    { value: "entregado", label: "Entregados" },
];

function pasoProgresoPedido(estado) {
    if (estado === "pendiente" || estado === "pendiente_caja") return 1;
    if (estado === "pagado") return 2;
    if (estado === "en_preparacion" || estado === "listo") return 3;
    if (estado === "entregado") return 4;
    return 0;
}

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
        // ignorar si localStorage está restringido
    }
}

function generarSesionId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return `ses_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
    }
    return `ses_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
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
    const clienteStorageKey = `restaurante_cliente_v3_${codigoQrActivo}`;
    const carritoStorageKey = `restaurante_carrito_v3_${codigoQrActivo}`;
    const notasStorageKey = `restaurante_notas_v3_${codigoQrActivo}`;

    const inicialesCliente = useMemo(() => {
        const saved = leerJsonLocal(clienteStorageKey, {
            nombre: "",
            dni: "",
            sesion_id: "",
        });
        return {
            nombre: typeof saved?.nombre === "string" ? saved.nombre.trim() : "",
            dni: typeof saved?.dni === "string" ? saved.dni.trim() : "",
            sesion_id:
                typeof saved?.sesion_id === "string" ? saved.sesion_id.trim() : "",
        };
    }, [clienteStorageKey]);

    // Sub-navegación limpia del Cliente: "carta" | "carrito" (móvil) | "pedidos"
    const [seccionActiva, setSeccionActiva] = useState("carta");
    const [filtroPedidos, setFiltroPedidos] = useState("todos");

    const [clienteNombre, setClienteNombre] = useState(inicialesCliente.nombre);
    const [clienteDni, setClienteDni] = useState(inicialesCliente.dni);
    const [sesionId, setSesionId] = useState(inicialesCliente.sesion_id);
    const [nombreDraft, setNombreDraft] = useState("");
    const [dniDraft, setDniDraft] = useState("");
    const [errorRegistro, setErrorRegistro] = useState("");
    // Siempre solicitar Nombre y DNI al entrar (aunque existan datos guardados en cookies/localStorage)
    const [modalNombreAbierto, setModalNombreAbierto] = useState(true);
    const [registroConfirmadoEnVisita, setRegistroConfirmadoEnVisita] = useState(false);

    // Cupón de descuento real validado en Neon DB (ej. SAZON10-0009, BIENVENIDO15)
    const [cuponInput, setCuponInput] = useState("");
    const [cuponAplicado, setCuponAplicado] = useState(null); // { codigo, porcentaje }
    const [validandoCupon, setValidandoCupon] = useState(false);
    const [cuponFeedback, setCuponFeedback] = useState(null);

    // Botón "Llamar al mesero"
    const [modalLlamarAbierto, setModalLlamarAbierto] = useState(false);
    const [motivoLlamada, setMotivoLlamada] = useState("");
    const [llamandoMesero, setLlamandoMesero] = useState(false);

    const [boletaPedido, setBoletaPedido] = useState(null);
    const [yapePedido, setYapePedido] = useState(null);
    const [efectivoPedido, setEfectivoPedido] = useState(null);
    const [metodoEnviando, setMetodoEnviando] = useState("");
    const [chatIaAbierto, setChatIaAbierto] = useState(false);

    const [mesa, setMesa] = useState(null);
    const [mesaError, setMesaError] = useState("");
    const [cargandoMesa, setCargandoMesa] = useState(true);
    const [mesasLibresSugeridas, setMesasLibresSugeridas] = useState([]);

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
    const [enviando, setEnviando] = useState(false);
    const [feedback, setFeedback] = useState(null);

    const [pedidosMesa, setPedidosMesa] = useState([]);
    const [cargandoPedidos, setCargandoPedidos] = useState(false);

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

    const mapaPlatosCompleto = useMemo(() => {
        const mapa = new Map();
        for (const plato of menu) {
            mapa.set(Number(plato.id), plato);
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

    const pedidosActivosCount = useMemo(
        () =>
            pedidosMesa.filter(
                (p) => p.estado !== "entregado" && p.estado !== "cancelado"
            ).length,
        [pedidosMesa]
    );

    const pedidosFiltrados = useMemo(() => {
        if (filtroPedidos === "todos") return pedidosMesa;
        if (filtroPedidos === "por_pagar") {
            return pedidosMesa.filter(
                (p) => p.estado === "pendiente" || p.estado === "pendiente_caja"
            );
        }
        if (filtroPedidos === "en_curso") {
            return pedidosMesa.filter((p) =>
                ["pagado", "en_preparacion", "listo"].includes(p.estado)
            );
        }
        return pedidosMesa.filter((p) => p.estado === filtroPedidos);
    }, [pedidosMesa, filtroPedidos]);

    const cargarPedidosMesa = useCallback(
        async (mesaId, sesionActual, silencioso = false) => {
            if (!sesionActual) {
                setPedidosMesa([]);
                return;
            }
            if (!silencioso) setCargandoPedidos(true);
            try {
                const lista = await obtenerPedidosPorMesa(mesaId, sesionActual);
                setPedidosMesa(lista);
            } catch (err) {
                if (!silencioso) {
                    setFeedback({ type: "error", message: err.message });
                }
            } finally {
                if (!silencioso) setCargandoPedidos(false);
            }
        },
        []
    );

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

    const mesaBloqueadaPorOcupada = Boolean(
        mesa &&
            mesa.estado === "ocupada" &&
            (!sesionId || !mesa.sesion_activa || mesa.sesion_activa !== sesionId)
    );

    const cargarMesaActual = useCallback(async () => {
        setCargandoMesa(true);
        setMesaError("");
        try {
            const mesaData = await obtenerMesaPorQR(codigoQrActivo);
            setMesa(mesaData);
        } catch (err) {
            setMesa(null);
            setMesaError(err.message);
        } finally {
            setCargandoMesa(false);
        }
    }, [codigoQrActivo]);

    useEffect(() => {
        cargarMesaActual();
    }, [cargarMesaActual]);

    // Si la mesa escaneada está ocupada por otro cliente, cargar las mesas libres disponibles
    useEffect(() => {
        if (!mesaBloqueadaPorOcupada) {
            setMesasLibresSugeridas([]);
            return undefined;
        }
        let activo = true;
        obtenerMesas()
            .then((lista) => {
                if (!activo || !Array.isArray(lista)) return;
                setMesasLibresSugeridas(
                    lista.filter((m) => m.estado === "libre" && m.id !== mesa?.id)
                );
            })
            .catch(() => {
                if (activo) setMesasLibresSugeridas([]);
            });
        return () => {
            activo = false;
        };
    }, [mesaBloqueadaPorOcupada, mesa?.id]);

    // Cargar únicamente los pedidos de la sesión actual del cliente
    useEffect(() => {
        if (!mesa?.id || mesaBloqueadaPorOcupada) return;
        cargarPedidosMesa(mesa.id, sesionId, false);
    }, [mesa?.id, sesionId, mesaBloqueadaPorOcupada, cargarPedidosMesa]);

    // Auto-refrescar "Mis Pedidos" cada 6s mientras el cliente está viendo su seguimiento
    useEffect(() => {
        if (!mesa?.id || !sesionId || seccionActiva !== "pedidos") return undefined;
        const timer = window.setInterval(() => {
            cargarPedidosMesa(mesa.id, sesionId, true);
        }, 6000);
        return () => window.clearInterval(timer);
    }, [mesa?.id, sesionId, seccionActiva, cargarPedidosMesa]);

    const agregarAlCarrito = useCallback((plato, cantidadAgregar = 1, notaInicial = "") => {
        const platoId = Number(plato.id);
        const cant = Math.max(1, Number(cantidadAgregar) || 1);
        const notaLimpia = typeof notaInicial === "string" ? notaInicial.trim() : "";
        const tieneLimiteStock =
            plato.stock !== null && plato.stock !== undefined && Number.isFinite(Number(plato.stock));
        const stockMax = tieneLimiteStock ? Number(plato.stock) : Infinity;

        if (stockMax <= 0) {
            setFeedback({
                type: "error",
                message: `Lo sentimos, "${plato.nombre}" se encuentra agotado hoy.`,
            });
            return;
        }

        let excedioStock = false;
        setCarrito((prev) => {
            const idx = prev.findIndex((item) => Number(item.plato_id) === platoId);
            if (idx >= 0) {
                const nuevaCant = prev[idx].cantidad + cant;
                if (nuevaCant > stockMax) {
                    excedioStock = true;
                    return prev;
                }
                const copia = [...prev];
                copia[idx] = {
                    ...copia[idx],
                    cantidad: nuevaCant,
                    stock: tieneLimiteStock ? stockMax : null,
                    imagen_url: plato.imagen_url ?? copia[idx].imagen_url ?? null,
                    observaciones: notaLimpia || copia[idx].observaciones || "",
                };
                return copia;
            }
            if (cant > stockMax) {
                excedioStock = true;
                return prev;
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
                    stock: tieneLimiteStock ? stockMax : null,
                    cantidad: cant,
                    observaciones: notaLimpia,
                },
            ];
        });
        if (excedioStock) {
            setFeedback({
                type: "error",
                message: `Solo quedan ${stockMax} unidades disponibles de "${plato.nombre}".`,
            });
            return;
        }
        setRecienteAgregadoId(platoId);
        window.setTimeout(() => {
            setRecienteAgregadoId((curr) => (curr === platoId ? null : curr));
        }, 700);
        setFeedback(null);
    }, []);

    const quitarPlatoPorId = useCallback((platoId) => {
        setCarrito((prev) => prev.filter((item) => Number(item.plato_id) !== Number(platoId)));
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
        setCuponAplicado(null);
        setCuponInput("");
        setCuponFeedback(null);
    };

    const totalItemsCarrito = useMemo(
        () => carrito.reduce((acc, item) => acc + item.cantidad, 0),
        [carrito]
    );

    const subtotalCarrito = useMemo(
        () =>
            Math.round(
                carrito.reduce(
                    (acc, item) => acc + item.precio_unitario * item.cantidad,
                    0
                ) * 100
            ) / 100,
        [carrito]
    );

    const descuentoCarrito = useMemo(() => {
        if (!cuponAplicado?.porcentaje || subtotalCarrito <= 0) return 0;
        return Math.round(subtotalCarrito * (cuponAplicado.porcentaje / 100) * 100) / 100;
    }, [cuponAplicado, subtotalCarrito]);

    const totalCarrito = useMemo(
        () => Math.max(0, Math.round((subtotalCarrito - descuentoCarrito) * 100) / 100),
        [subtotalCarrito, descuentoCarrito]
    );

    const aplicarCupon = async () => {
        const codigo = cuponInput.trim().toUpperCase();
        if (!codigo) {
            setCuponFeedback({ type: "error", message: "Ingresa el código de tu cupón." });
            return;
        }
        setValidandoCupon(true);
        setCuponFeedback(null);
        try {
            const resp = await validarCupon(codigo);
            setCuponAplicado({ codigo: resp.codigo, porcentaje: resp.porcentaje });
            setCuponInput(resp.codigo);
            setCuponFeedback({
                type: "success",
                message: resp.mensaje || `Cupón ${resp.codigo} aplicado (-${resp.porcentaje}%).`,
            });
        } catch (err) {
            setCuponAplicado(null);
            setCuponFeedback({ type: "error", message: err.message });
        } finally {
            setValidandoCupon(false);
        }
    };

    const quitarCupon = () => {
        setCuponAplicado(null);
        setCuponInput("");
        setCuponFeedback(null);
    };

    const enviarLlamadaMesero = async (motivoElegido) => {
        if (!mesa || llamandoMesero) return;
        setLlamandoMesero(true);
        setFeedback(null);
        try {
            await llamarMesero(mesa.id, {
                cliente_nombre: clienteNombre || undefined,
                motivo: motivoElegido || motivoLlamada.trim() || "Solicita asistencia en mesa",
            });
            setModalLlamarAbierto(false);
            setMotivoLlamada("");
            setFeedback({
                type: "success",
                message: `Llamada enviada desde ${mesa.numero_mesa}. Un mesero irá en un momento.`,
            });
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setLlamandoMesero(false);
        }
    };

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

        // Si la mesa está libre o cambió de DNI, crea nueva sesión limpia y vacía el carrito anterior
        const mismaSesionOcupada =
            mesa?.estado === "ocupada" &&
            sesionId &&
            mesa?.sesion_activa === sesionId &&
            clienteDni === dniLimpio;
        const nuevaSesion = mismaSesionOcupada ? sesionId : generarSesionId();

        if (!mismaSesionOcupada) {
            setCarrito([]);
            setNotasPedido("");
            setPedidosMesa([]);
            setCuponAplicado(null);
            setCuponInput("");
            setCuponFeedback(null);
        }

        setErrorRegistro("");
        setClienteNombre(nombreLimpio);
        setClienteDni(dniLimpio);
        setSesionId(nuevaSesion);
        setRegistroConfirmadoEnVisita(true);
        setModalNombreAbierto(false);
        guardarJsonLocal(clienteStorageKey, {
            nombre: nombreLimpio,
            dni: dniLimpio,
            sesion_id: nuevaSesion,
        });
    };

    const iniciarNuevoCliente = () => {
        setClienteNombre("");
        setClienteDni("");
        setSesionId("");
        setNombreDraft("");
        setDniDraft("");
        setCarrito([]);
        setNotasPedido("");
        setPedidosMesa([]);
        setFeedback(null);
        setErrorRegistro("");
        try {
            window.localStorage.removeItem(clienteStorageKey);
            window.localStorage.removeItem(carritoStorageKey);
            window.localStorage.removeItem(notasStorageKey);
        } catch {
            // ignorar
        }
        setSeccionActiva("carta");
        setModalNombreAbierto(true);
    };

    const abrirEditorNombre = () => {
        setNombreDraft(clienteNombre);
        setDniDraft(clienteDni);
        setErrorRegistro("");
        setModalNombreAbierto(true);
    };

    const enviarPedido = async (metodoPago = "yape") => {
        if (!mesa || carrito.length === 0) return;
        if (!clienteNombre.trim() || !/^\d{8}$/.test(clienteDni) || !sesionId) {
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
                sesion_id: sesionId,
                metodo_pago: metodoPago,
                cupon_codigo: cuponAplicado?.codigo || undefined,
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
            setCuponAplicado(null);
            setCuponInput("");
            setCuponFeedback(null);
            setMesa((prev) =>
                prev
                    ? {
                          ...prev,
                          estado: "ocupada",
                          sesion_activa: prev.sesion_activa || sesionId,
                      }
                    : prev
            );
            setSeccionActiva("pedidos");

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
            await cargarPedidosMesa(mesa.id, sesionId, false);
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setEnviando(false);
            setMetodoEnviando("");
        }
    };

    const cambiarSeccion = (nuevaSeccion) => {
        setSeccionActiva(nuevaSeccion);
        window.scrollTo({ top: 0, behavior: "smooth" });
        if (nuevaSeccion === "pedidos" && mesa?.id && sesionId) {
            cargarPedidosMesa(mesa.id, sesionId, false);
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
                        Explora la carta y toca <strong>Ordenar</strong> en los platos que desees pedir.
                    </p>
                    <button
                        type="button"
                        className="btn btn-amber btn-sm"
                        style={{ marginTop: "0.4rem" }}
                        onClick={() => cambiarSeccion("carta")}
                    >
                        <UtensilsCrossed size={15} />
                        <span>Ver la Carta</span>
                    </button>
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

                        <div className="coupon-box">
                            <div className="coupon-input-row">
                                <input
                                    className="input coupon-input"
                                    type="text"
                                    maxLength={24}
                                    placeholder="Código de descuento (ej. SAZON10-0001)"
                                    value={cuponInput}
                                    disabled={Boolean(cuponAplicado)}
                                    onChange={(e) =>
                                        setCuponInput(e.target.value.toUpperCase())
                                    }
                                />
                                {cuponAplicado ? (
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        onClick={quitarCupon}
                                    >
                                        Quitar
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        className="btn btn-dark btn-sm"
                                        disabled={validandoCupon}
                                        onClick={aplicarCupon}
                                    >
                                        {validandoCupon ? "Validando..." : "Aplicar"}
                                    </button>
                                )}
                            </div>
                            {cuponFeedback && (
                                <div
                                    className={`coupon-msg ${
                                        cuponFeedback.type === "success"
                                            ? "coupon-msg-ok"
                                            : "coupon-msg-err"
                                    }`}
                                >
                                    {cuponFeedback.message}
                                </div>
                            )}
                        </div>

                        <div className="cart-totals-box">
                            <div className="cart-total-sub">
                                <span>Platos seleccionados</span>
                                <span>{totalItemsCarrito}</span>
                            </div>
                            {descuentoCarrito > 0 && cuponAplicado && (
                                <>
                                    <div className="cart-total-sub">
                                        <span>Subtotal</span>
                                        <span>{formatearPrecio(subtotalCarrito)}</span>
                                    </div>
                                    <div className="cart-total-sub coupon-discount-row">
                                        <span>
                                            Descuento ({cuponAplicado.codigo} ·{" "}
                                            {cuponAplicado.porcentaje}%)
                                        </span>
                                        <span>-{formatearPrecio(descuentoCarrito)}</span>
                                    </div>
                                </>
                            )}
                            <div className="total-row">
                                <span>Total a pagar</span>
                                <span className="total-amount">
                                    {formatearPrecio(totalCarrito)}
                                </span>
                            </div>
                        </div>

                        <div className="cart-pay-title">
                            Elige cómo pagar para enviar a Cocina:
                        </div>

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

    if (!cargandoMesa && mesaBloqueadaPorOcupada) {
        return (
            <div className="mesa-ocupada-screen">
                <div className="card mesa-ocupada-card">
                    <div className="welcome-logo-box">
                        <img
                            src="/logo-el-sazon.jpg"
                            alt="Logo El Sazón"
                            className="welcome-logo-img"
                        />
                    </div>

                    <div className="mesa-ocupada-icon" aria-hidden="true">
                        <AlertCircle size={34} strokeWidth={2} />
                    </div>

                    <span className="badge badge-ocupada">
                        {mesa.numero_mesa} · Ocupada
                    </span>

                    <h2 className="mesa-ocupada-title">
                        Lo sentimos, {mesa.numero_mesa} está ocupada
                    </h2>
                    <p className="mesa-ocupada-desc">
                        Esta mesa ya está siendo atendida en este momento. Por favor, busca otra mesa disponible o consulta con nuestro mesero.
                    </p>

                    <div className="mesas-libres-box">
                        <span className="mesas-libres-label">
                            Mesas disponibles ahora:
                        </span>
                        {mesasLibresSugeridas.length > 0 ? (
                            <div className="mesas-libres-chips">
                                {mesasLibresSugeridas.map((m) => (
                                    <span key={m.id} className="mesa-libre-chip">
                                        <Users size={13} />
                                        <span>
                                            {m.numero_mesa} ({m.capacidad} pers.)
                                        </span>
                                    </span>
                                ))}
                            </div>
                        ) : (
                            <p className="mesa-meta">
                                En este momento no figuran mesas libres. Consulta con el personal en salón.
                            </p>
                        )}
                    </div>

                    <button
                        type="button"
                        className="btn btn-dark btn-full"
                        onClick={cargarMesaActual}
                    >
                        <RefreshCw size={16} />
                        <span>Volver a verificar disponibilidad</span>
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="cliente-page cliente-with-bottom-nav">
            {/* Cabecera compacta de Mesa + Sub-navegación escritorio */}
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
                                <button
                                    type="button"
                                    className="meta-chip meta-chip-call"
                                    onClick={() => setModalLlamarAbierto(true)}
                                >
                                    <BellRing size={12} />
                                    <span>Llamar mesero</span>
                                </button>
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

                {/* Navegación interna del Cliente en escritorio */}
                <div className="cliente-subnav-desktop" role="tablist" aria-label="Secciones del cliente">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={seccionActiva !== "pedidos"}
                        className={`cliente-subtab ${seccionActiva !== "pedidos" ? "active" : ""}`}
                        onClick={() => cambiarSeccion("carta")}
                    >
                        <UtensilsCrossed size={15} />
                        <span>Carta</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={seccionActiva === "pedidos"}
                        className={`cliente-subtab ${seccionActiva === "pedidos" ? "active" : ""}`}
                        onClick={() => cambiarSeccion("pedidos")}
                    >
                        <ClipboardList size={15} />
                        <span>Mis Pedidos</span>
                        {pedidosMesa.length > 0 && (
                            <span
                                className={`subtab-badge ${
                                    pedidosActivosCount > 0 ? "active-count" : ""
                                }`}
                            >
                                {pedidosMesa.length}
                            </span>
                        )}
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

            {/* SECCIÓN 1: CARTA (+ Carrito lateral en escritorio) */}
            {seccionActiva === "carta" && (
                <div className="cliente-grid">
                    <section className="menu-showcase">
                        <div className="catalog-header">
                            <h2 className="catalog-title">
                                Carta de <span className="catalog-title-accent">El Sazón</span>
                            </h2>
                            <p className="catalog-subtitle">
                                Platos gourmet preparados al momento para{" "}
                                {mesa ? mesa.numero_mesa : "tu mesa"}
                            </p>

                            <div className="catalog-search-wrap">
                                <Search
                                    size={16}
                                    className="foodie-search-icon"
                                    aria-hidden="true"
                                />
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
                                    const tieneStock =
                                        plato.stock !== null && plato.stock !== undefined;
                                    const stockRestante = tieneStock ? Number(plato.stock) : null;
                                    const agotado = tieneStock && stockRestante <= 0;

                                    return (
                                        <article
                                            key={plato.id}
                                            className={`product-card-v2 ${
                                                agotado ? "product-agotado" : ""
                                            }`}
                                        >
                                            <div className="product-media-v2">
                                                <DishImage
                                                    src={plato.imagen_url}
                                                    alt={plato.nombre}
                                                    categoria={plato.categoria}
                                                    className="product-img-v2"
                                                />
                                                {agotado ? (
                                                    <span className="product-qty-badge product-badge-agotado">
                                                        Agotado
                                                    </span>
                                                ) : enCarrito > 0 ? (
                                                    <span className="product-qty-badge">
                                                        {enCarrito} en carrito
                                                    </span>
                                                ) : tieneStock && stockRestante <= 5 ? (
                                                    <span className="product-qty-badge product-badge-low">
                                                        Quedan {stockRestante}
                                                    </span>
                                                ) : null}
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
                                                    disabled={!mesa || agotado}
                                                    onClick={() => agregarAlCarrito(plato)}
                                                >
                                                    {agotado ? (
                                                        <span>Agotado</span>
                                                    ) : recienAgregado ? (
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
            )}

            {/* SECCIÓN 2: CARRITO DEDICADO (Móvil) */}
            {seccionActiva === "carrito" && (
                <section className="cliente-dedicated-section">
                    <div className="card cart-dedicated-card">
                        <div className="section-header">
                            <div>
                                <h2 className="cart-heading">
                                    <ShoppingBag size={19} />
                                    <span>Tu Carrito</span>
                                </h2>
                                <p className="mesa-meta">
                                    Revisa tus platos, añade notas para cocina y elige tu método de pago.
                                </p>
                            </div>
                            <span className="cart-badge-count">
                                {totalItemsCarrito}{" "}
                                {totalItemsCarrito === 1 ? "ítem" : "ítems"}
                            </span>
                        </div>
                        {contenidoCarrito}
                    </div>
                </section>
            )}

            {/* SECCIÓN 3: APARTADO ESPECÍFICO DE MIS PEDIDOS (PLATOS SOLICITADOS) */}
            {seccionActiva === "pedidos" && (
                <section className="cliente-dedicated-section">
                    <div className="card mis-pedidos-header-card">
                        <div className="section-header">
                            <div>
                                <h2 className="cart-heading">
                                    <ClipboardList size={20} />
                                    <span>
                                        Mis Pedidos · {mesa ? mesa.numero_mesa : "Mesa"}
                                    </span>
                                </h2>
                                <p className="mesa-meta">
                                    Seguimiento en vivo de todos los platos que solicitaste.
                                </p>
                            </div>

                            <div className="toolbar-actions">
                                <button
                                    type="button"
                                    className="btn btn-amber btn-sm"
                                    onClick={() => cambiarSeccion("carta")}
                                >
                                    <Plus size={14} />
                                    <span>Pedir más</span>
                                </button>
                                {mesa && (
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        disabled={cargandoPedidos}
                                        onClick={() =>
                                            cargarPedidosMesa(mesa.id, sesionId, false)
                                        }
                                    >
                                        <RefreshCw
                                            size={14}
                                            className={cargandoPedidos ? "spin-icon" : ""}
                                        />
                                        <span>Actualizar</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="category-pills" style={{ marginBottom: 0 }}>
                            {FILTROS_MIS_PEDIDOS.map((f) => (
                                <button
                                    key={f.value}
                                    type="button"
                                    className={`pill ${filtroPedidos === f.value ? "active" : ""}`}
                                    onClick={() => setFiltroPedidos(f.value)}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {!mesa ? (
                        <div className="card empty-state">
                            Valida una mesa QR para ver tus pedidos.
                        </div>
                    ) : cargandoPedidos && pedidosMesa.length === 0 ? (
                        <div className="card empty-state">Cargando tus pedidos...</div>
                    ) : pedidosFiltrados.length === 0 ? (
                        <div className="card empty-cart-box">
                            <div className="empty-cart-icon">
                                <ClipboardList size={26} />
                            </div>
                            <p className="empty-cart-title">
                                {filtroPedidos === "todos"
                                    ? "Aún no has solicitado platos"
                                    : "No hay pedidos en esta categoría"}
                            </p>
                            <p className="empty-cart-sub">
                                Ve a la carta para elegir tus platos favoritos de El Sazón.
                            </p>
                            <button
                                type="button"
                                className="btn btn-amber btn-sm"
                                style={{ marginTop: "0.4rem" }}
                                onClick={() => cambiarSeccion("carta")}
                            >
                                <UtensilsCrossed size={15} />
                                <span>Ir a la Carta</span>
                            </button>
                        </div>
                    ) : (
                        <div className="orders-grid">
                            {pedidosFiltrados.map((pedido) => {
                                const paso = pasoProgresoPedido(pedido.estado);
                                const esEfectivo = pedido.metodo_pago === "efectivo";
                                const cancelado = pedido.estado === "cancelado";

                                return (
                                    <article key={pedido.id} className="order-card my-order-card">
                                        <div className="order-head">
                                            <div>
                                                <div className="order-id">
                                                    Pedido #{pedido.id}
                                                    {pedido.cliente_nombre
                                                        ? ` · ${pedido.cliente_nombre}`
                                                        : ""}
                                                </div>
                                                <div className="mesa-chips" style={{ marginTop: "0.28rem" }}>
                                                    <span className="meta-chip">
                                                        <Clock size={11} />
                                                        <span>{formatearHora(pedido.creado_en)}</span>
                                                    </span>
                                                    <span className="meta-chip">
                                                        {esEfectivo ? (
                                                            <Banknote size={11} />
                                                        ) : (
                                                            <Smartphone size={11} />
                                                        )}
                                                        <span>{esEfectivo ? "Efectivo" : "Yape"}</span>
                                                    </span>
                                                </div>
                                            </div>
                                            <span className={`badge badge-${pedido.estado}`}>
                                                {ESTADO_LABELS[pedido.estado] || pedido.estado}
                                            </span>
                                        </div>

                                        {/* Barra de progreso visual de 4 pasos */}
                                        {!cancelado && (
                                            <div className="order-stepper" aria-label="Progreso del pedido">
                                                {[
                                                    { n: 1, label: "Pedido" },
                                                    { n: 2, label: "Pagado" },
                                                    { n: 3, label: "Cocina" },
                                                    { n: 4, label: "Entregado" },
                                                ].map((st) => (
                                                    <div
                                                        key={st.n}
                                                        className={`stepper-step ${
                                                            paso >= st.n ? "done" : ""
                                                        }`}
                                                    >
                                                        <span className="stepper-dot" />
                                                        <span className="stepper-label">
                                                            {st.label}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {/* Lista de platos solicitados con foto miniatura */}
                                        <div className="ordered-dishes-list">
                                            {(pedido.items || []).map((item) => {
                                                const platoInfo = mapaPlatosCompleto.get(
                                                    Number(item.plato_id)
                                                );
                                                const nombrePlato =
                                                    platoInfo?.nombre ||
                                                    `Plato #${item.plato_id}`;
                                                return (
                                                    <div key={item.id} className="ordered-dish-row">
                                                        <div className="ordered-dish-thumb-wrap">
                                                            {platoInfo?.imagen_url ? (
                                                                <img
                                                                    src={platoInfo.imagen_url}
                                                                    alt={nombrePlato}
                                                                    className="ordered-dish-thumb"
                                                                />
                                                            ) : (
                                                                <div className="ordered-dish-fallback">
                                                                    <CategoryIcon
                                                                        categoria={platoInfo?.categoria}
                                                                        size={16}
                                                                    />
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="ordered-dish-info">
                                                            <div className="ordered-dish-title">
                                                                <strong>{item.cantidad}x</strong>{" "}
                                                                {nombrePlato}
                                                            </div>
                                                            {item.observaciones && (
                                                                <div className="order-item-note">
                                                                    Nota: {item.observaciones}
                                                                </div>
                                                            )}
                                                        </div>
                                                        <span className="ordered-dish-sub">
                                                            {formatearPrecio(item.subtotal)}
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        {pedido.notas && (
                                            <div className="order-note-box">
                                                <strong>Notas:</strong> {pedido.notas}
                                            </div>
                                        )}

                                        <div className="order-footer">
                                            <span>Total</span>
                                            <span className="total-amount">
                                                {formatearPrecio(pedido.total)}
                                            </span>
                                        </div>

                                        {pedido.estado === "pendiente" && (
                                            <button
                                                type="button"
                                                className="btn btn-yape btn-sm btn-full"
                                                onClick={() => setYapePedido(pedido)}
                                            >
                                                <QrCode size={15} />
                                                <span>
                                                    Pagar con Yape ({formatearPrecio(pedido.total)})
                                                </span>
                                            </button>
                                        )}

                                        {pedido.estado === "pendiente_caja" && (
                                            <div className="cash-notice-box">
                                                <Banknote size={16} />
                                                <span>
                                                    Acércate a <strong>Caja del primer piso</strong>{" "}
                                                    para pagar{" "}
                                                    <strong>{formatearPrecio(pedido.total)}</strong>{" "}
                                                    en efectivo y enviarlo a Cocina.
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
                                );
                            })}
                        </div>
                    )}
                </section>
            )}

            {/* Barra flotante rápida de Carrito en móvil al agregar platos */}
            {seccionActiva === "carta" && totalItemsCarrito > 0 && (
                <div className="mobile-cart-quickbar-wrap">
                    <button
                        type="button"
                        className="mobile-cart-quickbar"
                        onClick={() => cambiarSeccion("carrito")}
                    >
                        <span className="mobile-cart-count">{totalItemsCarrito}</span>
                        <span className="mobile-cart-label">
                            <ShoppingBag size={16} />
                            <span>Ver Carrito y Pagar</span>
                        </span>
                        <span className="mobile-cart-total">
                            {formatearPrecio(totalCarrito)}
                        </span>
                    </button>
                </div>
            )}

            {/* Barra de navegación inferior fija para teléfono (3 secciones limpias) */}
            <nav className="cliente-bottom-nav" aria-label="Navegación principal móvil">
                <button
                    type="button"
                    className={`bottom-nav-item ${seccionActiva === "carta" ? "active" : ""}`}
                    onClick={() => cambiarSeccion("carta")}
                >
                    <UtensilsCrossed size={20} />
                    <span>Carta</span>
                </button>

                <button
                    type="button"
                    className={`bottom-nav-item ${seccionActiva === "carrito" ? "active" : ""}`}
                    onClick={() => cambiarSeccion("carrito")}
                >
                    <span className="bottom-nav-icon-wrap">
                        <ShoppingBag size={20} />
                        {totalItemsCarrito > 0 && (
                            <span className="bottom-nav-badge badge-amber">
                                {totalItemsCarrito}
                            </span>
                        )}
                    </span>
                    <span>Carrito</span>
                </button>

                <button
                    type="button"
                    className={`bottom-nav-item ${seccionActiva === "pedidos" ? "active" : ""}`}
                    onClick={() => cambiarSeccion("pedidos")}
                >
                    <span className="bottom-nav-icon-wrap">
                        <ClipboardList size={20} />
                        {pedidosActivosCount > 0 && (
                            <span className="bottom-nav-badge badge-red">
                                {pedidosActivosCount}
                            </span>
                        )}
                    </span>
                    <span>Mis Pedidos</span>
                </button>
            </nav>

            {/* Burbuja flotante de Ayuda IA */}
            <button
                type="button"
                className={`ia-bubble-fab ${
                    seccionActiva === "carta" && totalItemsCarrito > 0
                        ? "ia-bubble-fab-raised"
                        : ""
                }`}
                onClick={() => setChatIaAbierto(true)}
                aria-label="Abrir ayuda con IA"
                title="Ayuda IA · Haz tu pedido por chat"
            >
                <Bot size={24} strokeWidth={2.1} aria-hidden="true" />
                <span className="ia-bubble-dot" />
            </button>

            <ChatIA
                abierto={chatIaAbierto}
                onCerrar={() => setChatIaAbierto(false)}
                mesaNombre={mesa?.numero_mesa}
                clienteNombre={clienteNombre}
                menu={menu}
                carrito={carrito}
                totalCarrito={totalCarrito}
                enviandoPago={enviando}
                onAgregarPlato={mesa ? agregarAlCarrito : null}
                onQuitarPlato={quitarPlatoPorId}
                onPagarDesdeIA={(metodo) => {
                    setChatIaAbierto(false);
                    enviarPedido(metodo);
                }}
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

                            {registroConfirmadoEnVisita &&
                                clienteNombre &&
                                /^\d{8}$/.test(clienteDni) &&
                                sesionId && (
                                <>
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm btn-full"
                                        onClick={iniciarNuevoCliente}
                                    >
                                        Nuevo cliente (limpiar historial de esta sesión)
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm btn-full"
                                        onClick={() => setModalNombreAbierto(false)}
                                    >
                                        Cancelar
                                    </button>
                                </>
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
                                Ver mis pedidos
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <YapePagoModal
                pedido={yapePedido}
                mesaId={mesa?.id}
                sesionId={sesionId}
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
                permitirImprimir={false}
                onCerrar={() => setBoletaPedido(null)}
            />

            {/* Modal rápido "Llamar al Mesero" */}
            {mesa && modalLlamarAbierto && (
                <div
                    className="welcome-backdrop"
                    onClick={() => setModalLlamarAbierto(false)}
                >
                    <div
                        className="admin-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Llamar al mesero"
                    >
                        <div className="admin-modal-header">
                            <div>
                                <h3>Llamar al mesero</h3>
                                <p className="mesa-meta">
                                    {mesa.numero_mesa} · Selecciona en qué te podemos ayudar
                                </p>
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setModalLlamarAbierto(false)}
                            >
                                <X size={15} />
                            </button>
                        </div>

                        <div className="admin-modal-body">
                            <div className="llamar-quick-grid">
                                {[
                                    "Necesito cubiertos o servilletas",
                                    "Consulta sobre mi pedido",
                                    "Solicitar cremas o ají extra",
                                    "Necesito asistencia en mesa",
                                ].map((opcion) => (
                                    <button
                                        key={opcion}
                                        type="button"
                                        className="btn btn-secondary btn-sm btn-full"
                                        disabled={llamandoMesero}
                                        onClick={() => enviarLlamadaMesero(opcion)}
                                    >
                                        <BellRing size={14} />
                                        <span>{opcion}</span>
                                    </button>
                                ))}
                            </div>

                            <form
                                className="inline-form"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    enviarLlamadaMesero(motivoLlamada);
                                }}
                            >
                                <input
                                    className="input"
                                    type="text"
                                    maxLength={160}
                                    placeholder="Otro motivo (opcional)..."
                                    value={motivoLlamada}
                                    onChange={(e) => setMotivoLlamada(e.target.value)}
                                />
                                <button
                                    type="submit"
                                    className="btn btn-amber btn-sm"
                                    disabled={llamandoMesero}
                                >
                                    <span>{llamandoMesero ? "Enviando..." : "Llamar"}</span>
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
