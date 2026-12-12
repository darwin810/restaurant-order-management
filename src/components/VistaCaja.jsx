import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    Banknote,
    BarChart3,
    Calculator,
    CheckCircle2,
    IdCard,
    LayoutGrid,
    List,
    Printer,
    ReceiptText,
    RefreshCw,
    RotateCcw,
    Search,
    Smartphone,
    User,
    X,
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

const DENOMINACIONES_PERU = [
    { valor: 100, centimos: 10000, tipo: "billete", label: "S/ 100", img: "/dinero/billete-100.png" },
    { valor: 50, centimos: 5000, tipo: "billete", label: "S/ 50", img: "/dinero/billete-50.png" },
    { valor: 20, centimos: 2000, tipo: "billete", label: "S/ 20", img: "/dinero/billete-20.png" },
    { valor: 10, centimos: 1000, tipo: "billete", label: "S/ 10", img: "/dinero/billete-10.png" },
    { valor: 5, centimos: 500, tipo: "moneda", label: "S/ 5", img: "/dinero/moneda-5.jpg" },
    { valor: 1, centimos: 100, tipo: "moneda", label: "S/ 1", img: "/dinero/moneda-1.png" },
    { valor: 0.5, centimos: 50, tipo: "moneda", label: "S/ 0.50", img: "/dinero/moneda-050.png" },
    { valor: 0.1, centimos: 10, tipo: "moneda", label: "S/ 0.10", img: "/dinero/moneda-010.jpg" },
];

function formatearPrecio(valor) {
    return `S/ ${(Number(valor) || 0).toFixed(2)}`;
}

function formatearHora(fechaIso) {
    if (!fechaIso) return "";
    const fecha = new Date(fechaIso);
    if (Number.isNaN(fecha.getTime())) return fechaIso;
    return fecha.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
}

function normalizarTexto(texto) {
    return String(texto || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
}

function calcularDesgloseVuelto(vueltoSoles) {
    let restanteCentimos = Math.round(Math.max(0, Number(vueltoSoles) || 0) * 100);
    const desglose = [];

    for (const denom of DENOMINACIONES_PERU) {
        if (restanteCentimos >= denom.centimos) {
            const cantidad = Math.floor(restanteCentimos / denom.centimos);
            restanteCentimos -= cantidad * denom.centimos;
            desglose.push({ ...denom, cantidad });
        }
    }

    return { desglose, remanenteCentimos: restanteCentimos };
}

export default function VistaCaja() {
    const [filtro, setFiltro] = useState("efectivo_pendiente");
    const [busqueda, setBusqueda] = useState("");
    const [modoVista, setModoVista] = useState("tabla");
    const [pedidos, setPedidos] = useState([]);
    const [menu, setMenu] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [autoSync, setAutoSync] = useState(true);
    const [actualizandoId, setActualizandoId] = useState(null);
    const [boletaState, setBoletaState] = useState({ pedido: null, autoPrint: false });
    const [feedback, setFeedback] = useState(null);

    // Modal calculadora de cobro en efectivo + vuelto con billetes/monedas del Perú
    const [pedidoCobro, setPedidoCobro] = useState(null);
    const [recibidoInput, setRecibidoInput] = useState("");
    const [conteoBilletesRecibidos, setConteoBilletesRecibidos] = useState({});

    // Modal Cierre de Caja / Reporte del Día
    const [cierreAbierto, setCierreAbierto] = useState(false);
    const [alcanceCierre, setAlcanceCierre] = useState("hoy");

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

    const busquedaNorm = normalizarTexto(busqueda);

    const pedidosFiltrados = useMemo(() => {
        // Siempre ordenar del más reciente al más antiguo para atención rápida en Caja
        const ordenados = [...pedidos].sort((a, b) => Number(b.id) - Number(a.id));

        // Cuando hay texto en el buscador, buscar dinámicamente en TODOS los pedidos (pendientes y boletas pagadas)
        if (!busquedaNorm) {
            if (filtro === "efectivo_pendiente") {
                return ordenados.filter(
                    (p) =>
                        p.estado === "pendiente_caja" ||
                        (p.metodo_pago === "efectivo" && !p.pagado && p.estado !== "cancelado")
                );
            }
            if (filtro === "yape_pendiente") {
                return ordenados.filter((p) => p.estado === "pendiente");
            }
            if (filtro === "pagados_todos") {
                return ordenados.filter(
                    (p) =>
                        p.estado !== "cancelado" &&
                        (Boolean(p.pagado) || ESTADOS_PAGADOS.has(p.estado))
                );
            }
            if (filtro !== "todos") {
                return ordenados.filter((p) => p.estado === filtro);
            }
            return ordenados;
        }

        const tokens = busquedaNorm.split(/\s+/).filter(Boolean);
        return ordenados.filter((p) => {
            const serie = `b001-${String(p.id).padStart(6, "0")}`;
            const nombresPlatos = (p.items || [])
                .map((it) => mapaPlatos.get(Number(it.plato_id)) || "")
                .join(" ");
            const campos = [
                p.cliente_nombre,
                p.cliente_dni,
                p.numero_mesa,
                p.codigo_qr,
                `#${p.id}`,
                String(p.id),
                serie,
                nombresPlatos,
            ]
                .map(normalizarTexto)
                .join(" ");
            return tokens.every((tok) => campos.includes(tok));
        });
    }, [pedidos, filtro, busquedaNorm, mapaPlatos]);

    const abrirModalCobro = (pedido) => {
        setPedidoCobro(pedido);
        setRecibidoInput("");
        setConteoBilletesRecibidos({});
    };

    const cerrarModalCobro = () => {
        setPedidoCobro(null);
        setRecibidoInput("");
        setConteoBilletesRecibidos({});
    };

    const sumarDenominacion = (denom) => {
        const actual = Number(recibidoInput) || 0;
        const nuevo = Math.round((actual + denom.valor) * 100) / 100;
        setRecibidoInput(nuevo.toFixed(2));
        setConteoBilletesRecibidos((prev) => ({
            ...prev,
            [denom.label]: (prev[denom.label] || 0) + 1,
        }));
    };

    const establecerMontoExacto = () => {
        if (!pedidoCobro) return;
        const total = Number(pedidoCobro.total) || 0;
        setRecibidoInput(total.toFixed(2));
        setConteoBilletesRecibidos({});
    };

    const limpiarRecibido = () => {
        setRecibidoInput("");
        setConteoBilletesRecibidos({});
    };

    const confirmarCobro = async (pedido, autoImprimir = true, infoEfectivo = null) => {
        setActualizandoId(pedido.id);
        setFeedback(null);
        try {
            const actualizado = await actualizarEstadoPedido(pedido.id, "pagado");
            const pedidoParaBoleta = {
                ...pedido,
                ...actualizado,
                estado: "pagado",
                pagado: true,
                ...(infoEfectivo ? { _pagoEfectivo: infoEfectivo } : {}),
            };
            const extraVuelto =
                infoEfectivo && infoEfectivo.vuelto > 0
                    ? ` · Recibido ${formatearPrecio(infoEfectivo.recibido)} · Vuelto ${formatearPrecio(infoEfectivo.vuelto)}`
                    : "";
            setFeedback({
                type: "success",
                message: `Cobro confirmado para Pedido #${pedido.id} (${formatearPrecio(pedido.total)}${extraVuelto}). Enviado a Cocina y boleta lista para imprimir.`,
            });
            cerrarModalCobro();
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

    // Cálculos en tiempo real del modal de cobro
    const totalCobro = pedidoCobro ? Number(pedidoCobro.total) || 0 : 0;
    const montoRecibidoNum = Number(recibidoInput) || 0;
    const diferenciaCobro = Math.round((montoRecibidoNum - totalCobro) * 100) / 100;
    const alcanzaPago = montoRecibidoNum > 0 && diferenciaCobro >= 0;
    const vueltoCalculado = alcanzaPago ? diferenciaCobro : 0;
    const faltaPagar =
        montoRecibidoNum > 0 && diferenciaCobro < 0 ? Math.abs(diferenciaCobro) : 0;
    const { desglose: desgloseVuelto, remanenteCentimos } = useMemo(
        () => calcularDesgloseVuelto(vueltoCalculado),
        [vueltoCalculado]
    );

    const billetes = DENOMINACIONES_PERU.filter((d) => d.tipo === "billete");
    const monedas = DENOMINACIONES_PERU.filter((d) => d.tipo === "moneda");

    // Reporte de Cierre de Caja (Hoy o Histórico)
    const reporteCierre = useMemo(() => {
        const hoy = new Date();
        const esMismoDia = (iso) => {
            if (!iso) return false;
            const d = new Date(iso);
            if (Number.isNaN(d.getTime())) return false;
            return (
                d.getFullYear() === hoy.getFullYear() &&
                d.getMonth() === hoy.getMonth() &&
                d.getDate() === hoy.getDate()
            );
        };

        const pagados = pedidos.filter((p) => {
            const esPagado = Boolean(p.pagado) || ESTADOS_PAGADOS.has(p.estado);
            if (!esPagado || p.estado === "cancelado") return false;
            if (alcanceCierre === "hoy") return esMismoDia(p.creado_en);
            return true;
        });

        let totalVendido = 0;
        let efectivoTotal = 0;
        let efectivoCant = 0;
        let yapeTotal = 0;
        let yapeCant = 0;
        let totalDescuentos = 0;
        const conteoPlatos = new Map();

        for (const p of pagados) {
            const total = Number(p.total) || 0;
            totalVendido += total;
            totalDescuentos += Number(p.descuento) || 0;
            if (p.metodo_pago === "efectivo") {
                efectivoTotal += total;
                efectivoCant += 1;
            } else {
                yapeTotal += total;
                yapeCant += 1;
            }
            for (const it of p.items || []) {
                const pid = Number(it.plato_id);
                const nombre = mapaPlatos.get(pid) || `Plato #${pid}`;
                const prev = conteoPlatos.get(nombre) || { nombre, cantidad: 0, total: 0 };
                prev.cantidad += Number(it.cantidad) || 0;
                prev.total += Number(it.subtotal) || 0;
                conteoPlatos.set(nombre, prev);
            }
        }

        const cantPedidos = pagados.length;
        const ticketPromedio = cantPedidos > 0 ? totalVendido / cantPedidos : 0;
        const topPlatos = Array.from(conteoPlatos.values())
            .sort((a, b) => b.cantidad - a.cantidad || b.total - a.total)
            .slice(0, 5);

        return {
            cantPedidos,
            totalVendido,
            ticketPromedio,
            efectivoTotal,
            efectivoCant,
            yapeTotal,
            yapeCant,
            totalDescuentos,
            topPlatos,
        };
    }, [pedidos, alcanceCierre, mapaPlatos]);

    const imprimirCierreCaja = () => {
        const ahora = new Date();
        const fechaTexto = ahora.toLocaleString("es-PE", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
        });
        const tituloPeriodo = alcanceCierre === "hoy" ? "CIERRE DEL DÍA (HOY)" : "REPORTE ACUMULADO";
        const filasTop =
            reporteCierre.topPlatos.length > 0
                ? reporteCierre.topPlatos
                      .map(
                          (pl) =>
                              `<div class="row"><span>${pl.cantidad}x ${pl.nombre}</span><span>${formatearPrecio(pl.total)}</span></div>`
                      )
                      .join("")
                : `<div class="muted">Sin ventas registradas en este periodo.</div>`;

        const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<title>Cierre de Caja - El Sazón</title>
<style>
  @page { size: 80mm auto; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { width: 72mm; margin: 0 auto; padding: 4mm 2mm; font-family: "Courier New", monospace; font-size: 11px; color: #000; background: #fff; }
  .center { text-align: center; }
  .title { font-size: 13px; font-weight: 800; letter-spacing: 0.04em; }
  .sub { font-size: 10px; margin-top: 2px; }
  .sep { border-top: 1px dashed #000; margin: 7px 0; }
  .row { display: flex; justify-content: space-between; gap: 6px; margin: 3px 0; }
  .bold { font-weight: 800; }
  .total { font-size: 13px; font-weight: 900; }
  .muted { font-size: 10px; color: #333; text-align: center; margin: 4px 0; }
</style>
</head>
<body>
  <div class="center">
    <div class="title">EL SAZÓN GOURMET S.A.C.</div>
    <div class="sub">R.U.C. 20608472915</div>
    <div class="sub bold" style="margin-top:4px;">${tituloPeriodo}</div>
    <div class="sub">Emitido: ${fechaTexto}</div>
  </div>
  <div class="sep"></div>
  <div class="row"><span>Pedidos cobrados:</span><span class="bold">${reporteCierre.cantPedidos}</span></div>
  <div class="row"><span>Efectivo (${reporteCierre.efectivoCant}):</span><span class="bold">${formatearPrecio(reporteCierre.efectivoTotal)}</span></div>
  <div class="row"><span>Yape (${reporteCierre.yapeCant}):</span><span class="bold">${formatearPrecio(reporteCierre.yapeTotal)}</span></div>
  <div class="row"><span>Ticket promedio:</span><span>${formatearPrecio(reporteCierre.ticketPromedio)}</span></div>
  ${reporteCierre.totalDescuentos > 0 ? `<div class="row"><span>Descuentos aplicados:</span><span>-${formatearPrecio(reporteCierre.totalDescuentos)}</span></div>` : ""}
  <div class="sep"></div>
  <div class="row total"><span>TOTAL RECAUDADO:</span><span>${formatearPrecio(reporteCierre.totalVendido)}</span></div>
  <div class="sep"></div>
  <div class="bold" style="margin-bottom:4px;">TOP PLATOS VENDIDOS</div>
  ${filasTop}
  <div class="sep"></div>
  <div class="muted">Documento de control interno · Caja El Sazón</div>
</body>
</html>`;

        const iframe = document.createElement("iframe");
        iframe.style.position = "fixed";
        iframe.style.right = "0";
        iframe.style.bottom = "0";
        iframe.style.width = "0";
        iframe.style.height = "0";
        iframe.style.border = "0";
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow?.document;
        if (!doc) {
            iframe.remove();
            return;
        }
        doc.open();
        doc.write(html);
        doc.close();
        iframe.onload = () => {
            try {
                iframe.contentWindow?.focus();
                iframe.contentWindow?.print();
            } finally {
                window.setTimeout(() => iframe.remove(), 1200);
            }
        };
    };

    return (
        <div>
            {/* Buscador rápido destacado arriba de todo para pedidos masivos */}
            <div className="card caja-finder-hero">
                <div className="caja-finder-head">
                    <div>
                        <span className="caja-finder-kicker">BÚSQUEDA RÁPIDA EN CAJA</span>
                        <h2 className="caja-finder-title">
                            Buscar recibo o pedido por nombre de cliente
                        </h2>
                    </div>
                    <div className="toolbar-actions">
                        <div className="caja-view-toggle" role="group" aria-label="Modo de vista">
                            <button
                                type="button"
                                className={`caja-view-btn ${modoVista === "tabla" ? "active" : ""}`}
                                onClick={() => setModoVista("tabla")}
                                title="Tabla compacta para muchos pedidos"
                            >
                                <List size={14} />
                                <span>Lista rápida</span>
                            </button>
                            <button
                                type="button"
                                className={`caja-view-btn ${modoVista === "tarjetas" ? "active" : ""}`}
                                onClick={() => setModoVista("tarjetas")}
                                title="Vista de tarjetas"
                            >
                                <LayoutGrid size={14} />
                                <span>Tarjetas</span>
                            </button>
                        </div>
                        <button
                            type="button"
                            className="btn btn-dark btn-sm"
                            onClick={() => setCierreAbierto(true)}
                        >
                            <BarChart3 size={14} />
                            <span>Cierre de Caja</span>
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

                <div className="caja-search-row" style={{ marginBottom: "0.75rem" }}>
                    <div className="caja-search-wrap caja-search-wrap-lg">
                        <Search size={18} className="caja-search-icon" aria-hidden="true" />
                        <input
                            className="input caja-search-input caja-search-input-lg"
                            type="search"
                            placeholder="Escribe el nombre del cliente (ej. Yerson), DNI, mesa o recibo B001-..."
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            aria-label="Buscar recibo o pedido por nombre en caja"
                        />
                        {busqueda && (
                            <button
                                type="button"
                                className="caja-search-clear"
                                onClick={() => setBusqueda("")}
                                aria-label="Limpiar búsqueda"
                            >
                                <X size={15} />
                            </button>
                        )}
                    </div>
                    {busquedaNorm && (
                        <span className="caja-search-count">
                            {pedidosFiltrados.length}{" "}
                            {pedidosFiltrados.length === 1 ? "recibo encontrado" : "recibos encontrados"}
                        </span>
                    )}
                </div>

                <div className="category-pills" style={{ marginBottom: 0 }}>
                    {FILTROS_CAJA.map((f) => (
                        <button
                            key={f.value}
                            type="button"
                            className={`pill ${!busquedaNorm && filtro === f.value ? "active" : ""}`}
                            onClick={() => {
                                setBusqueda("");
                                setFiltro(f.value);
                            }}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
            </div>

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
                    {busquedaNorm
                        ? `No se encontraron recibos ni pedidos para "${busqueda}".`
                        : filtro === "efectivo_pendiente"
                        ? "No hay pedidos en efectivo pendientes de cobro en Caja."
                        : "No hay pedidos en esta vista de caja."}
                </div>
            ) : modoVista === "tabla" ? (
                <div className="card caja-table-card">
                    <div className="caja-table-scroll">
                        <table className="caja-table">
                            <thead>
                                <tr>
                                    <th>Recibo / Hora</th>
                                    <th>Cliente y DNI</th>
                                    <th>Mesa</th>
                                    <th>Detalle</th>
                                    <th>Total</th>
                                    <th>Estado</th>
                                    <th style={{ textAlign: "right" }}>Acción rápida</th>
                                </tr>
                            </thead>
                            <tbody>
                                {pedidosFiltrados.map((pedido) => {
                                    const ocupado = actualizandoId === pedido.id;
                                    const pendienteEfectivo = pedido.estado === "pendiente_caja";
                                    const pendienteYape = pedido.estado === "pendiente";
                                    const yaPagado =
                                        pedido.estado !== "cancelado" &&
                                        (Boolean(pedido.pagado) ||
                                            ESTADOS_PAGADOS.has(pedido.estado));
                                    const esEfectivo = pedido.metodo_pago === "efectivo";
                                    const serieBoleta = `B001-${String(pedido.id).padStart(6, "0")}`;
                                    const resumenPlatos = (pedido.items || [])
                                        .map(
                                            (it) =>
                                                `${it.cantidad}x ${
                                                    mapaPlatos.get(Number(it.plato_id)) ||
                                                    `#${it.plato_id}`
                                                }`
                                        )
                                        .join(", ");

                                    return (
                                        <tr key={pedido.id}>
                                            <td>
                                                <div className="caja-td-main">#{pedido.id}</div>
                                                <div className="caja-td-sub">
                                                    {serieBoleta} · {formatearHora(pedido.creado_en)}
                                                </div>
                                            </td>
                                            <td>
                                                <div className="caja-td-main">
                                                    {pedido.cliente_nombre || "Sin nombre"}
                                                </div>
                                                <div className="caja-td-sub">
                                                    {pedido.cliente_dni
                                                        ? `DNI ${pedido.cliente_dni}`
                                                        : "Sin DNI"}{" "}
                                                    · {esEfectivo ? "Efectivo" : "Yape"}
                                                </div>
                                            </td>
                                            <td>
                                                <span className="caja-td-main">
                                                    {pedido.numero_mesa}
                                                </span>
                                            </td>
                                            <td className="caja-td-items" title={resumenPlatos}>
                                                {resumenPlatos || "—"}
                                            </td>
                                            <td>
                                                <strong className="caja-td-total">
                                                    {formatearPrecio(pedido.total)}
                                                </strong>
                                            </td>
                                            <td>
                                                <span className={`badge badge-${pedido.estado}`}>
                                                    {ESTADO_LABELS[pedido.estado] || pedido.estado}
                                                </span>
                                            </td>
                                            <td className="caja-td-actions">
                                                {pendienteEfectivo && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="btn btn-amber btn-sm"
                                                            disabled={ocupado}
                                                            onClick={() => abrirModalCobro(pedido)}
                                                        >
                                                            <Calculator size={14} />
                                                            <span>Cobrar</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-sm"
                                                            disabled={ocupado}
                                                            onClick={() => anularPedido(pedido)}
                                                        >
                                                            Anular
                                                        </button>
                                                    </>
                                                )}
                                                {pendienteYape && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="btn btn-yape btn-sm"
                                                            disabled={ocupado}
                                                            onClick={() =>
                                                                confirmarCobro(pedido, true)
                                                            }
                                                        >
                                                            <CheckCircle2 size={14} />
                                                            <span>Confirmar Yape</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-sm"
                                                            disabled={ocupado}
                                                            onClick={() => anularPedido(pedido)}
                                                        >
                                                            Anular
                                                        </button>
                                                    </>
                                                )}
                                                {yaPagado && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="btn btn-dark btn-sm"
                                                            onClick={() =>
                                                                setBoletaState({
                                                                    pedido,
                                                                    autoPrint: false,
                                                                })
                                                            }
                                                        >
                                                            <ReceiptText size={14} />
                                                            <span>Ver Recibo</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-sm"
                                                            title="Imprimir ticket térmico"
                                                            onClick={() =>
                                                                setBoletaState({
                                                                    pedido,
                                                                    autoPrint: true,
                                                                })
                                                            }
                                                        >
                                                            <Printer size={14} />
                                                        </button>
                                                    </>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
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
                        const serieBoleta = `B001-${String(pedido.id).padStart(6, "0")}`;

                        return (
                            <article key={pedido.id} className="order-card">
                                <div className="order-head">
                                    <div>
                                        <div className="order-id">
                                            Pedido #{pedido.id} · {pedido.numero_mesa}
                                        </div>
                                        <div className="order-meta">
                                            {serieBoleta} · {formatearHora(pedido.creado_en)}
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
                                            onClick={() => abrirModalCobro(pedido)}
                                        >
                                            <Calculator size={15} />
                                            <span>
                                                {ocupado
                                                    ? "Confirmando..."
                                                    : "Cobrar y Calcular Vuelto"}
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
                                        <span>Ver / Imprimir Boleta ({serieBoleta})</span>
                                    </button>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}

            {/* Modal POS de Cobro en Efectivo + Calculadora Visual de Vuelto */}
            {pedidoCobro && (
                <div className="welcome-backdrop" onClick={cerrarModalCobro}>
                    <div
                        className="caja-cobro-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-label={`Cobro en efectivo Pedido #${pedidoCobro.id}`}
                    >
                        <div className="admin-modal-header">
                            <div>
                                <h3>
                                    Cobro en Efectivo · Pedido #{pedidoCobro.id}
                                </h3>
                                <p className="mesa-meta">
                                    {pedidoCobro.numero_mesa}
                                    {pedidoCobro.cliente_nombre
                                        ? ` · ${pedidoCobro.cliente_nombre}`
                                        : ""}
                                    {pedidoCobro.cliente_dni
                                        ? ` · DNI ${pedidoCobro.cliente_dni}`
                                        : ""}
                                </p>
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={cerrarModalCobro}
                            >
                                <X size={15} />
                            </button>
                        </div>

                        <div className="caja-cobro-body">
                            {/* Resumen numérico de 3 columnas (tabular-nums) */}
                            <div className="cobro-metrics-grid">
                                <div className="cobro-metric">
                                    <span className="cobro-metric-label">Total a cobrar</span>
                                    <strong className="cobro-metric-value">
                                        {formatearPrecio(totalCobro)}
                                    </strong>
                                </div>
                                <div className="cobro-metric">
                                    <span className="cobro-metric-label">Recibido</span>
                                    <strong className="cobro-metric-value cobro-val-accent">
                                        {formatearPrecio(montoRecibidoNum)}
                                    </strong>
                                </div>
                                <div
                                    className={`cobro-metric ${
                                        alcanzaPago
                                            ? "cobro-metric-ok"
                                            : faltaPagar > 0
                                            ? "cobro-metric-err"
                                            : ""
                                    }`}
                                >
                                    <span className="cobro-metric-label">
                                        {faltaPagar > 0 ? "Falta" : "Vuelto a devolver"}
                                    </span>
                                    <strong className="cobro-metric-value">
                                        {faltaPagar > 0
                                            ? formatearPrecio(faltaPagar)
                                            : formatearPrecio(vueltoCalculado)}
                                    </strong>
                                </div>
                            </div>

                            {/* Entrada manual + botones rápidos */}
                            <div className="cobro-manual-row">
                                <label className="cobro-manual-label" htmlFor="cobro-recibido-input">
                                    Monto entregado por el cliente (S/):
                                </label>
                                <div className="cobro-manual-controls">
                                    <input
                                        id="cobro-recibido-input"
                                        className="input cobro-amount-input"
                                        type="number"
                                        step="0.10"
                                        min="0"
                                        placeholder="0.00"
                                        value={recibidoInput}
                                        onChange={(e) => {
                                            setRecibidoInput(e.target.value);
                                            setConteoBilletesRecibidos({});
                                        }}
                                    />
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        onClick={establecerMontoExacto}
                                    >
                                        Exacto
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        onClick={limpiarRecibido}
                                        title="Reiniciar monto"
                                    >
                                        <RotateCcw size={14} />
                                        <span>Limpiar</span>
                                    </button>
                                </div>
                            </div>

                            {/* Selector táctil de Billetes Reales del Perú */}
                            <div>
                                <div className="cobro-section-label">
                                    Toca los billetes recibidos (se suman automáticamente):
                                </div>
                                <div className="bills-grid">
                                    {billetes.map((denom) => {
                                        const veces = conteoBilletesRecibidos[denom.label] || 0;
                                        return (
                                            <button
                                                key={denom.label}
                                                type="button"
                                                className={`bill-btn ${veces > 0 ? "selected" : ""}`}
                                                onClick={() => sumarDenominacion(denom)}
                                            >
                                                <img
                                                    src={denom.img}
                                                    alt={`Billete de ${denom.label}`}
                                                    className="bill-img"
                                                />
                                                <span className="denom-caption">
                                                    <span>{denom.label}</span>
                                                    {veces > 0 && (
                                                        <span className="denom-count">
                                                            {veces}x
                                                        </span>
                                                    )}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Selector táctil de Monedas Reales del Perú */}
                            <div>
                                <div className="cobro-section-label">Monedas recibidas:</div>
                                <div className="coins-grid">
                                    {monedas.map((denom) => {
                                        const veces = conteoBilletesRecibidos[denom.label] || 0;
                                        return (
                                            <button
                                                key={denom.label}
                                                type="button"
                                                className={`coin-btn ${veces > 0 ? "selected" : ""}`}
                                                onClick={() => sumarDenominacion(denom)}
                                            >
                                                <img
                                                    src={denom.img}
                                                    alt={`Moneda de ${denom.label}`}
                                                    className="coin-img"
                                                />
                                                <span className="denom-caption">
                                                    <span>{denom.label}</span>
                                                    {veces > 0 && (
                                                        <span className="denom-count">
                                                            {veces}x
                                                        </span>
                                                    )}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Desglose visual del vuelto con fotos reales de billetes y monedas */}
                            {alcanzaPago && vueltoCalculado > 0 && (
                                <div className="vuelto-breakdown-box">
                                    <div className="vuelto-breakdown-head">
                                        <span>Desglose sugerido del vuelto</span>
                                        <strong>{formatearPrecio(vueltoCalculado)}</strong>
                                    </div>
                                    <div className="vuelto-items-strip">
                                        {desgloseVuelto.map((item) => (
                                            <div key={item.label} className="vuelto-item-chip">
                                                <span className="vuelto-qty-tag">
                                                    {item.cantidad}x
                                                </span>
                                                <img
                                                    src={item.img}
                                                    alt={item.label}
                                                    className={
                                                        item.tipo === "billete"
                                                            ? "vuelto-bill-thumb"
                                                            : "vuelto-coin-thumb"
                                                    }
                                                />
                                                <span className="vuelto-denom-text">
                                                    {item.label}
                                                </span>
                                            </div>
                                        ))}
                                        {remanenteCentimos > 0 && (
                                            <span className="mesa-meta">
                                                + S/ {(remanenteCentimos / 100).toFixed(2)}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            )}

                            {alcanzaPago && vueltoCalculado === 0 && (
                                <div className="vuelto-exacto-banner">
                                    <CheckCircle2 size={16} />
                                    <span>Pago exacto · Sin vuelto pendiente</span>
                                </div>
                            )}
                        </div>

                        <div className="caja-cobro-footer">
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={cerrarModalCobro}
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className="btn btn-deliver"
                                disabled={!alcanzaPago || actualizandoId === pedidoCobro.id}
                                onClick={() =>
                                    confirmarCobro(pedidoCobro, true, {
                                        recibido: montoRecibidoNum,
                                        vuelto: vueltoCalculado,
                                    })
                                }
                            >
                                <CheckCircle2 size={16} />
                                <span>
                                    {actualizandoId === pedidoCobro.id
                                        ? "Confirmando..."
                                        : `Confirmar Cobro e Imprimir Boleta`}
                                </span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {cierreAbierto && (
                <div
                    className="modal-backdrop"
                    onClick={() => setCierreAbierto(false)}
                >
                    <div
                        className="cierre-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Cierre de Caja"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="boleta-header">
                            <div>
                                <h3 style={{ margin: 0, fontSize: "1.02rem" }}>
                                    Cierre de Caja · Reporte Financiero
                                </h3>
                                <span className="mesa-meta">
                                    Arqueo de ventas cobradas en Efectivo y Yape
                                </span>
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setCierreAbierto(false)}
                            >
                                <X size={14} />
                                <span>Cerrar</span>
                            </button>
                        </div>

                        <div className="cierre-body">
                            <div className="cierre-period-bar">
                                <button
                                    type="button"
                                    className={`pill ${alcanceCierre === "hoy" ? "active" : ""}`}
                                    onClick={() => setAlcanceCierre("hoy")}
                                >
                                    Turno de hoy
                                </button>
                                <button
                                    type="button"
                                    className={`pill ${alcanceCierre === "todos" ? "active" : ""}`}
                                    onClick={() => setAlcanceCierre("todos")}
                                >
                                    Todo el historial
                                </button>
                            </div>

                            <div className="cierre-kpis">
                                <div className="cierre-kpi cierre-kpi-total">
                                    <span className="cierre-kpi-label">Total recaudado</span>
                                    <strong className="cierre-kpi-val">
                                        {formatearPrecio(reporteCierre.totalVendido)}
                                    </strong>
                                    <span className="cierre-kpi-sub">
                                        {reporteCierre.cantPedidos}{" "}
                                        {reporteCierre.cantPedidos === 1 ? "boleta cobrada" : "boletas cobradas"}
                                    </span>
                                </div>
                                <div className="cierre-kpi">
                                    <span className="cierre-kpi-label">Efectivo en caja</span>
                                    <strong className="cierre-kpi-val">
                                        {formatearPrecio(reporteCierre.efectivoTotal)}
                                    </strong>
                                    <span className="cierre-kpi-sub">
                                        {reporteCierre.efectivoCant} pagos en efectivo
                                    </span>
                                </div>
                                <div className="cierre-kpi">
                                    <span className="cierre-kpi-label">Pagos con Yape</span>
                                    <strong className="cierre-kpi-val">
                                        {formatearPrecio(reporteCierre.yapeTotal)}
                                    </strong>
                                    <span className="cierre-kpi-sub">
                                        {reporteCierre.yapeCant} transferencias Yape
                                    </span>
                                </div>
                                <div className="cierre-kpi">
                                    <span className="cierre-kpi-label">Ticket promedio</span>
                                    <strong className="cierre-kpi-val">
                                        {formatearPrecio(reporteCierre.ticketPromedio)}
                                    </strong>
                                    <span className="cierre-kpi-sub">
                                        {reporteCierre.totalDescuentos > 0
                                            ? `Cupones: -${formatearPrecio(reporteCierre.totalDescuentos)}`
                                            : "Sin descuentos"}
                                    </span>
                                </div>
                            </div>

                            <div className="cierre-top-box">
                                <div className="cierre-top-head">
                                    <span>Top 5 platos más vendidos</span>
                                    <span>Importe</span>
                                </div>
                                {reporteCierre.topPlatos.length === 0 ? (
                                    <p className="mesa-meta" style={{ margin: "0.5rem 0 0" }}>
                                        No hay ventas cobradas en este periodo.
                                    </p>
                                ) : (
                                    <div className="cierre-top-list">
                                        {reporteCierre.topPlatos.map((plato, idx) => (
                                            <div key={plato.nombre} className="cierre-top-row">
                                                <div className="cierre-top-name">
                                                    <span className="cierre-rank">{idx + 1}</span>
                                                    <span>{plato.nombre}</span>
                                                    <span className="cierre-qty-pill">
                                                        {plato.cantidad}x
                                                    </span>
                                                </div>
                                                <strong className="cierre-top-amount">
                                                    {formatearPrecio(plato.total)}
                                                </strong>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="caja-cobro-footer">
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setCierreAbierto(false)}
                            >
                                Cerrar
                            </button>
                            <button
                                type="button"
                                className="btn btn-dark btn-sm"
                                onClick={imprimirCierreCaja}
                            >
                                <Printer size={15} />
                                <span>Imprimir Cierre (80mm)</span>
                            </button>
                        </div>
                    </div>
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
