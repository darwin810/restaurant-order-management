import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    BellRing,
    CheckCheck,
    CheckCircle2,
    ChefHat,
    Clock,
    ExternalLink,
    Flame,
    QrCode,
    RefreshCw,
    User,
    Users,
    Utensils,
    Volume2,
    VolumeX,
    X,
} from "lucide-react";
import {
    actualizarEstadoMesa,
    actualizarEstadoPedido,
    atenderLlamadaMesero,
    obtenerLlamadasMesero,
    obtenerMenu,
    obtenerMesas,
    obtenerPedidos,
} from "../services/api";
import { reproducirCampana } from "../utils/sonido";
import MesaQRCard from "./MesaQRCard";

const DEFAULT_LAN_ORIGIN = "http://10.131.189.144:5173";

const ESTADOS_MESA = [
    { value: "libre", label: "Libre", desc: "Lista para clientes", Icon: CheckCircle2 },
    { value: "ocupada", label: "Ocupada", desc: "Comensales en mesa", Icon: Users },
    { value: "reservada", label: "Reservada", desc: "Apartada", Icon: Clock },
];

const ESTADO_PEDIDO_META = {
    pagado: { label: "En cola de cocina", paso: 1 },
    en_preparacion: { label: "Preparando en cocina", paso: 2 },
    listo: { label: "Listo en pase", paso: 3 },
};

function formatearPrecio(valor) {
    return `S/ ${(Number(valor) || 0).toFixed(2)}`;
}

function tiempoTranscurrido(fechaIso) {
    if (!fechaIso) return "";
    const fecha = new Date(fechaIso);
    if (Number.isNaN(fecha.getTime())) return "";
    const diffMin = Math.max(0, Math.floor((Date.now() - fecha.getTime()) / 60000));
    if (diffMin < 1) return "Ahora";
    if (diffMin < 60) return `Hace ${diffMin} min`;
    const hrs = Math.floor(diffMin / 60);
    return `Hace ${hrs} h`;
}

function MesaCroquisSVG({ mesa, infoPedidos }) {
    const sillas = Math.max(2, Math.min(10, Number(mesa.capacidad) || 4));
    const radioMesa = sillas >= 8 ? 33 : sillas >= 6 ? 30 : 27;
    const radioSilla = radioMesa + 12;

    const colores =
        mesa.estado === "ocupada"
            ? {
                  mesaFill: "#fee2e2",
                  mesaStroke: "#991b1b",
                  sillaFill: "#fecaca",
                  sillaStroke: "#991b1b",
                  texto: "#7f1d1d",
              }
            : mesa.estado === "reservada"
            ? {
                  mesaFill: "#fef3c7",
                  mesaStroke: "#b45309",
                  sillaFill: "#fde68a",
                  sillaStroke: "#b45309",
                  texto: "#78350f",
              }
            : {
                  mesaFill: "#f0fdf4",
                  mesaStroke: "#166534",
                  sillaFill: "#dcfce7",
                  sillaStroke: "#166534",
                  texto: "#14532d",
              };

    const indicesSillas = Array.from({ length: sillas }, (_, i) => i);
    const etiquetaCorta = `M${mesa.id}`;

    return (
        <svg
            viewBox="0 0 140 140"
            className="croquis-table-svg"
            aria-hidden="true"
        >
            {/* Sillas distribuidas radialmente alrededor de la mesa (estilo plano arquitectónico) */}
            {indicesSillas.map((idx) => {
                const angulo = (idx * 360) / sillas - 90;
                return (
                    <g
                        key={idx}
                        transform={`rotate(${angulo} 70 70) translate(70 ${70 - radioSilla})`}
                    >
                        {/* Respaldo curvo exterior */}
                        <rect
                            x="-9"
                            y="-9"
                            width="18"
                            height="4.5"
                            rx="2"
                            fill={colores.sillaStroke}
                        />
                        {/* Asiento de la silla */}
                        <rect
                            x="-8"
                            y="-4.5"
                            width="16"
                            height="10.5"
                            rx="2"
                            fill={colores.sillaFill}
                            stroke={colores.sillaStroke}
                            strokeWidth="1.8"
                        />
                    </g>
                );
            })}

            {/* Anillo exterior de alerta si tiene pedido LISTO */}
            {infoPedidos?.listos > 0 && (
                <circle
                    cx="70"
                    cy="70"
                    r={radioMesa + 5}
                    fill="none"
                    stroke="#16a34a"
                    strokeWidth="2.5"
                    strokeDasharray="5 3"
                />
            )}

            {/* Tablero circular de la mesa */}
            <circle
                cx="70"
                cy="70"
                r={radioMesa}
                fill={colores.mesaFill}
                stroke={colores.mesaStroke}
                strokeWidth="2.4"
            />
            <circle
                cx="70"
                cy="70"
                r={radioMesa - 4}
                fill="none"
                stroke={colores.mesaStroke}
                strokeWidth="0.9"
                strokeOpacity="0.35"
            />

            {/* Número y capacidad al centro */}
            <text
                x="70"
                y="68"
                textAnchor="middle"
                fontSize="13.5"
                fontWeight="800"
                fill={colores.texto}
            >
                {etiquetaCorta}
            </text>
            <text
                x="70"
                y="81"
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill={colores.texto}
                opacity="0.82"
            >
                {sillas} sillas
            </text>
        </svg>
    );
}

export default function VistaMesero({ onAbrirMesaCliente }) {
    const [tabMovil, setTabMovil] = useState("mesas");
    const [mesas, setMesas] = useState([]);
    const [pedidos, setPedidos] = useState([]);
    const [llamadas, setLlamadas] = useState([]);
    const [menu, setMenu] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [autoSync] = useState(true);
    const [sonidoActivo, setSonidoActivo] = useState(true);
    const [ocupadoId, setOcupadoId] = useState("");
    const [mesaSeleccionada, setMesaSeleccionada] = useState(null);
    const [mostrarQrEnSheet, setMostrarQrEnSheet] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const llamadasVistasRef = useRef(null);
    const listosVistosRef = useRef(null);

    const baseUrlQr =
        window.location.origin.includes("localhost") ||
        window.location.origin.includes("127.0.0.1")
            ? DEFAULT_LAN_ORIGIN
            : window.location.origin;

    const mapaPlatos = useMemo(() => {
        const m = new Map();
        for (const p of menu) m.set(Number(p.id), p.nombre);
        return m;
    }, [menu]);

    const cargarTodo = useCallback(
        async (silencioso = false) => {
            if (!silencioso) setCargando(true);
            try {
                const [listaMesas, listaPedidos, listaLlamadas, listaMenu] =
                    await Promise.all([
                        obtenerMesas(),
                        obtenerPedidos(),
                        obtenerLlamadasMesero().catch(() => []),
                        obtenerMenu().catch(() => []),
                    ]);
                setMesas(listaMesas);
                setPedidos(listaPedidos);
                setLlamadas(Array.isArray(listaLlamadas) ? listaLlamadas : []);
                setMenu(listaMenu);
                setMesaSeleccionada((actual) =>
                    actual ? listaMesas.find((m) => m.id === actual.id) || null : null
                );

                // Detectar nuevas llamadas de mesa o nuevos pedidos listos para sonar la campana
                const idsLlam = (Array.isArray(listaLlamadas) ? listaLlamadas : []).map((l) =>
                    Number(l.id)
                );
                if (llamadasVistasRef.current === null) {
                    llamadasVistasRef.current = new Set(idsLlam);
                } else {
                    const hayNuevaLlamada = idsLlam.some(
                        (id) => !llamadasVistasRef.current.has(id)
                    );
                    if (hayNuevaLlamada && sonidoActivo) {
                        reproducirCampana("llamada");
                    }
                    for (const id of idsLlam) llamadasVistasRef.current.add(id);
                }

                const idsListos = listaPedidos
                    .filter((p) => p.estado === "listo")
                    .map((p) => Number(p.id));
                if (listosVistosRef.current === null) {
                    listosVistosRef.current = new Set(idsListos);
                } else {
                    const hayNuevoListo = idsListos.some(
                        (id) => !listosVistosRef.current.has(id)
                    );
                    if (hayNuevoListo && sonidoActivo) {
                        reproducirCampana("listo");
                    }
                    for (const id of idsListos) listosVistosRef.current.add(id);
                }
            } catch (err) {
                if (!silencioso) {
                    setFeedback({ type: "error", message: err.message });
                }
            } finally {
                if (!silencioso) setCargando(false);
            }
        },
        [sonidoActivo]
    );

    useEffect(() => {
        cargarTodo(false);
    }, [cargarTodo]);

    useEffect(() => {
        if (!autoSync) return undefined;
        const timer = window.setInterval(() => {
            cargarTodo(true);
        }, 8000);
        return () => window.clearInterval(timer);
    }, [autoSync, cargarTodo]);

    // Pedidos pagados que el mesero debe monitorear/entregar (listos primero)
    const pedidosActivos = useMemo(() => {
        const prioridad = { listo: 0, en_preparacion: 1, pagado: 2 };
        return pedidos
            .filter((p) => ["listo", "en_preparacion", "pagado"].includes(p.estado))
            .sort((a, b) => (prioridad[a.estado] ?? 9) - (prioridad[b.estado] ?? 9));
    }, [pedidos]);

    const pedidosListos = useMemo(
        () => pedidosActivos.filter((p) => p.estado === "listo"),
        [pedidosActivos]
    );

    const pedidosEnCocina = useMemo(
        () => pedidosActivos.filter((p) => p.estado !== "listo"),
        [pedidosActivos]
    );

    const conteoPedidosPorMesa = useMemo(() => {
        const map = new Map();
        for (const p of pedidosActivos) {
            const curr = map.get(p.mesa_id) || { total: 0, listos: 0 };
            curr.total += 1;
            if (p.estado === "listo") curr.listos += 1;
            map.set(p.mesa_id, curr);
        }
        return map;
    }, [pedidosActivos]);

    const mesasLibresCount = useMemo(
        () => mesas.filter((m) => m.estado === "libre").length,
        [mesas]
    );

    const cambiarEstadoMesa = async (mesa, nuevoEstado) => {
        setOcupadoId(`mesa-${mesa.id}`);
        setFeedback(null);
        try {
            await actualizarEstadoMesa(mesa.id, nuevoEstado);
            setFeedback({
                type: "success",
                message: `${mesa.numero_mesa} actualizada a "${nuevoEstado}".`,
            });
            await cargarTodo(false);
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setOcupadoId("");
        }
    };

    const marcarEntregado = async (pedido) => {
        setOcupadoId(`pedido-${pedido.id}`);
        setFeedback(null);
        try {
            await actualizarEstadoPedido(pedido.id, "entregado");
            setFeedback({
                type: "success",
                message: `Pedido #${pedido.id} entregado en ${pedido.numero_mesa}.`,
            });
            await cargarTodo(false);
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setOcupadoId("");
        }
    };

    const mesasConLlamada = useMemo(() => {
        const set = new Set();
        for (const l of llamadas) set.add(Number(l.mesa_id));
        return set;
    }, [llamadas]);

    const atenderLlamada = async (llamada) => {
        setOcupadoId(`llamada-${llamada.id}`);
        setFeedback(null);
        try {
            await atenderLlamadaMesero(llamada.id);
            setFeedback({
                type: "success",
                message: `Llamada de ${llamada.numero_mesa || `Mesa #${llamada.mesa_id}`} marcada como atendida.`,
            });
            await cargarTodo(false);
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setOcupadoId("");
        }
    };

    const abrirMesaSheet = (mesa) => {
        setMesaSeleccionada(mesa);
        setMostrarQrEnSheet(false);
    };

    const pedidosDeMesaSeleccionada = useMemo(() => {
        if (!mesaSeleccionada) return [];
        return pedidosActivos.filter((p) => p.mesa_id === mesaSeleccionada.id);
    }, [mesaSeleccionada, pedidosActivos]);

    return (
        <div className="mesero-page">
            {/* Hero móvil de mando para el Mesero */}
            <section className="mesero-hero">
                <div className="mesero-hero-top">
                    <div>
                        <h2 className="mesero-hero-title">Control de Salón</h2>
                    </div>

                    <div className="toolbar-actions">
                        <button
                            type="button"
                            className="mesero-refresh-btn"
                            onClick={() => {
                                const nuevo = !sonidoActivo;
                                setSonidoActivo(nuevo);
                                if (nuevo) reproducirCampana("llamada");
                            }}
                            aria-label={sonidoActivo ? "Silenciar campana" : "Activar campana"}
                            title={sonidoActivo ? "Alertas sonoras activas" : "Alertas silenciadas"}
                        >
                            {sonidoActivo ? <Volume2 size={18} /> : <VolumeX size={18} />}
                        </button>
                        <button
                            type="button"
                            className="mesero-refresh-btn"
                            disabled={cargando}
                            onClick={() => cargarTodo(false)}
                            aria-label="Actualizar salón y pedidos"
                        >
                            <RefreshCw size={18} className={cargando ? "spin-icon" : ""} />
                        </button>
                    </div>
                </div>

                <div className="mesero-stats-row">
                    <button
                        type="button"
                        className={`mesero-stat-pill ${pedidosListos.length > 0 ? "stat-urgent" : ""}`}
                        onClick={() => setTabMovil("entregas")}
                    >
                        <BellRing size={16} />
                        <div>
                            <strong>{pedidosListos.length}</strong>
                            <span>Listos</span>
                        </div>
                    </button>

                    <button
                        type="button"
                        className="mesero-stat-pill"
                        onClick={() => setTabMovil("entregas")}
                    >
                        <ChefHat size={16} />
                        <div>
                            <strong>{pedidosEnCocina.length}</strong>
                            <span>En cocina</span>
                        </div>
                    </button>

                    <button
                        type="button"
                        className="mesero-stat-pill"
                        onClick={() => setTabMovil("mesas")}
                    >
                        <Utensils size={16} />
                        <div>
                            <strong>{mesasLibresCount}</strong>
                            <span>Libres</span>
                        </div>
                    </button>
                </div>
            </section>

            {/* Selector segmentado para pulgar en teléfono */}
            <div className="mesero-segmented" role="tablist" aria-label="Secciones de mesero">
                <button
                    type="button"
                    role="tab"
                    aria-selected={tabMovil === "mesas"}
                    className={`mesero-seg-btn ${tabMovil === "mesas" ? "active" : ""}`}
                    onClick={() => setTabMovil("mesas")}
                >
                    <Utensils size={16} />
                    <span>Croquis Salón</span>
                    <span className="seg-badge">{mesas.length}</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={tabMovil === "entregas"}
                    className={`mesero-seg-btn ${tabMovil === "entregas" ? "active" : ""}`}
                    onClick={() => setTabMovil("entregas")}
                >
                    <BellRing size={16} />
                    <span>Entregas</span>
                    {pedidosListos.length > 0 && (
                        <span className="seg-badge seg-badge-ready">
                            {pedidosListos.length}
                        </span>
                    )}
                </button>
            </div>

            {/* Alerta prioritaria de llamadas de clientes desde sus mesas */}
            {llamadas.length > 0 && (
                <section className="mesero-calls-banner" aria-label="Llamadas de mesa pendientes">
                    <div className="mesero-calls-head">
                        <BellRing size={16} />
                        <strong>
                            {llamadas.length === 1
                                ? "1 mesa está llamando al mesero"
                                : `${llamadas.length} mesas están llamando al mesero`}
                        </strong>
                    </div>
                    <div className="mesero-calls-list">
                        {llamadas.map((ll) => {
                            const ocupado = ocupadoId === `llamada-${ll.id}`;
                            return (
                                <div key={ll.id} className="mesero-call-item">
                                    <div>
                                        <strong>
                                            {ll.numero_mesa || `Mesa #${ll.mesa_id}`}
                                            {ll.cliente_nombre ? ` · ${ll.cliente_nombre}` : ""}
                                        </strong>
                                        <span className="mesero-call-reason">
                                            {ll.motivo} · {tiempoTranscurrido(ll.creado_en)}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        className="btn btn-deliver btn-sm"
                                        disabled={ocupado}
                                        onClick={() => atenderLlamada(ll)}
                                    >
                                        <CheckCheck size={14} />
                                        <span>{ocupado ? "..." : "Atendido"}</span>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {feedback && (
                <div className={`alert alert-${feedback.type}`}>
                    <span>{feedback.message}</span>
                    <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={() => setFeedback(null)}
                    >
                        <X size={14} />
                        <span>Cerrar</span>
                    </button>
                </div>
            )}

            {/* Layout responsive: 2 columnas en escritorio, pestaña activa en teléfono */}
            <div className="mesero-layout">
                {/* Columna 1: Entregas (Listos en pase + En cocina) */}
                <section
                    className={`mesero-col ${
                        tabMovil === "entregas" ? "mesero-col-active" : "mesero-col-hidden-mobile"
                    }`}
                >
                    <div className="mesero-section-label">
                        <span>LISTOS PARA LLEVAR A MESA ({pedidosListos.length})</span>
                    </div>

                    {pedidosListos.length === 0 ? (
                        <div className="mesero-empty-card">
                            <CheckCircle2 size={24} />
                            <p>Todo despejado en pase</p>
                            <span>Cuando cocina marque un pedido como listo aparecerá aquí.</span>
                        </div>
                    ) : (
                        <div className="mesero-tickets">
                            {pedidosListos.map((pedido) => {
                                const ocupado = ocupadoId === `pedido-${pedido.id}`;
                                return (
                                    <article
                                        key={pedido.id}
                                        className="mesero-ticket ticket-ready"
                                    >
                                        <div className="ticket-top">
                                            <div>
                                                <div className="ticket-mesa-big">
                                                    {pedido.numero_mesa}
                                                </div>
                                                <div className="ticket-sub-row">
                                                    <span>Pedido #{pedido.id}</span>
                                                    {pedido.cliente_nombre && (
                                                        <span className="ticket-client-tag">
                                                            <User size={12} />
                                                            <span>{pedido.cliente_nombre}</span>
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="ticket-right-meta">
                                                <span className="ready-pulse-badge">
                                                    <BellRing size={12} />
                                                    <span>Listo</span>
                                                </span>
                                                <span className="ticket-time">
                                                    <Clock size={11} />
                                                    <span>{tiempoTranscurrido(pedido.creado_en)}</span>
                                                </span>
                                            </div>
                                        </div>

                                        <ul className="ticket-items">
                                            {(pedido.items || []).map((item) => (
                                                <li key={item.id} className="ticket-item-line">
                                                    <span className="ticket-qty">
                                                        {item.cantidad}x
                                                    </span>
                                                    <div className="ticket-item-text">
                                                        <strong>
                                                            {mapaPlatos.get(Number(item.plato_id)) ||
                                                                `Plato #${item.plato_id}`}
                                                        </strong>
                                                        {item.observaciones && (
                                                            <span className="ticket-obs">
                                                                {item.observaciones}
                                                            </span>
                                                        )}
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>

                                        {pedido.notas && (
                                            <div className="order-note-box">
                                                <strong>Nota:</strong> {pedido.notas}
                                            </div>
                                        )}

                                        <button
                                            type="button"
                                            className="btn btn-deliver btn-full"
                                            disabled={ocupado}
                                            onClick={() => marcarEntregado(pedido)}
                                        >
                                            <CheckCheck size={18} />
                                            <span>
                                                {ocupado
                                                    ? "Confirmando entrega..."
                                                    : `Entregar en ${pedido.numero_mesa}`}
                                            </span>
                                        </button>
                                    </article>
                                );
                            })}
                        </div>
                    )}

                    {/* En camino (Cocina preparando) */}
                    {pedidosEnCocina.length > 0 && (
                        <>
                            <div
                                className="mesero-section-label"
                                style={{ marginTop: "1.25rem" }}
                            >
                                <span>EN COCINA ({pedidosEnCocina.length})</span>
                            </div>

                            <div className="mesero-tickets">
                                {pedidosEnCocina.map((pedido) => {
                                    const meta =
                                        ESTADO_PEDIDO_META[pedido.estado] || {
                                            label: pedido.estado,
                                            paso: 1,
                                        };
                                    const ocupado = ocupadoId === `pedido-${pedido.id}`;

                                    return (
                                        <article
                                            key={pedido.id}
                                            className="mesero-ticket ticket-cooking"
                                        >
                                            <div className="ticket-top">
                                                <div>
                                                    <div className="ticket-mesa-mid">
                                                        {pedido.numero_mesa} · #{pedido.id}
                                                    </div>
                                                    {pedido.cliente_nombre && (
                                                        <div className="ticket-client-tag">
                                                            <User size={12} />
                                                            <span>{pedido.cliente_nombre}</span>
                                                        </div>
                                                    )}
                                                </div>
                                                <span className={`badge badge-${pedido.estado}`}>
                                                    <Flame size={11} />
                                                    <span>{meta.label}</span>
                                                </span>
                                            </div>

                                            <div className="cook-progress" aria-hidden="true">
                                                <span className="cook-step done" />
                                                <span
                                                    className={`cook-step ${
                                                        meta.paso >= 2 ? "done" : ""
                                                    }`}
                                                />
                                                <span
                                                    className={`cook-step ${
                                                        meta.paso >= 3 ? "done" : ""
                                                    }`}
                                                />
                                            </div>

                                            <ul className="ticket-items">
                                                {(pedido.items || []).map((item) => (
                                                    <li key={item.id} className="ticket-item-line">
                                                        <span className="ticket-qty">
                                                            {item.cantidad}x
                                                        </span>
                                                        <div className="ticket-item-text">
                                                            <span>
                                                                {mapaPlatos.get(
                                                                    Number(item.plato_id)
                                                                ) || `Plato #${item.plato_id}`}
                                                            </span>
                                                        </div>
                                                    </li>
                                                ))}
                                            </ul>

                                            <div className="ticket-cooking-footer">
                                                <span className="ticket-time">
                                                    <Clock size={12} />
                                                    <span>{tiempoTranscurrido(pedido.creado_en)}</span>
                                                </span>
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary btn-sm"
                                                    disabled={ocupado}
                                                    onClick={() => marcarEntregado(pedido)}
                                                >
                                                    <CheckCheck size={14} />
                                                    <span>Entregar</span>
                                                </button>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        </>
                    )}
                </section>

                {/* Columna 2 (izquierda en escritorio): Plano Croquis Arquitectónico del Salón */}
                <section
                    className={`mesero-col mesero-col-croquis ${
                        tabMovil === "mesas" ? "mesero-col-active" : "mesero-col-hidden-mobile"
                    }`}
                >
                    <div className="croquis-head-row">
                        <div className="mesero-section-label" style={{ marginBottom: 0 }}>
                            <span>CROQUIS DEL SALÓN · TOCA UNA MESA ({mesas.length})</span>
                        </div>
                        <div className="croquis-legend">
                            <span className="legend-dot-item">
                                <i className="ldot ldot-libre" /> Libre
                            </span>
                            <span className="legend-dot-item">
                                <i className="ldot ldot-ocupada" /> Ocupada
                            </span>
                            <span className="legend-dot-item">
                                <i className="ldot ldot-reservada" /> Reservada
                            </span>
                        </div>
                    </div>

                    {cargando && mesas.length === 0 ? (
                        <div className="card empty-state">Cargando plano del salón...</div>
                    ) : mesas.length === 0 ? (
                        <div className="card empty-state">No hay mesas registradas.</div>
                    ) : (
                        <div className="croquis-blueprint">
                            <div className="croquis-zone-bar croquis-zone-top">
                                <ChefHat size={14} />
                                <span>ZONA COCINA · PASE DE PLATOS</span>
                            </div>

                            <div className="croquis-floor-grid">
                                {mesas.map((mesa, idx) => {
                                    const infoPedidos = conteoPedidosPorMesa.get(mesa.id) || {
                                        total: 0,
                                        listos: 0,
                                    };
                                    const estaLlamando = mesasConLlamada.has(Number(mesa.id));
                                    return (
                                        <button
                                            key={mesa.id}
                                            type="button"
                                            className={`croquis-bay croquis-bay-${mesa.estado} ${
                                                infoPedidos.listos > 0 ? "croquis-bay-ready" : ""
                                            } ${estaLlamando ? "croquis-bay-calling" : ""}`}
                                            onClick={() => abrirMesaSheet(mesa)}
                                        >
                                            <div className="croquis-bay-top">
                                                <span className="croquis-bay-zone">
                                                    {idx % 2 === 0 ? "SALÓN A" : "SALÓN B"}
                                                </span>
                                                <span className={`badge badge-${mesa.estado}`}>
                                                    {mesa.estado}
                                                </span>
                                            </div>

                                            <MesaCroquisSVG
                                                mesa={mesa}
                                                infoPedidos={infoPedidos}
                                            />

                                            <div className="croquis-bay-name">
                                                {mesa.numero_mesa}
                                            </div>

                                            {estaLlamando ? (
                                                <div className="floor-alert-chip calling">
                                                    <BellRing size={12} />
                                                    <span>Llamando</span>
                                                </div>
                                            ) : infoPedidos.listos > 0 ? (
                                                <div className="floor-alert-chip ready">
                                                    <BellRing size={12} />
                                                    <span>
                                                        {infoPedidos.listos}{" "}
                                                        {infoPedidos.listos === 1
                                                            ? "listo"
                                                            : "listos"}
                                                    </span>
                                                </div>
                                            ) : infoPedidos.total > 0 ? (
                                                <div className="floor-alert-chip cooking">
                                                    <ChefHat size={12} />
                                                    <span>{infoPedidos.total} en cocina</span>
                                                </div>
                                            ) : (
                                                <div className="croquis-bay-sub">
                                                    Capacidad: {mesa.capacidad} pers. ·{" "}
                                                    {mesa.codigo_qr}
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="croquis-zone-bar croquis-zone-bottom">
                                <span>ENTRADA PRINCIPAL · CAJA 1ER PISO</span>
                            </div>
                        </div>
                    )}
                </section>
            </div>

            {/* Bottom Sheet interactivo al tocar una mesa */}
            {mesaSeleccionada && (
                <div
                    className="cart-sheet-backdrop"
                    onClick={() => setMesaSeleccionada(null)}
                >
                    <div
                        className="cart-sheet mesero-sheet"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-label={`Opciones de ${mesaSeleccionada.numero_mesa}`}
                    >
                        <div className="cart-sheet-handle" />

                        <div className="section-header" style={{ marginBottom: "0.4rem" }}>
                            <div>
                                <h2>{mesaSeleccionada.numero_mesa}</h2>
                                <p className="mesa-meta">
                                    {mesaSeleccionada.codigo_qr} · {mesaSeleccionada.capacidad} personas
                                </p>
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setMesaSeleccionada(null)}
                            >
                                <X size={15} />
                                <span>Cerrar</span>
                            </button>
                        </div>

                        {mostrarQrEnSheet ? (
                            <div>
                                <MesaQRCard
                                    mesa={mesaSeleccionada}
                                    baseUrl={baseUrlQr}
                                    onAbrirMesa={(qr) => {
                                        setMesaSeleccionada(null);
                                        onAbrirMesaCliente?.(qr);
                                    }}
                                />
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm btn-full"
                                    style={{ marginTop: "0.75rem" }}
                                    onClick={() => setMostrarQrEnSheet(false)}
                                >
                                    Volver a controles de mesa
                                </button>
                            </div>
                        ) : (
                            <>
                                {mesaSeleccionada.estado === "ocupada" && (
                                    <button
                                        type="button"
                                        className="btn btn-deliver btn-full"
                                        disabled={ocupadoId === `mesa-${mesaSeleccionada.id}`}
                                        onClick={() =>
                                            cambiarEstadoMesa(mesaSeleccionada, "libre")
                                        }
                                    >
                                        <CheckCircle2 size={18} />
                                        <span>
                                            {ocupadoId === `mesa-${mesaSeleccionada.id}`
                                                ? "Liberando mesa..."
                                                : `Liberar ${mesaSeleccionada.numero_mesa} (Cliente se retiró)`}
                                        </span>
                                    </button>
                                )}

                                <div className="sheet-label">Estado de la mesa</div>
                                <div className="sheet-state-grid">
                                    {ESTADOS_MESA.map(({ value, label, desc, Icon }) => {
                                        const activo = mesaSeleccionada.estado === value;
                                        const ocupado =
                                            ocupadoId === `mesa-${mesaSeleccionada.id}`;
                                        return (
                                            <button
                                                key={value}
                                                type="button"
                                                className={`sheet-state-card state-opt-${value} ${
                                                    activo ? "active" : ""
                                                }`}
                                                disabled={ocupado || activo}
                                                onClick={() =>
                                                    cambiarEstadoMesa(mesaSeleccionada, value)
                                                }
                                            >
                                                <Icon size={20} />
                                                <strong>{label}</strong>
                                                <span>{desc}</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {pedidosDeMesaSeleccionada.length > 0 && (
                                    <div className="sheet-orders-box">
                                        <div className="sheet-label">
                                            Pedidos activos en esta mesa (
                                            {pedidosDeMesaSeleccionada.length})
                                        </div>
                                        {pedidosDeMesaSeleccionada.map((p) => (
                                            <div key={p.id} className="sheet-order-mini">
                                                <div>
                                                    <strong>
                                                        #{p.id}
                                                        {p.cliente_nombre
                                                            ? ` · ${p.cliente_nombre}`
                                                            : ""}
                                                    </strong>
                                                    <span className="mesa-meta">
                                                        {" "}
                                                        · {formatearPrecio(p.total)}
                                                    </span>
                                                </div>
                                                <span className={`badge badge-${p.estado}`}>
                                                    {ESTADO_PEDIDO_META[p.estado]?.label ||
                                                        p.estado}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="sheet-actions-grid">
                                    <button
                                        type="button"
                                        className="btn btn-dark btn-sm"
                                        onClick={() => setMostrarQrEnSheet(true)}
                                    >
                                        <QrCode size={16} />
                                        <span>Mostrar QR</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-amber btn-sm"
                                        onClick={() => {
                                            const qr = mesaSeleccionada.codigo_qr;
                                            setMesaSeleccionada(null);
                                            onAbrirMesaCliente?.(qr);
                                        }}
                                    >
                                        <ExternalLink size={16} />
                                        <span>Tomar pedido</span>
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
