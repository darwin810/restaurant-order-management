import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, ExternalLink, Printer, Smartphone, Users } from "lucide-react";

function cargarImagen(src) {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

function dibujarRectRedondeado(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
}

export default function MesaQRCard({ mesa, baseUrl, onAbrirMesa }) {
    const [qrDataUrl, setQrDataUrl] = useState("");
    const [descargando, setDescargando] = useState(false);

    const limpiaBase = (baseUrl || window.location.origin).replace(/\/+$/, "");
    const urlDestino = `${limpiaBase}/?vista=cliente&qr=${encodeURIComponent(
        mesa.codigo_qr
    )}`;

    useEffect(() => {
        let activo = true;
        QRCode.toDataURL(urlDestino, {
            width: 420,
            margin: 1,
            errorCorrectionLevel: "H",
            color: {
                dark: "#1C1917",
                light: "#FFFFFF",
            },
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
    }, [urlDestino]);

    const descargarTarjetaPng = async () => {
        if (!qrDataUrl || descargando) return;
        setDescargando(true);
        try {
            const W = 720;
            const H = 980;
            const canvas = document.createElement("canvas");
            canvas.width = W;
            canvas.height = H;
            const ctx = canvas.getContext("2d");
            if (!ctx) return;

            // Fondo crema hueso + marco exterior fino
            ctx.fillStyle = "#FAF8F5";
            ctx.fillRect(0, 0, W, H);

            // Tarjeta interior blanca
            ctx.fillStyle = "#FFFFFF";
            dibujarRectRedondeado(ctx, 32, 32, W - 64, H - 64, 24);
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = "#E6E1D8";
            ctx.stroke();

            // Cabecera carbón (#1C1917)
            ctx.save();
            dibujarRectRedondeado(ctx, 32, 32, W - 64, 186, 24);
            ctx.clip();
            ctx.fillStyle = "#1C1917";
            ctx.fillRect(32, 32, W - 64, 186);
            ctx.restore();

            // Rectángulo inferior de la cabecera para borde recto
            ctx.fillStyle = "#1C1917";
            ctx.fillRect(32, 180, W - 64, 38);

            // Logo de El Sazón en la cabecera
            const logoImg = await cargarImagen(`${window.location.origin}/logo-el-sazon.jpg`);
            if (logoImg) {
                ctx.save();
                dibujarRectRedondeado(ctx, W / 2 - 44, 52, 88, 66, 12);
                ctx.fillStyle = "#FFFFFF";
                ctx.fill();
                ctx.clip();
                ctx.drawImage(logoImg, W / 2 - 40, 56, 80, 58);
                ctx.restore();
            }

            ctx.fillStyle = "#FFFFFF";
            ctx.font = "bold 36px Georgia, serif";
            ctx.textAlign = "center";
            ctx.fillText("El Sazón", W / 2, 160);

            ctx.fillStyle = "#D6D3D1";
            ctx.font = "600 15px Arial, sans-serif";
            ctx.fillText("CARTA DIGITAL · PEDIDOS EN MESA", W / 2, 192);

            // Banda Terracota con número de mesa
            ctx.fillStyle = "#9A3412";
            ctx.fillRect(32, 218, W - 64, 64);

            ctx.fillStyle = "#FFFFFF";
            ctx.font = "bold 28px Arial, sans-serif";
            ctx.fillText(String(mesa.numero_mesa || "").toUpperCase(), W / 2, 259);

            // Marco con esquinas visor para el QR
            const qrSize = 400;
            const qrX = (W - qrSize) / 2;
            const qrY = 330;

            ctx.fillStyle = "#FFFFFF";
            dibujarRectRedondeado(ctx, qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 18);
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = "#E6E1D8";
            ctx.stroke();

            // 4 esquinas visor terracota
            const b = 34;
            const pad = 24;
            ctx.strokeStyle = "#9A3412";
            ctx.lineWidth = 6;
            ctx.lineCap = "round";
            const corners = [
                [qrX - pad, qrY - pad + b, qrX - pad, qrY - pad, qrX - pad + b, qrY - pad],
                [qrX + qrSize + pad - b, qrY - pad, qrX + qrSize + pad, qrY - pad, qrX + qrSize + pad, qrY - pad + b],
                [qrX - pad, qrY + qrSize + pad - b, qrX - pad, qrY + qrSize + pad, qrX - pad + b, qrY + qrSize + pad],
                [qrX + qrSize + pad - b, qrY + qrSize + pad, qrX + qrSize + pad, qrY + qrSize + pad, qrX + qrSize + pad, qrY + qrSize + pad - b],
            ];
            for (const [x1, y1, x2, y2, x3, y3] of corners) {
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.lineTo(x3, y3);
                ctx.stroke();
            }

            // Imagen del QR
            const qrImg = await cargarImagen(qrDataUrl);
            if (qrImg) {
                ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
            }

            // Insignia central con logo El Sazón sobre el QR (H-level = 100% escaneable)
            if (logoImg) {
                const badgeW = 78;
                const badgeH = 60;
                const bx = W / 2 - badgeW / 2;
                const by = qrY + qrSize / 2 - badgeH / 2;
                ctx.save();
                dibujarRectRedondeado(ctx, bx, by, badgeW, badgeH, 12);
                ctx.fillStyle = "#FFFFFF";
                ctx.fill();
                ctx.lineWidth = 3;
                ctx.strokeStyle = "#1C1917";
                ctx.stroke();
                ctx.clip();
                ctx.drawImage(logoImg, bx + 5, by + 5, badgeW - 10, badgeH - 10);
                ctx.restore();
            }

            // Instrucciones inferiores
            ctx.fillStyle = "#1C1917";
            ctx.font = "bold 22px Arial, sans-serif";
            ctx.fillText("ESCANEA CON TU CÁMARA", W / 2, 815);

            ctx.fillStyle = "#57534E";
            ctx.font = "500 17px Arial, sans-serif";
            ctx.fillText("Explora la carta, pide a Cocina y paga con Yape o Efectivo", W / 2, 848);

            // Línea separadora + pie de código
            ctx.strokeStyle = "#E6E1D8";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(90, 878);
            ctx.lineTo(W - 90, 878);
            ctx.stroke();

            ctx.fillStyle = "#9A3412";
            ctx.font = "bold 18px Courier New, monospace";
            ctx.fillText(`${mesa.codigo_qr}  ·  ${mesa.capacidad} PERSONAS`, W / 2, 914);

            const pngUrl = canvas.toDataURL("image/png");
            const a = document.createElement("a");
            a.href = pngUrl;
            a.download = `QR-ElSazon-${mesa.codigo_qr}.png`;
            a.click();
        } finally {
            setDescargando(false);
        }
    };

    const imprimirQr = () => {
        if (!qrDataUrl) return;
        const logoUrl = `${window.location.origin}/logo-el-sazon.jpg`;
        const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>QR ${mesa.numero_mesa} · El Sazón</title>
<style>
  @page { margin: 12mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: "Segoe UI", Arial, sans-serif;
    background: #FFFFFF;
    color: #1C1917;
    display: flex;
    justify-content: center;
    padding: 16px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .stand {
    width: 340px;
    border: 2px solid #1C1917;
    border-radius: 14px;
    overflow: hidden;
    text-align: center;
    background: #FFFFFF;
  }
  .head {
    background: #1C1917;
    color: #FFFFFF;
    padding: 18px 16px 14px;
  }
  .logo {
    width: 72px;
    height: auto;
    background: #FFFFFF;
    padding: 4px;
    border-radius: 8px;
    margin-bottom: 8px;
  }
  .brand {
    font-family: Georgia, serif;
    font-size: 24px;
    font-weight: 700;
  }
  .sub {
    font-size: 10px;
    letter-spacing: 1.4px;
    color: #D6D3D1;
    margin-top: 3px;
  }
  .band {
    background: #9A3412;
    color: #FFFFFF;
    padding: 9px 14px;
    font-size: 18px;
    font-weight: 800;
    letter-spacing: 0.6px;
    text-transform: uppercase;
  }
  .body {
    padding: 22px 20px 18px;
  }
  .qr-box {
    position: relative;
    display: inline-block;
    padding: 12px;
    border: 1.5px solid #E6E1D8;
    border-radius: 10px;
    background: #FFFFFF;
  }
  .qr-img {
    width: 210px;
    height: 210px;
    display: block;
  }
  .qr-center-badge {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 44px;
    height: 34px;
    background: #FFFFFF;
    border: 2px solid #1C1917;
    border-radius: 6px;
    padding: 2px;
    object-fit: contain;
  }
  .cta {
    margin-top: 14px;
    font-size: 14px;
    font-weight: 800;
    letter-spacing: 0.5px;
  }
  .hint {
    margin-top: 4px;
    font-size: 11px;
    color: #57534E;
  }
  .foot {
    margin-top: 14px;
    padding-top: 10px;
    border-top: 1px dashed #D6CFC3;
    font-family: "Courier New", monospace;
    font-size: 12px;
    font-weight: 700;
    color: #9A3412;
  }
</style>
</head>
<body>
  <div class="stand">
    <div class="head">
      <img src="${logoUrl}" alt="El Sazón" class="logo" />
      <div class="brand">El Sazón</div>
      <div class="sub">CARTA DIGITAL · PEDIDOS EN MESA</div>
    </div>
    <div class="band">${mesa.numero_mesa}</div>
    <div class="body">
      <div class="qr-box">
        <img src="${qrDataUrl}" alt="QR ${mesa.numero_mesa}" class="qr-img" />
        <img src="${logoUrl}" alt="El Sazón" class="qr-center-badge" />
      </div>
      <div class="cta">ESCANEA CON TU CÁMARA</div>
      <div class="hint">Mira la carta, haz tu pedido y paga con Yape o Efectivo</div>
      <div class="foot">${mesa.codigo_qr} · ${mesa.capacidad} personas</div>
    </div>
  </div>
</body>
</html>`;

        const prev = document.getElementById("qr-stand-print-frame");
        if (prev) prev.remove();

        const iframe = document.createElement("iframe");
        iframe.id = "qr-stand-print-frame";
        iframe.style.position = "fixed";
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

        const lanzar = () => {
            if (!iframe.contentWindow) return;
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
            window.setTimeout(() => iframe.remove(), 1500);
        };

        const imgs = Array.from(doc.querySelectorAll("img"));
        const pendientes = imgs.filter((img) => !img.complete);
        if (pendientes.length > 0) {
            let left = pendientes.length;
            const done = () => {
                left -= 1;
                if (left <= 0) window.setTimeout(lanzar, 80);
            };
            pendientes.forEach((img) => {
                img.onload = done;
                img.onerror = done;
            });
        } else {
            window.setTimeout(lanzar, 120);
        }
    };

    return (
        <article className="qr-mesa-card qr-mesa-card-v2">
            {/* Tarjeta visual tipo parante acrílico de mesa para El Sazón */}
            <div className="qr-tent-frame">
                <div className="qr-tent-header">
                    <div className="qr-tent-brand-row">
                        <img
                            src="/logo-el-sazon.jpg"
                            alt="El Sazón"
                            className="qr-tent-logo"
                        />
                        <div className="qr-tent-brand-text">
                            <strong>El Sazón</strong>
                            <span>CARTA DIGITAL</span>
                        </div>
                    </div>
                    <span className={`badge badge-${mesa.estado}`}>{mesa.estado}</span>
                </div>

                <div className="qr-tent-mesa-band">
                    <span className="qr-tent-mesa-title">{mesa.numero_mesa}</span>
                    <span className="qr-tent-mesa-cap">
                        <Users size={12} />
                        <span>{mesa.capacidad} pers.</span>
                    </span>
                </div>

                <div className="qr-tent-stage">
                    <div className="qr-viewfinder">
                        <span className="vf-corner vf-tl" aria-hidden="true" />
                        <span className="vf-corner vf-tr" aria-hidden="true" />
                        <span className="vf-corner vf-bl" aria-hidden="true" />
                        <span className="vf-corner vf-br" aria-hidden="true" />

                        {qrDataUrl ? (
                            <div className="qr-code-wrap">
                                <img
                                    src={qrDataUrl}
                                    alt={`Código QR para ${mesa.numero_mesa}`}
                                    className="qr-tent-img"
                                />
                                <img
                                    src="/logo-el-sazon.jpg"
                                    alt=""
                                    aria-hidden="true"
                                    className="qr-center-logo"
                                />
                            </div>
                        ) : (
                            <div className="mesa-meta">Generando QR...</div>
                        )}
                    </div>

                    <div className="qr-tent-cta">
                        <Smartphone size={13} />
                        <span>Escanea para ver la carta y pedir</span>
                    </div>
                    <div className="qr-tent-code">{mesa.codigo_qr}</div>
                </div>
            </div>

            {/* Acciones operativas de administración */}
            <div className="qr-card-actions">
                <button
                    type="button"
                    className="btn btn-dark btn-sm"
                    disabled={!qrDataUrl || descargando}
                    onClick={descargarTarjetaPng}
                >
                    <Download size={14} />
                    <span>{descargando ? "Generando..." : "Descargar PNG"}</span>
                </button>
                <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={!qrDataUrl}
                    onClick={imprimirQr}
                >
                    <Printer size={14} />
                    <span>Imprimir</span>
                </button>
            </div>

            {onAbrirMesa && (
                <button
                    type="button"
                    className="btn btn-secondary btn-sm btn-full"
                    onClick={() => onAbrirMesa(mesa.codigo_qr)}
                >
                    <ExternalLink size={14} />
                    <span>Abrir vista de esta mesa</span>
                </button>
            )}
        </article>
    );
}
