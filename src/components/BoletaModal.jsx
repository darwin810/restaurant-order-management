import React, { useCallback, useEffect, useRef, useState } from "react";
import { Printer, ReceiptText, X } from "lucide-react";

function formatearPrecio(valor) {
    return `S/ ${(Number(valor) || 0).toFixed(2)}`;
}

function formatearFechaHora(fechaIso) {
    const fecha = fechaIso ? new Date(fechaIso) : new Date();
    if (Number.isNaN(fecha.getTime())) return "";
    const d = String(fecha.getDate()).padStart(2, "0");
    const m = String(fecha.getMonth() + 1).padStart(2, "0");
    const y = fecha.getFullYear();
    const hh = String(fecha.getHours()).padStart(2, "0");
    const mm = String(fecha.getMinutes()).padStart(2, "0");
    return `${d}/${m}/${y} ${hh}:${mm}`;
}

function labelMetodoPago(metodo) {
    if (metodo === "efectivo") return "Efectivo";
    if (metodo === "yape") return "Yape";
    return "Efectivo";
}

function escaparHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function validarDocumentoCliente(valor) {
    const documento = String(valor ?? "").replace(/\D/g, "");
    if (!documento) return "Sin documento";
    if (documento.length === 8) return `DNI ${documento}`;
    if (documento.length === 11) return `RUC ${documento}`;
    return "Documento inválido";
}

export default function BoletaModal({
    pedido,
    mapaPlatos,
    numeroMesaFallback,
    autoPrint = false,
    onCerrar,
}) {
    const [anchoPapel, setAnchoPapel] = useState("80mm");
    const yaImprimioRef = useRef(null);

    const resolverNombrePlato = useCallback(
        (platoId) => {
            if (mapaPlatos && typeof mapaPlatos.get === "function") {
                return mapaPlatos.get(Number(platoId)) || `Plato #${platoId}`;
            }
            return `Plato #${platoId}`;
        },
        [mapaPlatos]
    );

    const imprimirEnTicketTermico = useCallback(
        (ancho = anchoPapel) => {
            if (!pedido) return;

            const serieNumero = `B001-${String(pedido.id).padStart(6, "0")}`;
            const total = Number(pedido.total) || 0;
            const opGravada = Math.round((total / 1.18) * 100) / 100;
            const igv = Math.round((total - opGravada) * 100) / 100;
            const mesaLabel =
                pedido.numero_mesa || numeroMesaFallback || `Mesa #${pedido.mesa_id}`;
            const nombreCliente = pedido.cliente_nombre || "Clientes Varios";
            const dniCliente = validarDocumentoCliente(pedido.cliente_dni);
            const metodoLabel = labelMetodoPago(pedido.metodo_pago);
            const fechaEmision = formatearFechaHora(pedido.creado_en);
            const logoUrl = `${window.location.origin}/logo-el-sazon.jpg`;
            const es58 = ancho === "58mm";
            const anchoContenido = es58 ? "50mm" : "72mm";
            const fontSizeBase = es58 ? "10px" : "11.5px";

            const filasHtml = (pedido.items || [])
                .map((item) => {
                    const nombre = escaparHtml(resolverNombrePlato(item.plato_id));
                    const pu = Number(item.precio_unitario).toFixed(2);
                    const sub = Number(item.subtotal).toFixed(2);
                    const obsHtml = item.observaciones
                        ? `<div class="obs">* ${escaparHtml(item.observaciones)}</div>`
                        : "";
                    return `
                        <tr>
                            <td class="col-cant">${item.cantidad}</td>
                            <td class="col-desc">
                                <div class="item-name">${nombre}</div>
                                <div class="item-pu">S/ ${pu} c/u</div>
                                ${obsHtml}
                            </td>
                            <td class="col-imp">S/ ${sub}</td>
                        </tr>
                    `;
                })
                .join("");

            const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Boleta ${serieNumero}</title>
<style>
  @page {
    size: ${ancho} auto;
    margin: 0;
  }
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  html, body {
    width: ${ancho};
    background: #ffffff;
    color: #000000;
    font-family: "Courier New", Courier, monospace;
    font-size: ${fontSizeBase};
    line-height: 1.3;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .ticket {
    width: ${anchoContenido};
    margin: 0 auto;
    padding: 4mm 0 6mm;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .center {
    text-align: center;
  }
  .logo {
    width: ${es58 ? "26mm" : "32mm"};
    height: auto;
    display: block;
    margin: 0 auto 2mm;
    filter: grayscale(100%) contrast(135%);
  }
  .brand-title {
    font-size: ${es58 ? "14px" : "16px"};
    font-weight: 700;
    letter-spacing: 0.5px;
  }
  .doc-type {
    font-size: ${es58 ? "9.5px" : "10.5px"};
    font-weight: 700;
    margin-top: 1mm;
  }
  .doc-num {
    font-size: ${es58 ? "11px" : "12.5px"};
    font-weight: 700;
    margin-top: 0.5mm;
  }
  .sep {
    border: none;
    border-top: 1px dashed #000;
    margin: 2.5mm 0;
  }
  .meta-row {
    display: flex;
    justify-content: space-between;
    gap: 2mm;
    margin: 0.7mm 0;
  }
  .meta-k {
    font-weight: 700;
  }
  .meta-v {
    text-align: right;
    word-break: break-word;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th {
    font-size: ${es58 ? "9.5px" : "10.5px"};
    font-weight: 700;
    text-align: left;
    padding-bottom: 1.5mm;
    border-bottom: 1px dashed #000;
  }
  th.col-imp, td.col-imp {
    text-align: right;
    white-space: nowrap;
  }
  td {
    padding: 1.4mm 0;
    vertical-align: top;
  }
  .col-cant {
    width: 7mm;
    font-weight: 700;
  }
  .col-desc {
    padding-right: 2mm;
  }
  .item-name {
    font-weight: 700;
  }
  .item-pu, .obs {
    font-size: ${es58 ? "8.5px" : "9.5px"};
  }
  .tot-row {
    display: flex;
    justify-content: space-between;
    margin: 0.8mm 0;
  }
  .grand {
    font-size: ${es58 ? "13px" : "14.5px"};
    font-weight: 700;
    margin-top: 1.5mm;
    padding-top: 1.5mm;
    border-top: 1px solid #000;
  }
  .footer-msg {
    text-align: center;
    margin-top: 2mm;
    font-size: ${es58 ? "9.5px" : "10.5px"};
    font-weight: 700;
  }
  .footer-sub {
    text-align: center;
    margin-top: 1mm;
    font-size: ${es58 ? "8.5px" : "9px"};
  }
</style>
</head>
<body>
  <div class="ticket">
    <div class="center">
      <img src="${logoUrl}" alt="El Sazón" class="logo" />
      <div class="brand-title">EL SAZÓN</div>
      <div class="doc-type">COMPROBANTE DE DEMOSTRACIÓN</div>
      <div>RUC: PENDIENTE DE CONFIGURAR</div>
      <div>NO VÁLIDO COMO COMPROBANTE TRIBUTARIO</div>
      <div class="doc-num">${serieNumero}</div>
    </div>

    <hr class="sep" />

    <div class="meta-row"><span class="meta-k">PEDIDO:</span><span class="meta-v">#${pedido.id}</span></div>
    <div class="meta-row"><span class="meta-k">MESA:</span><span class="meta-v">${escaparHtml(mesaLabel)}</span></div>
    <div class="meta-row"><span class="meta-k">FECHA:</span><span class="meta-v">${escaparHtml(fechaEmision)}</span></div>
    <div class="meta-row"><span class="meta-k">CLIENTE:</span><span class="meta-v">${escaparHtml(nombreCliente)}</span></div>
    <div class="meta-row"><span class="meta-k">DNI/DOC:</span><span class="meta-v">${escaparHtml(dniCliente)}</span></div>
    <div class="meta-row"><span class="meta-k">PAGO:</span><span class="meta-v">${escaparHtml(metodoLabel)}</span></div>

    <hr class="sep" />

    <table>
      <thead>
        <tr>
          <th class="col-cant">CT</th>
          <th class="col-desc">DESCRIPCIÓN</th>
          <th class="col-imp">IMPORTE</th>
        </tr>
      </thead>
      <tbody>
        ${filasHtml}
      </tbody>
    </table>

    <hr class="sep" />

    <div class="tot-row"><span>OP. GRAVADA:</span><span>S/ ${opGravada.toFixed(2)}</span></div>
    <div class="tot-row"><span>IGV (18%):</span><span>S/ ${igv.toFixed(2)}</span></div>
    <div class="tot-row"><span>MÉTODO PAGO:</span><span>${escaparHtml(metodoLabel)}</span></div>
    <div class="tot-row grand"><span>TOTAL:</span><span>S/ ${total.toFixed(2)}</span></div>

    <hr class="sep" />

    <div class="footer-msg">¡Gracias por su preferencia!</div>
    <div class="footer-sub">El Sazón · Comprobante de venta</div>
  </div>
</body>
</html>`;

            // Imprimir mediante iframe oculto aislado (0 saltos de página, 0 bloqueos de popup)
            const prevFrame = document.getElementById("boleta-thermal-print-frame");
            if (prevFrame) prevFrame.remove();

            const iframe = document.createElement("iframe");
            iframe.id = "boleta-thermal-print-frame";
            iframe.style.position = "fixed";
            iframe.style.right = "0";
            iframe.style.bottom = "0";
            iframe.style.width = "0";
            iframe.style.height = "0";
            iframe.style.border = "0";
            iframe.style.visibility = "hidden";
            document.body.appendChild(iframe);

            const doc = iframe.contentWindow?.document;
            if (!doc) {
                iframe.remove();
                return;
            }

            doc.open();
            doc.write(html);
            doc.close();

            const lanzarImpresion = () => {
                if (!iframe.contentWindow) return;
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
                window.setTimeout(() => {
                    iframe.remove();
                }, 1500);
            };

            const img = doc.querySelector("img");
            if (img && !img.complete) {
                img.onload = () => window.setTimeout(lanzarImpresion, 80);
                img.onerror = () => window.setTimeout(lanzarImpresion, 80);
            } else {
                window.setTimeout(lanzarImpresion, 120);
            }
        },
        [pedido, anchoPapel, numeroMesaFallback, resolverNombrePlato]
    );

    useEffect(() => {
        if (!pedido || !autoPrint) return;
        if (yaImprimioRef.current === pedido.id) return;
        yaImprimioRef.current = pedido.id;

        const timer = window.setTimeout(() => {
            imprimirEnTicketTermico(anchoPapel);
        }, 250);
        return () => window.clearTimeout(timer);
    }, [pedido, autoPrint, anchoPapel, imprimirEnTicketTermico]);

    if (!pedido) return null;

    const serieNumero = `B001-${String(pedido.id).padStart(6, "0")}`;
    const total = Number(pedido.total) || 0;
    const opGravada = Math.round((total / 1.18) * 100) / 100;
    const igv = Math.round((total - opGravada) * 100) / 100;
    const mesaLabel = pedido.numero_mesa || numeroMesaFallback || `Mesa #${pedido.mesa_id}`;
    const nombreCliente = pedido.cliente_nombre || "Clientes Varios";
    const dniCliente = validarDocumentoCliente(pedido.cliente_dni);
    const metodoLabel = labelMetodoPago(pedido.metodo_pago);
    const fechaEmision = formatearFechaHora(pedido.creado_en);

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
                            <h3 className="ia-title">Ticket Térmico · Boleta</h3>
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

                {/* Selector rápido de rollo térmico 80mm / 58mm */}
                <div className="boleta-paper-bar">
                    <span className="boleta-paper-label">Ancho de impresora térmica:</span>
                    <div className="boleta-paper-pills">
                        <button
                            type="button"
                            className={`pill ${anchoPapel === "80mm" ? "active" : ""}`}
                            onClick={() => setAnchoPapel("80mm")}
                        >
                            80 mm
                        </button>
                        <button
                            type="button"
                            className={`pill ${anchoPapel === "58mm" ? "active" : ""}`}
                            onClick={() => setAnchoPapel("58mm")}
                        >
                            58 mm
                        </button>
                    </div>
                </div>

                {/* Vista previa fiel al ticket térmico en 1 sola pieza continua */}
                <div className="boleta-body boleta-ticket-preview-wrap">
                    <div
                        className={`boleta-ticket-paper ${
                            anchoPapel === "58mm" ? "ticket-58" : "ticket-80"
                        }`}
                    >
                        <div className="boleta-brand">
                            <img
                                src="/logo-el-sazon.jpg"
                                alt="Logo El Sazón"
                                className="boleta-logo-img"
                            />
                            <strong>EL SAZÓN</strong>
                            <span>COMPROBANTE DE DEMOSTRACIÓN</span>
                            <span>RUC: PENDIENTE DE CONFIGURAR</span>
                            <span>NO VÁLIDO COMO COMPROBANTE TRIBUTARIO</span>
                            <span className="boleta-serie">{serieNumero}</span>
                        </div>

                        <div className="boleta-meta-rows">
                            <div className="boleta-kv">
                                <span>PEDIDO:</span>
                                <strong>#{pedido.id}</strong>
                            </div>
                            <div className="boleta-kv">
                                <span>MESA:</span>
                                <strong>{mesaLabel}</strong>
                            </div>
                            <div className="boleta-kv">
                                <span>FECHA:</span>
                                <strong>{fechaEmision}</strong>
                            </div>
                            <div className="boleta-kv">
                                <span>CLIENTE:</span>
                                <strong>{nombreCliente}</strong>
                            </div>
                            <div className="boleta-kv">
                                <span>DNI/DOC:</span>
                                <strong>{dniCliente}</strong>
                            </div>
                            <div className="boleta-kv">
                                <span>PAGO:</span>
                                <strong>{metodoLabel}</strong>
                            </div>
                        </div>

                        <div className="boleta-items">
                            <div className="boleta-items-head">
                                <span>CT</span>
                                <span>DESCRIPCIÓN</span>
                                <span style={{ textAlign: "right" }}>IMPORTE</span>
                            </div>
                            {(pedido.items || []).map((item) => (
                                <div key={item.id} className="boleta-items-row">
                                    <strong>{item.cantidad}</strong>
                                    <span>
                                        <strong>{resolverNombrePlato(item.plato_id)}</strong>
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
                                <span>OP. GRAVADA:</span>
                                <span>{formatearPrecio(opGravada)}</span>
                            </div>
                            <div className="boleta-total-line">
                                <span>IGV (18%):</span>
                                <span>{formatearPrecio(igv)}</span>
                            </div>
                            <div className="boleta-total-line">
                                <span>MÉTODO PAGO:</span>
                                <strong>{metodoLabel}</strong>
                            </div>
                            <div className="boleta-total-line boleta-grand-total">
                                <span>TOTAL:</span>
                                <span>{formatearPrecio(total)}</span>
                            </div>
                        </div>

                        <div className="boleta-thanks">
                            ¡Gracias por su preferencia!
                        </div>
                    </div>
                </div>

                <div className="boleta-footer">
                    <button
                        type="button"
                        className="btn btn-dark btn-full"
                        onClick={() => imprimirEnTicketTermico(anchoPapel)}
                    >
                        <Printer size={16} />
                        <span>Imprimir Ticket ({anchoPapel})</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
