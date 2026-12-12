import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Banknote,
    CheckCircle2,
    ChefHat,
    Clock,
    Flame,
    RefreshCw,
    Smartphone,
    Volume2,
    VolumeX,
} from "lucide-react";
import {
    actualizarEstadoPedido,
    obtenerMenu,
    obtenerPedidos,
} from "../services/api";
import { reproducirCampana } from "../utils/sonido";

const ESTADOS_VISIBLES_COCINA = new Set(["pagado", "en_preparacion", "listo", "entregado"]);

const FILTROS_COCINA = [
    { value: "cola", label: "Cola activa" },
    { value: "pagado", label: "Por iniciar" },
    { value: "en_preparacion", label: "En fuego" },
    { value: "listo", label: "Listos en pase" },
    { value: "entregado", label: "Entregados" },
];

const ESTADO_LABELS = {
    pagado: "NUEVA · POR INICIAR",
    en_preparacion: "EN FUEGO",
    listo: "LISTO EN PASE",
    entregado: "ENTREGADO",
    cancelado: "CANCELADO",
};

function formatearHora(fechaIso) {
    if (!fechaIso) return "";
    const fecha = new Date(fechaIso);
    if (Number.isNaN(fecha.getTime())) return fechaIso;
    return fecha.toLocaleTimeString("es-PE", {
        hour: "2-digit",
        minute: "2-digit",
    });
}

function tiempoTranscurrido(fechaIso, ahoraMs) {
    if (!fechaIso) return "";
    const fecha = new Date(fechaIso);
    if (Number.isNaN(fecha.getTime())) return "";
    const mins = Math.max(0, Math.floor((ahoraMs - fecha.getTime()) / 60000));
    if (mins < 1) return "Hace <1 min";
    if (mins < 60) return `${mins} min`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hrs}h ${rem}m`;
}

export default function VistaCocina() {
    const [filtro, setFiltro] = useState("cola");
    const [pedidos, setPedidos] = useState([]);
    const [menu, setMenu] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [autoSync] = useState(true);
    const [sonidoActivo, setSonidoActivo] = useState(true);
    const [actualizandoId, setActualizandoId] = useState(null);
    const [feedback, setFeedback] = useState(null);
    const [ahoraMs, setAhoraMs] = useState(() => Date.now());
    const idsVistosRef = useRef(null);

    const mapaPlatos = useMemo(() => {
        const mapa = new Map();
        for (const plato of menu) {
            mapa.set(Number(plato.id), plato.nombre);
        }
        return mapa;
    }, [menu]);

    const cargarPedidos = useCallback(async (silencioso = false) => {
        if (!silencioso) setCargando(true);
        try {
            const lista = await obtenerPedidos();
            // Cocina recibe SOLO pedidos ya pagados (Yape automático o Efectivo confirmado en Caja)
            const filtrados = lista.filter(
                (p) =>
                    p.estado !== "pendiente" &&
                    p.estado !== "pendiente_caja" &&
                    p.estado !== "cancelado" &&
                    (Boolean(p.pagado) || ESTADOS_VISIBLES_COCINA.has(p.estado))
            );
            setPedidos(filtrados);

            const activosCocina = filtrados
                .filter((p) => p.estado === "pagado" || p.estado === "en_preparacion")
                .map((p) => Number(p.id));

            if (idsVistosRef.current === null) {
                idsVistosRef.current = new Set(activosCocina);
            } else {
                const hayNuevo = activosCocina.some((id) => !idsVistosRef.current.has(id));
                if (hayNuevo && sonidoActivo) {
                    reproducirCampana("pedido");
                }
                for (const id of activosCocina) idsVistosRef.current.add(id);
            }
        } catch (err) {
            if (!silencioso) {
                setFeedback({ type: "error", message: err.message });
            }
        } finally {
            if (!silencioso) setCargando(false);
        }
    }, [sonidoActivo]);

    useEffect(() => {
        obtenerMenu().then(setMenu).catch(() => {});
        cargarPedidos(false);
    }, [cargarPedidos]);

    useEffect(() => {
        if (!autoSync) return undefined;
        const timer = window.setInterval(() => {
            cargarPedidos(true);
        }, 5000);
        return () => window.clearInterval(timer);
    }, [autoSync, cargarPedidos]);

    useEffect(() => {
        const clock = window.setInterval(() => setAhoraMs(Date.now()), 30000);
        return () => window.clearInterval(clock);
    }, []);

    const contadores = useMemo(() => {
        let nuevos = 0;
        let enFuego = 0;
        let listos = 0;
        for (const p of pedidos) {
            if (p.estado === "pagado") nuevos += 1;
            else if (p.estado === "en_preparacion") enFuego += 1;
            else if (p.estado === "listo") listos += 1;
        }
        return { nuevos, enFuego, listos };
    }, [pedidos]);

    const pedidosFiltrados = useMemo(() => {
        if (filtro === "cola") {
            return pedidos.filter((p) =>
                ["pagado", "en_preparacion", "listo"].includes(p.estado)
            );
        }
        return pedidos.filter((p) => p.estado === filtro);
    }, [pedidos, filtro]);

    const cambiarEstado = async (pedidoId, nuevoEstado) => {
        setActualizandoId(pedidoId);
        setFeedback(null);
        try {
            await actualizarEstadoPedido(pedidoId, nuevoEstado);
            setFeedback({
                type: "success",
                message: `Comanda #${pedidoId} actualizada a "${ESTADO_LABELS[nuevoEstado] || nuevoEstado}".`,
            });
            await cargarPedidos();
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setActualizandoId(null);
        }
    };

    return (
        <div className="kds-shell">
            <div className="kds-header">
                <div className="kds-header-top">
                    <div className="kds-brand">
                        <div className="kds-brand-icon" aria-hidden="true">
                            <ChefHat size={20} />
                        </div>
                        <div>
                            <h2 className="kds-title">Monitor de Cocina · KDS</h2>
                            <p className="kds-subtitle">
                                Comandas confirmadas con pago verificado, ordenadas por prioridad de pase.
                            </p>
                        </div>
                    </div>

                    <div className="kds-header-actions">
                        <button
                            type="button"
                            className={`kds-btn ${sonidoActivo ? "kds-btn-active" : ""}`}
                            onClick={() => {
                                const nuevo = !sonidoActivo;
                                setSonidoActivo(nuevo);
                                if (nuevo) reproducirCampana("pedido");
                            }}
                            title={sonidoActivo ? "Silenciar alertas sonoras" : "Activar alertas sonoras"}
                        >
                            {sonidoActivo ? <Volume2 size={15} /> : <VolumeX size={15} />}
                            <span>{sonidoActivo ? "Timbre activo" : "Silenciado"}</span>
                        </button>
                        <button
                            type="button"
                            className="kds-btn"
                            disabled={cargando}
                            onClick={() => cargarPedidos(false)}
                        >
                            <RefreshCw size={15} className={cargando ? "spin-icon" : ""} />
                            <span>{cargando ? "Actualizando..." : "Actualizar"}</span>
                        </button>
                    </div>
                </div>

                <div className="kds-kpis">
                    <div className="kds-kpi kds-kpi-new">
                        <span className="kds-kpi-label">Por iniciar</span>
                        <strong className="kds-kpi-val">{contadores.nuevos}</strong>
                    </div>
                    <div className="kds-kpi kds-kpi-fire">
                        <span className="kds-kpi-label">En fuego</span>
                        <strong className="kds-kpi-val">{contadores.enFuego}</strong>
                    </div>
                    <div className="kds-kpi kds-kpi-ready">
                        <span className="kds-kpi-label">Listos en pase</span>
                        <strong className="kds-kpi-val">{contadores.listos}</strong>
                    </div>
                </div>

                <div className="kds-filters">
                    {FILTROS_COCINA.map((f) => (
                        <button
                            key={f.value}
                            type="button"
                            className={`kds-filter-pill ${filtro === f.value ? "active" : ""}`}
                            onClick={() => {
                                setFeedback(null);
                                setFiltro(f.value);
                            }}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
            </div>

            {feedback && (
                <div className={`alert alert-${feedback.type}`} style={{ marginBottom: "1rem" }}>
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

            {cargando && pedidos.length === 0 ? (
                <div className="kds-empty">Cargando comandas confirmadas...</div>
            ) : pedidosFiltrados.length === 0 ? (
                <div className="kds-empty">
                    No hay comandas en esta cola. Los pedidos ingresan automáticamente apenas se confirma el pago.
                </div>
            ) : (
                <div className="kds-grid">
                    {pedidosFiltrados.map((pedido) => {
                        const ocupado = actualizandoId === pedido.id;
                        const totalUnidades = (pedido.items || []).reduce(
                            (acc, it) => acc + (Number(it.cantidad) || 0),
                            0
                        );
                        return (
                            <article key={pedido.id} className={`kds-ticket kds-ticket-${pedido.estado}`}>
                                <header className={`kds-ticket-head kds-head-${pedido.estado}`}>
                                    <div className="kds-ticket-head-left">
                                        <span className="kds-ticket-mesa">
                                            {pedido.numero_mesa || `Mesa #${pedido.mesa_id}`}
                                        </span>
                                        <span className="kds-ticket-id">Comanda #{pedido.id}</span>
                                    </div>
                                    <div className="kds-ticket-head-right">
                                        <span className="kds-ticket-status">
                                            {ESTADO_LABELS[pedido.estado] || pedido.estado}
                                        </span>
                                        <span className="kds-ticket-time">
                                            <Clock size={12} />
                                            <span>
                                                {formatearHora(pedido.creado_en)} ·{" "}
                                                {tiempoTranscurrido(pedido.creado_en, ahoraMs)}
                                            </span>
                                        </span>
                                    </div>
                                </header>

                                <div className="kds-ticket-subbar">
                                    <span>
                                        {pedido.cliente_nombre ? pedido.cliente_nombre : "Comensal"} ·{" "}
                                        {totalUnidades} {totalUnidades === 1 ? "plato" : "platos"}
                                    </span>
                                    <span className="kds-pay-tag">
                                        {pedido.metodo_pago === "efectivo" ? (
                                            <Banknote size={12} />
                                        ) : (
                                            <Smartphone size={12} />
                                        )}
                                        <span>
                                            {pedido.metodo_pago === "efectivo" ? "Efectivo" : "Yape"}
                                        </span>
                                    </span>
                                </div>

                                <ul className="kds-items">
                                    {(pedido.items || []).map((item) => (
                                        <li key={item.id} className="kds-item">
                                            <span className="kds-item-qty">{item.cantidad}x</span>
                                            <div className="kds-item-info">
                                                <div className="kds-item-name">
                                                    {mapaPlatos.get(Number(item.plato_id)) ||
                                                        `Plato #${item.plato_id}`}
                                                </div>
                                                {item.observaciones && (
                                                    <div className="kds-item-note">
                                                        {item.observaciones}
                                                    </div>
                                                )}
                                            </div>
                                        </li>
                                    ))}
                                </ul>

                                {pedido.notas && (
                                    <div className="kds-obs">
                                        <strong>Nota de mesa:</strong> {pedido.notas}
                                    </div>
                                )}

                                <footer className="kds-actions">
                                    {pedido.estado === "pagado" && (
                                        <>
                                            <button
                                                type="button"
                                                className="kds-action-btn kds-action-fire"
                                                disabled={ocupado}
                                                onClick={() =>
                                                    cambiarEstado(pedido.id, "en_preparacion")
                                                }
                                            >
                                                <Flame size={15} />
                                                <span>Iniciar preparación</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="kds-action-btn kds-action-ready"
                                                disabled={ocupado}
                                                onClick={() => cambiarEstado(pedido.id, "listo")}
                                            >
                                                <CheckCircle2 size={15} />
                                                <span>Listo</span>
                                            </button>
                                        </>
                                    )}

                                    {pedido.estado === "en_preparacion" && (
                                        <button
                                            type="button"
                                            className="kds-action-btn kds-action-ready kds-action-full"
                                            disabled={ocupado}
                                            onClick={() => cambiarEstado(pedido.id, "listo")}
                                        >
                                            <CheckCircle2 size={16} />
                                            <span>Marcar LISTO · Avisar a Mesero</span>
                                        </button>
                                    )}

                                    {pedido.estado === "listo" && (
                                        <div className="kds-ready-strip">
                                            <CheckCircle2 size={15} />
                                            <span>Listo en pase — esperando recojo del mesero</span>
                                        </div>
                                    )}

                                    {pedido.estado === "entregado" && (
                                        <div className="kds-done-strip">
                                            <span>Comanda entregada en mesa</span>
                                        </div>
                                    )}
                                </footer>
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
