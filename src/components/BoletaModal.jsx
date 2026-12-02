import React, { useCallback, useEffect, useRef, useState } from "react";
import { Printer, ReceiptText, X } from "lucide-react";
import QRCode from "qrcode";

const EMPRESA = {
    nombreComercial: "EL SAZÓN",
    razonSocial: "EL SAZÓN GOURMET S.A.C.",
    ruc: "20608472915",
    direccion: "Av. La Cultura 1420 - Cusco, Perú",
    telefono: "(084) 432-890",
    web: "el-sazon-gamma.vercel.app",
};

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

function formatearFechaIsoCorta(fechaIso) {
    const fecha = fechaIso ? new Date(fechaIso) : new Date();
    if (Number.isNaN(fecha.getTime())) return "";
    const y = fecha.getFullYear();
    const m = String(fecha.getMonth() + 1).padStart(2, "0");
    const d = String(fecha.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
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
    if (!documento) return "00000000";
    if (documento.length === 8) return `DNI ${documento}`;
    if (documento.length === 11) return `RUC ${documento}`;
    return documento;
}

function generarCodigoCupon(pedidoId) {
    const sufijo = String(Number(pedidoId) || 1).padStart(4, "0");
    return `SAZON10-${sufijo}`;
}

function generarHashComprobante(pedidoId, total) {
    const semilla = `${EMPRESA.ruc}-${pedidoId}-${Number(total || 0).toFixed(2)}`;
    let h = 2166136261;
    for (let i = 0; i < semilla.length; i += 1) {
        h ^= semilla.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    const hex = (h >>> 0).toString(16).toUpperCase().padStart(8, "0");
    return `SZ${String(pedidoId).padStart(4, "0")}-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

function numeroEnteroALetras(n) {
    const num = Math.floor(Math.max(0, Number(n) || 0));
    if (num === 0) return "CERO";
    const unidades = [
        "", "UNO", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE",
        "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISEIS", "DIECISIETE",
        "DIECIOCHO", "DIECINUEVE", "VEINTE",
    ];
    const decenas = [
        "", "", "VEINTI", "TREINTA", "CUARENTA", "CINCUENTA",
        "SESENTA", "SETENTA", "OCHENTA", "NOVENTA",
    ];
    const centenas = [
        "", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS",
        "QUINIENTOS", "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS",
    ];

    const menorDeMil = (x) => {
        if (x === 0) return "";
        if (x === 100) return "CIEN";
        const c = Math.floor(x / 100);
        const r = x % 100;
        let out = c > 0 ? `${centenas[c]} ` : "";
        if (r <= 20) {
            out += unidades[r];
        } else if (r < 30) {
            out += `VEINTI${unidades[r - 20]}`;
        } else {
            const d = Math.floor(r / 10);
            const u = r % 10;
            out += u > 0 ? `${decenas[d]} Y ${unidades[u]}` : decenas[d];
        }
        return out.trim();
    };

    if (num < 1000) return menorDeMil(num);
    const miles = Math.floor(num / 1000);
    const resto = num % 1000;
    const prefijoMiles = miles === 1 ? "MIL" : `${menorDeMil(miles)} MIL`;
    return resto > 0 ? `${prefijoMiles} ${menorDeMil(resto)}` : prefijoMiles;
}

function montoEnLetrasSoles(total) {
    const valor = Math.max(0, Number(total) || 0);
    const entero = Math.floor(valor);
    const centavos = Math.round((valor - entero) * 100);
    const centavosStr = String(centavos).padStart(2, "0");
    return `SON: ${numeroEnteroALetras(entero)} CON ${centavosStr}/100 SOLES`;
}

export default function BoletaModal({
    pedido,
    mapaPlatos,
    numeroMesaFallback,
    autoPrint = false,
    permitirImprimir = true,
    onCerrar,
}) {
    const [anchoPapel, setAnchoPapel] = useState("80mm");
    const [qrDataUrl, setQrDataUrl] = useState("");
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

    // Generar QR estilo SUNAT (RUC|TIPO_DOC|SERIE|CORRELATIVO|IGV|TOTAL|FECHA|TIPO_DOC_CLI|NUM_DOC_CLI|)
    useEffect(() => {
        if (!pedido) {
            setQrDataUrl("");
            return undefined;
        }
        let activo = true;
        const correlativo = String(pedido.id).padStart(6, "0");
        const total = Number(pedido.total) || 0;
        const opGravada = Math.round((total / 1.18) * 100) / 100;
        const igv = Math.round((total - opGravada) * 100) / 100;
        const fechaCorta = formatearFechaIsoCorta(pedido.creado_en);
        const docSolo = String(pedido.cliente_dni ?? "").replace(/\D/g, "") || "00000000";
        const cadenaQr = `${EMPRESA.ruc}|03|B001|${correlativo}|${igv.toFixed(2)}|${total.toFixed(2)}|${fechaCorta}|1|${docSolo}|`;

        QRCode.toDataURL(cadenaQr, {
            width: 150,
            margin: 1,
            color: { dark: "#000000", light: "#ffffff" },
        })
            .then((url) => {
                if (activo) setQrDataUrl(url);
            })
            .catch(() => {
                if (activo) setQrDataUrl("");
            });

        return () => {
            activo = false;
        };
    }, [pedido]);

    const imprimirEnTicketTermico = useCallback(
        (ancho = anchoPapel, qrImgOverride = qrDataUrl) => {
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
            const letrasSoles = montoEnLetrasSoles(total);
            const codigoCupon = generarCodigoCupon(pedido.id);
            const hashResumen = generarHashComprobante(pedido.id, total);
            const logoUrl = `${window.location.origin}/logo-el-sazon.jpg`;
            const es58 = ancho === "58mm";
            const anchoContenido = es58 ? "50mm" : "72mm";
            const fontSizeBase = es58 ? "9.5px" : "11px";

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

            const notaCuponHtml =
                typeof pedido.notas === "string" && /cup[oó]n/i.test(pedido.notas)
                    ? `<div class="promo-applied">${escaparHtml(pedido.notas)}</div>`
                    : "";

            const pagoEf = pedido._pagoEfectivo;
            const pagoEfectivoHtml =
                pagoEf && typeof pagoEf.recibido === "number"
                    ? `
                        <div class="tot-row"><span>RECIBIDO:</span><span>S/ ${Number(pagoEf.recibido).toFixed(2)}</span></div>
                        <div class="tot-row"><span>VUELTO:</span><span>S/ ${Number(pagoEf.vuelto || 0).toFixed(2)}</span></div>
                    `
                    : "";

            const qrHtml = qrImgOverride
                ? `<img src="${qrImgOverride}" alt="QR Boleta" class="qr-img" />`
                : "";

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
    line-height: 1.28;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .ticket {
    width: ${anchoContenido};
    margin: 0 auto;
    padding: 3.5mm 0 6mm;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .center {
    text-align: center;
  }
  .logo {
    width: ${es58 ? "24mm" : "30mm"};
    height: auto;
    display: block;
    margin: 0 auto 1.5mm;
    filter: grayscale(100%) contrast(135%);
  }
  .brand-title {
    font-size: ${es58 ? "13.5px" : "15.5px"};
    font-weight: 700;
    letter-spacing: 0.4px;
  }
  .biz-line {
    font-size: ${es58 ? "8.5px" : "9.5px"};
    margin-top: 0.4mm;
  }
  .ruc-line {
    font-size: ${es58 ? "10px" : "11px"};
    font-weight: 700;
    margin-top: 1mm;
  }
  .doc-box {
    border-top: 1px solid #000;
    border-bottom: 1px solid #000;
    padding: 1.4mm 0;
    margin: 2mm 0;
  }
  .doc-type {
    font-size: ${es58 ? "9.5px" : "10.5px"};
    font-weight: 700;
  }
  .doc-num {
    font-size: ${es58 ? "11.5px" : "13px"};
    font-weight: 700;
    margin-top: 0.5mm;
  }
  .sep {
    border: none;
    border-top: 1px dashed #000;
    margin: 2.2mm 0;
  }
  .meta-row {
    display: flex;
    justify-content: space-between;
    gap: 2mm;
    margin: 0.55mm 0;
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
    font-size: ${es58 ? "9px" : "10px"};
    font-weight: 700;
    text-align: left;
    padding-bottom: 1.2mm;
    border-bottom: 1px dashed #000;
  }
  th.col-imp, td.col-imp {
    text-align: right;
    white-space: nowrap;
  }
  td {
    padding: 1.3mm 0;
    vertical-align: top;
  }
  .col-cant {
    width: 6.5mm;
    font-weight: 700;
  }
  .col-desc {
    padding-right: 1.5mm;
  }
  .item-name {
    font-weight: 700;
  }
  .item-pu, .obs {
    font-size: ${es58 ? "8.2px" : "9px"};
  }
  .tot-row {
    display: flex;
    justify-content: space-between;
    margin: 0.65mm 0;
  }
  .grand {
    font-size: ${es58 ? "12.5px" : "14px"};
    font-weight: 700;
    margin-top: 1.3mm;
    padding-top: 1.3mm;
    border-top: 1px solid #000;
  }
  .son-line {
    font-size: ${es58 ? "8px" : "8.8px"};
    font-weight: 700;
    margin-top: 1.5mm;
    text-align: left;
  }
  .promo-applied {
    font-size: ${es58 ? "8px" : "8.8px"};
    margin-top: 1.2mm;
    padding: 1mm;
    border: 1px dashed #000;
    text-align: center;
  }
  .qr-img {
    width: ${es58 ? "24mm" : "28mm"};
    height: ${es58 ? "24mm" : "28mm"};
    display: block;
    margin: 2mm auto 1mm;
  }
  .hash-line {
    font-size: ${es58 ? "7.8px" : "8.4px"};
    margin-top: 0.5mm;
  }
  .coupon-box {
    border: 1.5px dashed #000;
    padding: 2mm 1.5mm;
    margin-top: 2.5mm;
    text-align: center;
  }
  .coupon-title {
    font-size: ${es58 ? "9px" : "10px"};
    font-weight: 700;
    letter-spacing: 0.3px;
  }
  .coupon-desc {
    font-size: ${es58 ? "8px" : "8.8px"};
    margin-top: 0.8mm;
  }
  .coupon-code {
    display: inline-block;
    border: 1px solid #000;
    padding: 1mm 2.5mm;
    margin: 1.5mm 0 1mm;
    font-size: ${es58 ? "11.5px" : "13px"};
    font-weight: 700;
    letter-spacing: 1px;
  }
  .coupon-foot {
    font-size: ${es58 ? "7.5px" : "8.2px"};
  }
  .footer-msg {
    text-align: center;
    margin-top: 2.2mm;
    font-size: ${es58 ? "9px" : "10px"};
    font-weight: 700;
  }
  .footer-sub {
    text-align: center;
    margin-top: 0.8mm;
    font-size: ${es58 ? "7.6px" : "8.4px"};
  }
</style>
</head>
<body>
  <div class="ticket">
    <div class="center">
      <img src="${logoUrl}" alt="${EMPRESA.nombreComercial}" class="logo" />
      <div class="brand-title">${EMPRESA.razonSocial}</div>
      <div class="ruc-line">R.U.C. ${EMPRESA.ruc}</div>
      <div class="biz-line">${EMPRESA.direccion}</div>
      <div class="biz-line">Tel: ${EMPRESA.telefono}</div>
      <div class="doc-box">
        <div class="doc-type">BOLETA DE VENTA ELECTRÓNICA</div>
        <div class="doc-num">${serieNumero}</div>
      </div>
    </div>

    <div class="meta-row"><span class="meta-k">FECHA:</span><span class="meta-v">${escaparHtml(fechaEmision)}</span></div>
    <div class="meta-row"><span class="meta-k">PEDIDO:</span><span class="meta-v">#${pedido.id} · ${escaparHtml(mesaLabel)}</span></div>
    <div class="meta-row"><span class="meta-k">CLIENTE:</span><span class="meta-v">${escaparHtml(nombreCliente)}</span></div>
    <div class="meta-row"><span class="meta-k">DOC.:</span><span class="meta-v">${escaparHtml(dniCliente)}</span></div>
    <div class="meta-row"><span class="meta-k">MONEDA:</span><span class="meta-v">SOLES (PEN)</span></div>
    <div class="meta-row"><span class="meta-k">PAGO:</span><span class="meta-v">${escaparHtml(metodoLabel)}</span></div>
    <div class="meta-row"><span class="meta-k">CAJA:</span><span class="meta-v">Caja Principal · 1er Piso</span></div>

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
    <div class="tot-row"><span>I.G.V. (18%):</span><span>S/ ${igv.toFixed(2)}</span></div>
    <div class="tot-row"><span>MÉTODO PAGO:</span><span>${escaparHtml(metodoLabel)}</span></div>
    <div class="tot-row grand"><span>IMPORTE TOTAL:</span><span>S/ ${total.toFixed(2)}</span></div>
    ${pagoEfectivoHtml}
    <div class="son-line">${escaparHtml(letrasSoles)}</div>
    ${notaCuponHtml}

    <hr class="sep" />

    <div class="center">
      ${qrHtml}
      <div class="hash-line">Resumen: ${hashResumen}</div>
      <div class="footer-sub">Representación impresa de la Boleta de Venta Electrónica</div>
      <div class="footer-sub">Consulte en: ${EMPRESA.web}</div>
    </div>

    <div class="coupon-box">
      <div class="coupon-title">*** CUPÓN CLIENTE FRECUENTE ***</div>
      <div class="coupon-desc">¡Vuelve pronto! Ingresa este código en tu próximo pedido y obtén 10% DE DESCUENTO:</div>
      <div class="coupon-code">${codigoCupon}</div>
      <div class="coupon-foot">Válido por 15 días en ${EMPRESA.nombreComercial} · Canjeable en el carrito</div>
    </div>

    <div class="footer-msg">¡Gracias por su preferencia!</div>
  </div>
</body>
</html>`;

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

            const imgs = Array.from(doc.querySelectorAll("img"));
            const pendientes = imgs.filter((img) => !img.complete);
            if (pendientes.length > 0) {
                let restantes = pendientes.length;
                const onDone = () => {
                    restantes -= 1;
                    if (restantes <= 0) window.setTimeout(lanzarImpresion, 80);
                };
                pendientes.forEach((img) => {
                    img.onload = onDone;
                    img.onerror = onDone;
                });
            } else {
                window.setTimeout(lanzarImpresion, 120);
            }
        },
        [pedido, anchoPapel, qrDataUrl, numeroMesaFallback, resolverNombrePlato]
    );

    useEffect(() => {
        if (!pedido || !autoPrint || !permitirImprimir || !qrDataUrl) return;
        if (yaImprimioRef.current === pedido.id) return;
        yaImprimioRef.current = pedido.id;

        const timer = window.setTimeout(() => {
            imprimirEnTicketTermico(anchoPapel, qrDataUrl);
        }, 250);
        return () => window.clearTimeout(timer);
    }, [pedido, autoPrint, permitirImprimir, anchoPapel, qrDataUrl, imprimirEnTicketTermico]);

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
    const letrasSoles = montoEnLetrasSoles(total);
    const codigoCupon = generarCodigoCupon(pedido.id);
    const hashResumen = generarHashComprobante(pedido.id, total);
    const tieneNotaCupon =
        typeof pedido.notas === "string" && /cup[oó]n/i.test(pedido.notas);

    return (
        <div className="welcome-backdrop" onClick={onCerrar}>
            <div
                className="boleta-modal"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label={`Boleta de venta electrónica ${serieNumero}`}
            >
                <div className="boleta-header">
                    <div className="boleta-header-left">
                        <div className="boleta-icon">
                            <ReceiptText size={20} />
                        </div>
                        <div>
                            <h3 className="ia-title">Boleta de Venta Electrónica</h3>
                            <p className="ia-subtitle">{serieNumero} · RUC {EMPRESA.ruc}</p>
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

                {/* Selector rápido de rollo térmico 80mm / 58mm (solo en Caja) */}
                {permitirImprimir && (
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
                )}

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
                            <strong>{EMPRESA.razonSocial}</strong>
                            <span className="boleta-ruc">R.U.C. {EMPRESA.ruc}</span>
                            <span>{EMPRESA.direccion}</span>
                            <span>Tel: {EMPRESA.telefono}</span>
                            <div className="boleta-doc-box">
                                <span className="boleta-doc-label">
                                    BOLETA DE VENTA ELECTRÓNICA
                                </span>
                                <span className="boleta-serie">{serieNumero}</span>
                            </div>
                        </div>

                        <div className="boleta-meta-rows">
                            <div className="boleta-kv">
                                <span>FECHA:</span>
                                <strong>{fechaEmision}</strong>
                            </div>
                            <div className="boleta-kv">
                                <span>PEDIDO:</span>
                                <strong>#{pedido.id} · {mesaLabel}</strong>
                            </div>
                            <div className="boleta-kv">
                                <span>CLIENTE:</span>
                                <strong>{nombreCliente}</strong>
                            </div>
                            <div className="boleta-kv">
                                <span>DOC.:</span>
                                <strong>{dniCliente}</strong>
                            </div>
                            <div className="boleta-kv">
                                <span>MONEDA:</span>
                                <strong>SOLES (PEN)</strong>
                            </div>
                            <div className="boleta-kv">
                                <span>PAGO:</span>
                                <strong>{metodoLabel}</strong>
                            </div>
                            <div className="boleta-kv">
                                <span>CAJA:</span>
                                <strong>Caja Principal · 1er Piso</strong>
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
                                <span>I.G.V. (18%):</span>
                                <span>{formatearPrecio(igv)}</span>
                            </div>
                            <div className="boleta-total-line">
                                <span>MÉTODO PAGO:</span>
                                <strong>{metodoLabel}</strong>
                            </div>
                            <div className="boleta-total-line boleta-grand-total">
                                <span>IMPORTE TOTAL:</span>
                                <span>{formatearPrecio(total)}</span>
                            </div>
                            {pedido._pagoEfectivo &&
                                typeof pedido._pagoEfectivo.recibido === "number" && (
                                    <>
                                        <div className="boleta-total-line">
                                            <span>RECIBIDO:</span>
                                            <span>
                                                {formatearPrecio(pedido._pagoEfectivo.recibido)}
                                            </span>
                                        </div>
                                        <div className="boleta-total-line">
                                            <span>VUELTO:</span>
                                            <strong>
                                                {formatearPrecio(pedido._pagoEfectivo.vuelto || 0)}
                                            </strong>
                                        </div>
                                    </>
                                )}
                            <div className="boleta-son-line">{letrasSoles}</div>
                            {tieneNotaCupon && (
                                <div className="boleta-promo-applied">{pedido.notas}</div>
                            )}
                        </div>

                        {/* QR de verificación estilo comprobante electrónico */}
                        <div className="boleta-sunat-block">
                            {qrDataUrl && (
                                <img
                                    src={qrDataUrl}
                                    alt="QR Boleta Electrónica"
                                    className="boleta-qr-img"
                                />
                            )}
                            <span className="boleta-hash">Resumen: {hashResumen}</span>
                            <span className="boleta-legal">
                                Representación impresa de la Boleta de Venta Electrónica
                            </span>
                            <span className="boleta-legal">
                                Consulte en: {EMPRESA.web}
                            </span>
                        </div>

                        {/* Cupón de 10% de descuento para próxima visita */}
                        <div className="boleta-coupon-box">
                            <div className="boleta-coupon-title">
                                *** CUPÓN CLIENTE FRECUENTE ***
                            </div>
                            <p className="boleta-coupon-desc">
                                ¡Vuelve pronto! Ingresa este código en tu próximo pedido y lleva{" "}
                                <strong>10% DE DESCUENTO</strong>:
                            </p>
                            <div className="boleta-coupon-code">{codigoCupon}</div>
                            <span className="boleta-coupon-foot">
                                Válido por 15 días en {EMPRESA.nombreComercial} · Canjeable en el carrito
                            </span>
                        </div>

                        <div className="boleta-thanks">
                            ¡Gracias por su preferencia!
                        </div>
                    </div>
                </div>

                <div className="boleta-footer">
                    {permitirImprimir ? (
                        <button
                            type="button"
                            className="btn btn-dark btn-full"
                            onClick={() => imprimirEnTicketTermico(anchoPapel)}
                        >
                            <Printer size={16} />
                            <span>Imprimir Ticket ({anchoPapel})</span>
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="btn btn-secondary btn-full"
                            onClick={onCerrar}
                        >
                            <span>Cerrar boleta digital</span>
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
