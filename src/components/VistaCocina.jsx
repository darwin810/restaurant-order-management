import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Banknote, CheckCircle2, Flame, RefreshCw, Smartphone, Volume2, VolumeX } from "lucide-react";
import {
    actualizarEstadoPedido,
    obtenerMenu,
    obtenerPedidos,
} from "../services/api";
import { reproducirCampana } from "../utils/sonido";

const ESTADOS_VISIBLES_COCINA = new Set(["pagado", "en_preparacion", "listo", "entregado"]);

const FILTROS_COCINA = [
    { value: "cola", label: "Cola de cocina" },
    { value: "pagado", label: "Nuevos pagados" },
    { value: "en_preparacion", label: "En preparación" },
    { value: "listo", label: "Listos" },
    { value: "entregado", label: "Entregados" },
];

const ESTADO_LABELS = {
    pagado: "Pagado · Nuevo",
    en_preparacion: "En preparación",
    listo: "Listo para mesero",
    entregado: "Entregado",
    cancelado: "Cancelado",
};

function formatearPrecio(valor) {
    return `S/ ${(Number(valor) || 0).toFixed(2)}`;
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

export default function VistaCocina() {
    const [filtro, setFiltro] = useState("cola");
    const [pedidos, setPedidos] = useState([]);
    const [menu, setMenu] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [autoSync] = useState(true);
    const [sonidoActivo, setSonidoActivo] = useState(true);
    const [actualizandoId, setActualizandoId] = useState(null);
    const [feedback, setFeedback] = useState(null);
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
        <div>
            <div className="card" style={{ marginBottom: "1.25rem" }}>
                <div className="section-header">
                    <div>
                        <h2>Panel de Cocina (Solo pedidos pagados)</h2>
                        <p className="mesa-meta">
                            Aquí ingresan únicamente los pedidos con pago confirmado en caja.
                        </p>
                    </div>
                    <div className="toolbar-actions">
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                                const nuevo = !sonidoActivo;
                                setSonidoActivo(nuevo);
                                if (nuevo) reproducirCampana("pedido");
                            }}
                            title={sonidoActivo ? "Silenciar alertas sonoras" : "Activar alertas sonoras"}
                        >
                            {sonidoActivo ? <Volume2 size={14} /> : <VolumeX size={14} />}
                            <span>{sonidoActivo ? "Sonido activo" : "Silenciado"}</span>
                        </button>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={cargando}
                            onClick={() => cargarPedidos(false)}
                        >
                            <RefreshCw size={14} />
                            <span>{cargando ? "Actualizando..." : "Actualizar"}</span>
                        </button>
                    </div>
                </div>

                <div className="category-pills" style={{ marginBottom: 0 }}>
                    {FILTROS_COCINA.map((f) => (
                        <button
                            key={f.value}
                            type="button"
                            className={`pill ${filtro === f.value ? "active" : ""}`}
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

            {cargando && pedidos.length === 0 ? (
                <div className="card empty-state">Cargando comandas pagadas...</div>
            ) : pedidosFiltrados.length === 0 ? (
                <div className="card empty-state">
                    No hay pedidos pagados en esta cola de cocina. Los pedidos nuevos deben confirmarse primero en Caja.
                </div>
            ) : (
                <div className="orders-grid">
                    {pedidosFiltrados.map((pedido) => {
                        const ocupado = actualizandoId === pedido.id;
                        return (
                            <article key={pedido.id} className="order-card">
                                <div className="order-head">
                                    <div>
                                        <div className="order-id">
                                            Comanda #{pedido.id} · {pedido.numero_mesa}
                                            {pedido.cliente_nombre
                                                ? ` · ${pedido.cliente_nombre}`
                                                : ""}
                                        </div>
                                        <div className="order-meta">
                                            {pedido.codigo_qr} · {formatearHora(pedido.creado_en)}
                                        </div>
                                        <div className="mesa-chips" style={{ marginTop: "0.3rem" }}>
                                            <span className="meta-chip">
                                                {pedido.metodo_pago === "efectivo" ? (
                                                    <Banknote size={12} />
                                                ) : (
                                                    <Smartphone size={12} />
                                                )}
                                                <span>
                                                    Pagado ({pedido.metodo_pago === "efectivo" ? "Efectivo" : "Yape"})
                                                </span>
                                            </span>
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
                                    <span>Pagado</span>
                                    <span>{formatearPrecio(pedido.total)}</span>
                                </div>

                                {pedido.estado === "pagado" && (
                                    <div className="status-actions">
                                        <button
                                            type="button"
                                            className="btn btn-amber btn-sm"
                                            disabled={ocupado}
                                            onClick={() =>
                                                cambiarEstado(pedido.id, "en_preparacion")
                                            }
                                        >
                                            <Flame size={14} />
                                            <span>Iniciar preparación</span>
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            disabled={ocupado}
                                            onClick={() => cambiarEstado(pedido.id, "listo")}
                                        >
                                            <CheckCircle2 size={14} />
                                            <span>Marcar Listo</span>
                                        </button>
                                    </div>
                                )}

                                {pedido.estado === "en_preparacion" && (
                                    <button
                                        type="button"
                                        className="btn btn-dark btn-sm btn-full"
                                        disabled={ocupado}
                                        onClick={() => cambiarEstado(pedido.id, "listo")}
                                    >
                                        <CheckCircle2 size={15} />
                                        <span>Marcar Listo (Avisar a Mesero)</span>
                                    </button>
                                )}

                                {pedido.estado === "listo" && (
                                    <div className="order-note-box">
                                        Listo en pase — esperando entrega del mesero.
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
