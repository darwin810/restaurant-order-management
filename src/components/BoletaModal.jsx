import React, { useEffect, useRef } from "react";
import { Printer, ReceiptText, X } from "lucide-react";

function formatearPrecio(valor) {
    return `S/ ${(Number(valor) || 0).toFixed(2)}`;
}

function formatearFechaHora(fechaIso) {
    const fecha = fechaIso ? new Date(fechaIso) : new Date();
    if (Number.isNaN(fecha.getTime())) return "";
    return fecha.toLocaleString("es-PE", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function labelMetodoPago(metodo) {
    if (metodo === "efectivo") return "Efectivo";
    if (metodo === "yape") return "Yape";
    return "Efectivo";
}

export default function BoletaModal({
    pedido,
    mapaPlatos,
    numeroMesaFallback,
    autoPrint = false,
    onCerrar,
}) {
    const yaImprimioRef = useRef(null);

    useEffect(() => {
        if (!pedido || !autoPrint) return;
        if (yaImprimioRef.current === pedido.id) return;
        yaImprimioRef.current = pedido.id;

        const timer = window.setTimeout(() => {
            window.print();
        }, 300);
        return () => window.clearTimeout(timer);
    }, [pedido, autoPrint]);

    if (!pedido) return null;

    const serieNumero = `B001-${String(pedido.id).padStart(6, "0")}`;
    const total = Number(pedido.total) || 0;
    const opGravada = Math.round((total / 1.18) * 100) / 100;
    const igv = Math.round((total - opGravada) * 100) / 100;
    const mesaLabel = pedido.numero_mesa || numeroMesaFallback || `Mesa #${pedido.mesa_id}`;
    const nombreCliente = pedido.cliente_nombre || "Clientes Varios";
    const dniCliente = pedido.cliente_dni || "Sin documento";
    const metodoLabel = labelMetodoPago(pedido.metodo_pago);
    const fechaEmision = formatearFechaHora(pedido.creado_en);

    const resolverNombrePlato = (platoId) => {
        if (mapaPlatos && typeof mapaPlatos.get === "function") {
            return mapaPlatos.get(Number(platoId)) || `Plato #${platoId}`;
        }
        return `Plato #${platoId}`;
    };

    const imprimirBoleta = () => {
        window.print();
    };

    return (
        <div className="welcome-backdrop boleta-print-backdrop" onClick={onCerrar}>
            <div
                className="boleta-modal boleta-print-root"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label={`Boleta de venta ${serieNumero}`}
            >
                <div className="boleta-header no-print">
                    <div className="boleta-header-left">
                        <div className="boleta-icon">
                            <ReceiptText size={20} />
                        </div>
                        <div>
                            <h3 className="ia-title">Boleta de Venta</h3>
                            <p className="ia-subtitle">{serieNumero}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={onCerrar}
                    >
                        <X size={15} />
                        <span>Cerrar</span>
                    </button>
                </div>

                <div className="boleta-body">
                    <div className="boleta-brand">
                        <img
                            src="/logo-el-sazon.jpg"
                            alt="Logo El Sazón"
                            className="boleta-logo-img"
                        />
                        <strong>EL SAZÓN</strong>
                        <span>BOLETA DE VENTA ELECTRÓNICA · {serieNumero}</span>
                    </div>

                    <div className="boleta-meta-grid">
                        <div>
                            <span className="boleta-meta-label">Pedido</span>
                            <strong>#{pedido.id}</strong>
                        </div>
                        <div>
                            <span className="boleta-meta-label">Mesa</span>
                            <strong>{mesaLabel}</strong>
                        </div>
                        <div>
                            <span className="boleta-meta-label">Cliente</span>
                            <strong>{nombreCliente}</strong>
                        </div>
                        <div>
                            <span className="boleta-meta-label">DNI / Doc.</span>
                            <strong>{dniCliente}</strong>
                        </div>
                        <div>
                            <span className="boleta-meta-label">Fecha y hora</span>
                            <strong>{fechaEmision}</strong>
                        </div>
                        <div>
                            <span className="boleta-meta-label">Método de pago</span>
                            <strong>{metodoLabel}</strong>
                        </div>
                    </div>

                    <div className="boleta-items">
                        <div className="boleta-items-head">
                            <span>Cant.</span>
                            <span>Descripción</span>
                            <span style={{ textAlign: "right" }}>Importe</span>
                        </div>
                        {(pedido.items || []).map((item) => (
                            <div key={item.id} className="boleta-items-row">
                                <span>{item.cantidad}x</span>
                                <span>
                                    {resolverNombrePlato(item.plato_id)}
                                    <small className="boleta-unit-price">
                                        {formatearPrecio(item.precio_unitario)} c/u
                                    </small>
                                </span>
                                <span style={{ textAlign: "right", fontWeight: 700 }}>
                                    {formatearPrecio(item.subtotal)}
                                </span>
                            </div>
                        ))}
                    </div>

                    <div className="boleta-totals">
                        <div className="boleta-total-line">
                            <span>Op. Gravada</span>
                            <span>{formatearPrecio(opGravada)}</span>
                        </div>
                        <div className="boleta-total-line">
                            <span>IGV (18%)</span>
                            <span>{formatearPrecio(igv)}</span>
                        </div>
                        <div className="boleta-total-line">
                            <span>Método de pago</span>
                            <strong>{metodoLabel}</strong>
                        </div>
                        <div className="boleta-total-line boleta-grand-total">
                            <span>TOTAL A PAGAR</span>
                            <span>{formatearPrecio(total)}</span>
                        </div>
                    </div>

                    <div className="boleta-thanks">
                        ¡Gracias por su preferencia en El Sazón!
                    </div>
                </div>

                <div className="boleta-footer no-print">
                    <button
                        type="button"
                        className="btn btn-dark btn-full"
                        onClick={imprimirBoleta}
                    >
                        <Printer size={16} />
                        <span>Imprimir / Guardar Boleta PDF</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
