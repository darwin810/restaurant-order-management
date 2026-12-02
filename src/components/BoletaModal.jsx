import React from "react";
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

export default function BoletaModal({ pedido, mapaPlatos, numeroMesaFallback, onCerrar }) {
    if (!pedido) return null;

    const serieNumero = `B001-${String(pedido.id).padStart(6, "0")}`;
    const total = Number(pedido.total) || 0;
    const opGravada = Math.round((total / 1.18) * 100) / 100;
    const igv = Math.round((total - opGravada) * 100) / 100;
    const mesaLabel = pedido.numero_mesa || numeroMesaFallback || `Mesa #${pedido.mesa_id}`;
    const nombreCliente = pedido.cliente_nombre || "Clientes Varios";
    const dniCliente = pedido.cliente_dni || "Sin documento";
    const fechaEmision = formatearFechaHora(pedido.creado_en);

    const resolverNombrePlato = (platoId) => {
        if (mapaPlatos && typeof mapaPlatos.get === "function") {
            return mapaPlatos.get(Number(platoId)) || `Plato #${platoId}`;
        }
        return `Plato #${platoId}`;
    };

    const imprimirBoleta = () => {
        const w = window.open("", "_blank", "width=380,height=640");
        if (!w) return;

        const filasHtml = (pedido.items || [])
            .map((item) => {
                const nombre = resolverNombrePlato(item.plato_id);
                return `
                    <tr>
                        <td>${item.cantidad}</td>
                        <td>${nombre}</td>
                        <td style="text-align:right">${Number(item.precio_unitario).toFixed(2)}</td>
                        <td style="text-align:right">${Number(item.subtotal).toFixed(2)}</td>
                    </tr>
                `;
            })
            .join("");

        w.document.write(`
            <!doctype html>
            <html lang="es">
            <head>
                <meta charset="utf-8" />
                <title>Boleta ${serieNumero}</title>
                <style>
                    body { font-family: "Courier New", monospace; width: 300px; margin: 0 auto; padding: 16px; color: #111; font-size: 12px; }
                    .center { text-align: center; }
                    h1 { margin: 0; font-size: 16px; }
                    .line { border-top: 1px dashed #333; margin: 10px 0; }
                    .meta p { margin: 3px 0; }
                    table { width: 100%; border-collapse: collapse; margin: 8px 0; }
                    th, td { padding: 3px 2px; font-size: 11px; vertical-align: top; }
                    th { border-bottom: 1px dashed #333; text-align: left; }
                    .totals p { display: flex; justify-content: space-between; margin: 4px 0; }
                    .grand { font-size: 14px; font-weight: bold; }
                </style>
            </head>
            <body>
                <div class="center">
                    <img src="${window.location.origin}/logo-el-sazon.jpg" alt="El Sazón" style="width:110px;height:auto;margin-bottom:6px;" />
                    <h1>EL SAZÓN</h1>
                    <div>BOLETA DE VENTA ELECTRÓNICA</div>
                    <div><strong>${serieNumero}</strong></div>
                </div>
                <div class="line"></div>
                <div class="meta">
                    <p><strong>Fecha:</strong> ${fechaEmision}</p>
                    <p><strong>Mesa:</strong> ${mesaLabel}</p>
                    <p><strong>Cliente:</strong> ${nombreCliente}</p>
                    <p><strong>DNI/RUC:</strong> ${dniCliente}</p>
                </div>
                <div class="line"></div>
                <table>
                    <thead>
                        <tr>
                            <th>Cant</th>
                            <th>Descripción</th>
                            <th style="text-align:right">P.U.</th>
                            <th style="text-align:right">Imp.</th>
                        </tr>
                    </thead>
                    <tbody>${filasHtml}</tbody>
                </table>
                <div class="line"></div>
                <div class="totals">
                    <p><span>OP. GRAVADA:</span><span>S/ ${opGravada.toFixed(2)}</span></p>
                    <p><span>IGV (18%):</span><span>S/ ${igv.toFixed(2)}</span></p>
                    <p class="grand"><span>TOTAL:</span><span>S/ ${total.toFixed(2)}</span></p>
                </div>
                <div class="line"></div>
                <div class="center">¡Gracias por su preferencia!</div>
                <script>window.onload = function() { window.print(); };</script>
            </body>
            </html>
        `);
        w.document.close();
    };

    return (
        <div className="welcome-backdrop" onClick={onCerrar}>
            <div
                className="boleta-modal"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label={`Boleta de venta ${serieNumero}`}
            >
                <div className="boleta-header">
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
                        <span>Comprobante Electrónico · {serieNumero}</span>
                    </div>

                    <div className="boleta-meta-grid">
                        <div>
                            <span className="boleta-meta-label">Cliente</span>
                            <strong>{nombreCliente}</strong>
                        </div>
                        <div>
                            <span className="boleta-meta-label">DNI / Doc.</span>
                            <strong>{dniCliente}</strong>
                        </div>
                        <div>
                            <span className="boleta-meta-label">Mesa</span>
                            <strong>{mesaLabel}</strong>
                        </div>
                        <div>
                            <span className="boleta-meta-label">Emisión</span>
                            <strong>{fechaEmision}</strong>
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
                        <div className="boleta-total-line boleta-grand-total">
                            <span>Total a pagar</span>
                            <span>{formatearPrecio(total)}</span>
                        </div>
                    </div>
                </div>

                <div className="boleta-footer">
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
