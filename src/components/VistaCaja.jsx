import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, IdCard, ReceiptText, RefreshCw, User } from "lucide-react";
import {
    actualizarEstadoPedido,
    obtenerMenu,
    obtenerPedidos,
} from "../services/api";
import BoletaModal from "./BoletaModal";

const ESTADOS_PAGADOS = new Set(["pagado", "en_preparacion", "listo", "entregado"]);

const FILTROS_CAJA = [
    { value: "pendiente", label: "Pendientes de pago" },
    { value: "pagados_todos", label: "Pagados / En cocina" },
    { value: "cancelado", label: "Cancelados" },
    { value: "todos", label: "Todos" },
];

const ESTADO_LABELS = {
    pendiente: "Pendiente de pago",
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
    const [filtro, setFiltro] = useState("pendiente");
    const [pedidos, setPedidos] = useState([]);
    const [menu, setMenu] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [actualizandoId, setActualizandoId] = useState(null);
    const [boletaPedido, setBoletaPedido] = useState(null);
    const [feedback, setFeedback] = useState(null);

    const mapaPlatos = useMemo(() => {
        const m = new Map();
        for (const p of menu) m.set(Number(p.id), p.nombre);
        return m;
    }, [menu]);

    const cargarPedidos = useCallback(async () => {
        setCargando(true);
        try {
            const lista = await obtenerPedidos();
            setPedidos(lista);
        } catch (err) {
            setFeedback({ type: "error", message: err.message });
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        obtenerMenu().then(setMenu).catch(() => {});
        cargarPedidos();
    }, [cargarPedidos]);

    const resumen = useMemo(() => {
        let totalPorCobrar = 0;
        let totalPagado = 0;
        let cantPorCobrar = 0;
        let cantPagados = 0;

        for (const p of pedidos) {
            const monto = Number(p.total) || 0;
            if (p.estado === "pendiente") {
                totalPorCobrar += monto;
                cantPorCobrar += 1;
            } else if (ESTADOS_PAGADOS.has(p.estado)) {
                totalPagado += monto;
                cantPagados += 1;
            }
        }
        return { totalPorCobrar, totalPagado, cantPorCobrar, cantPagados };
    }, [pedidos]);

    const pedidosFiltrados = useMemo(() => {
        if (filtro === "todos") return pedidos;
        if (filtro === "pagados_todos") {
            return pedidos.filter((p) => ESTADOS_PAGADOS.has(p.estado));
        }
        return pedidos.filter((p) => p.estado === filtro);
    }, [pedidos, filtro]);

    const cambiarEstado = async (pedido, nuevoEstado, abrirBoletaAlPagar = false) => {
        setActualizandoId(pedido.id);
        setFeedback(null);
        try {
            await actualizarEstadoPedido(pedido.id, nuevoEstado);
            setFeedback({
                type: "success",
                message:
                    nuevoEstado === "pagado"
                        ? `Pago confirmado para Pedido #${pedido.id} (${formatearPrecio(pedido.total)}). Ya fue enviado a cocina y se generó la boleta.`
                        : `Pedido #${pedido.id} anulado.`,
            });
            if (abrirBoletaAlPagar) {
                setBoletaPedido({ ...pedido, estado: "pagado" });
            }
            await cargarPedidos();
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
                        Pendientes de pago ({resumen.cantPorCobrar})
                    </span>
                    <strong className="kpi-value kpi-accent">
                        {formatearPrecio(resumen.totalPorCobrar)}
                    </strong>
                </div>
                <div className="kpi-card">
                    <span className="kpi-label">
                        Cobrado y enviado a cocina ({resumen.cantPagados})
                    </span>
                    <strong className="kpi-value kpi-success">
                        {formatearPrecio(resumen.totalPagado)}
                    </strong>
                </div>
                <div className="kpi-card">
                    <span className="kpi-label">Total pedidos registrados</span>
                    <strong className="kpi-value">{pedidos.length}</strong>
                </div>
            </div>

            <div className="card" style={{ marginBottom: "1.25rem" }}>
                <div className="section-header">
                    <div>
                        <h2>Caja Principal · Verificación de Pago</h2>
                        <p className="mesa-meta">
                            Confirma el pago del cliente para emitir su boleta y liberar el pedido hacia cocina.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={cargando}
                        onClick={cargarPedidos}
                    >
                        <RefreshCw size={14} />
                        <span>{cargando ? "Actualizando..." : "Actualizar"}</span>
                    </button>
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
                    {filtro === "pendiente"
                        ? "No hay pedidos pendientes de pago en este momento."
                        : "No hay pedidos en esta vista de caja."}
                </div>
            ) : (
                <div className="orders-grid">
                    {pedidosFiltrados.map((pedido) => {
                        const ocupado = actualizandoId === pedido.id;
                        const pendientePago = pedido.estado === "pendiente";
                        const yaPagado = ESTADOS_PAGADOS.has(pedido.estado);

                        return (
                            <article key={pedido.id} className="order-card">
                                <div className="order-head">
                                    <div>
                                        <div className="order-id">
                                            Cuenta #{pedido.id} · {pedido.numero_mesa}
                                        </div>
                                        <div className="order-meta">
                                            {pedido.codigo_qr} · {formatearHora(pedido.creado_en)}
                                        </div>
                                        {(pedido.cliente_nombre || pedido.cliente_dni) && (
                                            <div
                                                className="mesa-chips"
                                                style={{ marginTop: "0.35rem" }}
                                            >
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
                                        )}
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

                                {pendientePago && (
                                    <div className="status-actions">
                                        <button
                                            type="button"
                                            className="btn btn-amber btn-sm"
                                            disabled={ocupado}
                                            onClick={() => cambiarEstado(pedido, "pagado", true)}
                                        >
                                            <CheckCircle2 size={14} />
                                            <span>
                                                {ocupado ? "Confirmando..." : "Confirmar pago"}
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            disabled={ocupado}
                                            onClick={() => cambiarEstado(pedido, "cancelado")}
                                        >
                                            Anular
                                        </button>
                                    </div>
                                )}

                                {yaPagado && (
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm btn-full"
                                        onClick={() => setBoletaPedido(pedido)}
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
                pedido={boletaPedido}
                mapaPlatos={mapaPlatos}
                onCerrar={() => setBoletaPedido(null)}
            />
        </div>
    );
}
