import React, { useEffect, useState } from "react";
import {
    CheckCircle2,
    Loader2,
    QrCode,
    ReceiptText,
    Smartphone,
    X,
} from "lucide-react";
import { obtenerPedidosPorMesa } from "../services/api";

const ESTADOS_PAGADOS = new Set(["pagado", "en_preparacion", "listo", "entregado"]);

function formatearPrecio(valor) {
    return `S/ ${(Number(valor) || 0).toFixed(2)}`;
}

export default function YapePagoModal({
    pedido,
    mesaId,
    sesionId,
    numeroMesa,
    onCerrar,
    onPagoConfirmado,
    onVerBoleta,
}) {
    const [pedidoActual, setPedidoActual] = useState(pedido);
    const [qrError, setQrError] = useState(false);

    useEffect(() => {
        setPedidoActual(pedido);
        setQrError(false);
    }, [pedido]);

    const pagado = Boolean(
        pedidoActual &&
            (Boolean(pedidoActual.pagado) || ESTADOS_PAGADOS.has(pedidoActual.estado))
    );

    useEffect(() => {
        if (!pedido || !mesaId || pagado) return undefined;

        let cancelado = false;

        const verificarEstado = async () => {
            try {
                const lista = await obtenerPedidosPorMesa(mesaId, sesionId);
                if (cancelado || !Array.isArray(lista)) return;
                const encontrado = lista.find(
                    (p) => Number(p.id) === Number(pedido.id)
                );
                if (encontrado) {
                    setPedidoActual(encontrado);
                    if (ESTADOS_PAGADOS.has(encontrado.estado)) {
                        onPagoConfirmado?.(encontrado);
                    }
                }
            } catch {
                // reintentar silenciosamente en el siguiente ciclo de 3s
            }
        };

        const intervalId = window.setInterval(verificarEstado, 3000);
        return () => {
            cancelado = true;
            window.clearInterval(intervalId);
        };
    }, [pedido, mesaId, sesionId, pagado, onPagoConfirmado]);

    if (!pedidoActual) return null;

    return (
        <div className="welcome-backdrop" onClick={onCerrar}>
            <div
                className="yape-modal"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Pago con Yape"
            >
                <div className={`yape-header ${pagado ? "yape-header-paid" : ""}`}>
                    <div className="yape-header-left">
                        <div className="yape-icon-badge">
                            {pagado ? <CheckCircle2 size={22} /> : <Smartphone size={20} />}
                        </div>
                        <div>
                            <h3 className="yape-title">
                                {pagado ? "Pago confirmado" : "Paga con Yape"}
                            </h3>
                            <p className="yape-subtitle">
                                Pedido #{pedidoActual.id}
                                {numeroMesa ? ` · ${numeroMesa}` : ""}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="yape-close-btn"
                        onClick={onCerrar}
                        aria-label="Cerrar ventana de pago"
                    >
                        <X size={18} />
                    </button>
                </div>

                {pagado ? (
                    <div className="yape-verified-body">
                        <div className="yape-verified-icon">
                            <CheckCircle2 size={44} strokeWidth={2.2} />
                        </div>
                        <h4 className="yape-verified-title">
                            ¡Pago verificado! Tu pedido pasó a Cocina
                        </h4>
                        <p className="yape-verified-sub">
                            Confirmamos tu pago de{" "}
                            <strong>{formatearPrecio(pedidoActual.total)}</strong>. Nuestro equipo de cocina ya recibió tu comanda.
                        </p>

                        <div className="yape-verified-actions">
                            {onVerBoleta && (
                                <button
                                    type="button"
                                    className="btn btn-dark btn-full"
                                    onClick={() => {
                                        onVerBoleta(pedidoActual);
                                        onCerrar();
                                    }}
                                >
                                    <ReceiptText size={16} />
                                    <span>Ver mi Boleta</span>
                                </button>
                            )}
                            <button
                                type="button"
                                className="btn btn-secondary btn-full"
                                onClick={onCerrar}
                            >
                                Volver a la carta
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="yape-body">
                        <div className="yape-amount-box">
                            <span className="yape-amount-label">Monto exacto a yapear</span>
                            <strong className="yape-amount-value">
                                {formatearPrecio(pedidoActual.total)}
                            </strong>
                            <span className="yape-amount-hint">
                                Ingresa el monto exacto para la verificación automática
                            </span>
                        </div>

                        <div className="yape-qr-frame">
                            {!qrError ? (
                                <img
                                    src="/qr-yape.jpg"
                                    alt="QR de Yape — Yerson Darwin Mamani Mendoza"
                                    className="yape-qr-img"
                                    onError={() => setQrError(true)}
                                />
                            ) : (
                                <div className="yape-qr-placeholder">
                                    <QrCode size={42} strokeWidth={1.6} />
                                    <strong>QR de Yape pendiente</strong>
                                    <span>
                                        Coloca tu imagen en <code>public/qr-yape.jpg</code>
                                    </span>
                                </div>
                            )}
                        </div>

                        <div className="yape-polling-bar">
                            <Loader2 size={16} className="spin-icon" />
                            <span>Verificando pago automáticamente cada 3 segundos...</span>
                        </div>

                        <button
                            type="button"
                            className="btn btn-secondary btn-sm btn-full"
                            onClick={onCerrar}
                        >
                            Pagar en caja o cerrar
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
