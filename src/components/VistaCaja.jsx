import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    Banknote,
    CheckCircle2,
    IdCard,
    ReceiptText,
    RefreshCw,
    Smartphone,
    User,
} from "lucide-react";
import {
    actualizarEstadoPedido,
    obtenerMenu,
    obtenerPedidos,
} from "../services/api";
import BoletaModal from "./BoletaModal";

const ESTADOS_PAGADOS = new Set(["pagado", "en_preparacion", "listo", "entregado"]);

const FILTROS_CAJA = [
    { value: "efectivo_pendiente", label: "Efectivo por cobrar" },
    { value: "yape_pendiente", label: "Yape pendiente" },
    { value: "pagados_todos", label: "Pagados / En cocina" },
    { value: "cancelado", label: "Cancelados" },
    { value: "todos", label: "Todos" },
];

const ESTADO_LABELS = {
    pendiente: "Pendiente · Yape",
    pendiente_caja: "Pendiente en Caja",
    pagado: "Pagado · En cocina",
    en_preparacion: "En preparación",
    listo: "Listo",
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
    return fecha.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
}

export default function VistaCaja() {
    const [filtro, setFiltro] = useState("efectivo_pendiente");
    const [pedidos, setPedidos] = useState([]);
    const [menu, setMenu] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [autoSync, setAutoSync] = useState(true);
    const [actualizandoId, setActualizandoId] = useState(null);
    const [boletaState, setBoletaState] = useState({ pedido: null, autoPrint: false });
    const [feedback, setFeedback] = useState(null);

    const mapaPlatos = useMemo(() => {
        const m = new Map();
        for (const p of menu) m.set(Number(p.id), p.nombre);
        return m;
    }, [menu]);

    const cargarPedidos = useCallback(async (silencioso = false) => {
        if (!silencioso) setCargando(true);
        try {
            const lista = await obtenerPedidos();
            setPedidos(lista);
        } catch (err) {
            if (!silencioso) {
                setFeedback({ type: "error", message: err.message });
            }
        } finally {
            if (!silencioso) setCargando(false);
        }
    }, []);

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

    const resumen = useMemo(() => {
        let totalEfectivoPendiente = 0;
        let cantEfectivoPendiente = 0;
        let totalYapePendiente = 0;
        let cantYapePendiente = 0;
        let totalPagado = 0;
        let cantPagados = 0;

        for (const p of pedidos) {
            const monto = Number(p.total) || 0;
            const esPagado = Boolean(p.pagado) || ESTADOS_PAGADOS.has(p.estado);
            if (p.estado === "pendiente_caja") {
                totalEfectivoPendiente += monto;
                cantEfectivoPendiente += 1;
            } else if (p.estado === "pendiente") {
                totalYapePendiente += monto;
                cantYapePendiente += 1;
            } else if (esPagado && p.estado !== "cancelado") {
                totalPagado += monto;
                cantPagados += 1;
            }
        }
        return {
            totalEfectivoPendiente,
            cantEfectivoPendiente,
            totalYapePendiente,
            cantYapePendiente,
            totalPagado,
            cantPagados,
        };
    }, [pedidos]);

    const pedidosFiltrados = useMemo(() => {
        if (filtro === "todos") return pedidos;
        if (filtro === "efectivo_pendiente") {
            return pedidos.filter(
                (p) => p.estado === "pendiente_caja" || (p.metodo_pago === "efectivo" && !p.pagado && p.estado !== "cancelado")
            );
        }
        if (filtro === "yape_pendiente") {
            return pedidos.filter((p) => p.estado === "pendiente");
        }
        if (filtro === "pagados_todos") {
            return pedidos.filter(
                (p) =>
                    p.estado !== "cancelado" &&
                    (Boolean(p.pagado) || ESTADOS_PAGADOS.has(p.estado))
            );
        }
        return pedidos.filter((p) => p.estado === filtro);
    }, [pedidos, filtro]);

    const confirmarCobro = async (pedido, autoImprimir = true) => {
        setActualizandoId(pedido.id);
        setFeedback(null);
        try {
            const actualizado = await actualizarEstadoPedido(pedido.id, "pagado");
            const pedidoParaBoleta = {
                ...pedido,
                ...actualizado,
                estado: "pagado",
                pagado: true,
            };
            setFeedback({
                type: "success",
                message: `Cobro confirmado para Pedido #${pedido.id} (${formatearPrecio(pedido.total)}). Enviado a Cocina y boleta lista para imprimir.`,
            });
            setBoletaState({ pedido: pedidoParaBoleta, autoPrint: autoImprimir });
            await cargarPedidos(false);
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setActualizandoId(null);
        }
    };

    const anularPedido = async (pedido) => {
        setActualizandoId(pedido.id);
        setFeedback(null);
        try {
            await actualizarEstadoPedido(pedido.id, "cancelado");
            setFeedback({
                type: "success",
                message: `Pedido #${pedido.id} anulado.`,
            });
            await cargarPedidos(false);
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setActualizandoId(null);
        }
    };

    return (
        <div>
            <div className="kpi-grid">
                <div className="kpi-card">
                    <span className="kpi-label">
                        Efectivo por cobrar ({resumen.cantEfectivoPendiente})
                    </span>
                    <strong className="kpi-value kpi-accent">
                        {formatearPrecio(resumen.totalEfectivoPendiente)}
                    </strong>
                </div>
                <div className="kpi-card">
                    <span className="kpi-label">
                        Yape pendiente ({resumen.cantYapePendiente})
                    </span>
                    <strong className="kpi-value">
                        {formatearPrecio(resumen.totalYapePendiente)}
                    </strong>
                </div>
                <div className="kpi-card">
                    <span className="kpi-label">
                        Cobrado y en cocina ({resumen.cantPagados})
                    </span>
                    <strong className="kpi-value kpi-success">
                        {formatearPrecio(resumen.totalPagado)}
                    </strong>
                </div>
            </div>

            <div className="card" style={{ marginBottom: "1.25rem" }}>
                <div className="section-header">
                    <div>
                        <h2>Caja Principal · Cobro Efectivo y Boletas</h2>
                        <p className="mesa-meta">
                            Confirma los cobros en efectivo para habilitar Cocina e imprimir automáticamente la boleta.
                        </p>
                    </div>
                    <div className="toolbar-actions">
                        <button
                            type="button"
                            className={`pill ${autoSync ? "active" : ""}`}
                            onClick={() => setAutoSync((v) => !v)}
                        >
                            {autoSync ? "En vivo · 5s" : "Auto-sync pausado"}
                        </button>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={cargando}
                            onClick={() => cargarPedidos(false)}
                        >
                            <RefreshCw size={14} className={cargando ? "spin-icon" : ""} />
                            <span>{cargando ? "Actualizando..." : "Actualizar"}</span>
                        </button>
                    </div>
                </div>

                <div className="category-pills" style={{ marginBottom: 0 }}>
                    {FILTROS_CAJA.map((f) => (
                        <button
                            key={f.value}
                            type="button"
                            className={`pill ${filtro === f.value ? "active" : ""}`}
                            onClick={() => setFiltro(f.value)}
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
                <div className="card empty-state">Cargando cuentas...</div>
            ) : pedidosFiltrados.length === 0 ? (
                <div className="card empty-state">
                    {filtro === "efectivo_pendiente"
                        ? "No hay pedidos en efectivo pendientes de cobro en Caja."
                        : "No hay pedidos en esta vista de caja."}
                </div>
            ) : (
                <div className="orders-grid">
                    {pedidosFiltrados.map((pedido) => {
                        const ocupado = actualizandoId === pedido.id;
                        const pendienteEfectivo = pedido.estado === "pendiente_caja";
                        const pendienteYape = pedido.estado === "pendiente";
                        const yaPagado =
                            pedido.estado !== "cancelado" &&
                            (Boolean(pedido.pagado) || ESTADOS_PAGADOS.has(pedido.estado));
                        const esEfectivo = pedido.metodo_pago === "efectivo";

                        return (
                            <article key={pedido.id} className="order-card">
                                <div className="order-head">
                                    <div>
                                        <div className="order-id">
                                            Pedido #{pedido.id} · {pedido.numero_mesa}
                                        </div>
                                        <div className="order-meta">
                                            {pedido.codigo_qr} · {formatearHora(pedido.creado_en)}
                                        </div>
                                        <div
                                            className="mesa-chips"
                                            style={{ marginTop: "0.35rem" }}
                                        >
                                            <span className="meta-chip">
                                                {esEfectivo ? (
                                                    <Banknote size={12} />
                                                ) : (
                                                    <Smartphone size={12} />
                                                )}
                                                <span>{esEfectivo ? "Efectivo" : "Yape"}</span>
                                            </span>
                                            {pedido.cliente_nombre && (
                                                <span className="meta-chip">
                                                    <User size={12} />
                                                    <span>{pedido.cliente_nombre}</span>
                                                </span>
                                            )}
                                            {pedido.cliente_dni && (
                                                <span className="meta-chip">
                                                    <IdCard size={12} />
                                                    <span>DNI {pedido.cliente_dni}</span>
                                                </span>
                                            )}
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
                                            </div>
                                            <span>{formatearPrecio(item.subtotal)}</span>
                                        </li>
                                    ))}
                                </ul>

                                <div className="order-footer">
                                    <span>Total</span>
                                    <span>{formatearPrecio(pedido.total)}</span>
                                </div>

                                {pendienteEfectivo && (
                                    <div className="status-actions">
                                        <button
                                            type="button"
                                            className="btn btn-amber btn-sm"
                                            disabled={ocupado}
                                            onClick={() => confirmarCobro(pedido, true)}
                                        >
                                            <Banknote size={15} />
                                            <span>
                                                {ocupado
                                                    ? "Confirmando..."
                                                    : "Confirmar Cobro Efectivo"}
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            disabled={ocupado}
                                            onClick={() => anularPedido(pedido)}
                                        >
                                            Anular
                                        </button>
                                    </div>
                                )}

                                {pendienteYape && (
                                    <div className="status-actions">
                                        <button
                                            type="button"
                                            className="btn btn-yape btn-sm"
                                            disabled={ocupado}
                                            onClick={() => confirmarCobro(pedido, true)}
                                        >
                                            <CheckCircle2 size={14} />
                                            <span>
                                                {ocupado
                                                    ? "Confirmando..."
                                                    : "Confirmar Yape manual"}
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            disabled={ocupado}
                                            onClick={() => anularPedido(pedido)}
                                        >
                                            Anular
                                        </button>
                                    </div>
                                )}

                                {yaPagado && (
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm btn-full"
                                        onClick={() =>
                                            setBoletaState({ pedido, autoPrint: false })
                                        }
                                    >
                                        <ReceiptText size={15} />
                                        <span>Ver / Imprimir Boleta</span>
                                    </button>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}

            <BoletaModal
                pedido={boletaState.pedido}
                mapaPlatos={mapaPlatos}
                autoPrint={boletaState.autoPrint}
                onCerrar={() => setBoletaState({ pedido: null, autoPrint: false })}
            />
        </div>
    );
}
