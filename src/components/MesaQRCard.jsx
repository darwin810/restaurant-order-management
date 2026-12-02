import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, ExternalLink, Printer } from "lucide-react";

export default function MesaQRCard({ mesa, baseUrl, onAbrirMesa }) {
    const [qrDataUrl, setQrDataUrl] = useState("");

    const limpiaBase = (baseUrl || window.location.origin).replace(/\/+$/, "");
    const urlDestino = `${limpiaBase}/?vista=cliente&qr=${encodeURIComponent(
        mesa.codigo_qr
    )}`;

    useEffect(() => {
        let activo = true;
        QRCode.toDataURL(urlDestino, {
            width: 240,
            margin: 2,
            color: {
                dark: "#0f172a",
                light: "#ffffff",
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

    const descargarPng = () => {
        if (!qrDataUrl) return;
        const a = document.createElement("a");
        a.href = qrDataUrl;
        a.download = `QR-${mesa.codigo_qr}.png`;
        a.click();
    };

    const imprimirQr = () => {
        if (!qrDataUrl) return;
        const w = window.open("", "_blank", "width=420,height=560");
        if (!w) return;
        w.document.write(`
            <!doctype html>
            <html lang="es">
            <head>
                <meta charset="utf-8" />
                <title>QR ${mesa.numero_mesa}</title>
                <style>
                    body { font-family: Arial, sans-serif; text-align: center; padding: 32px; color: #0f172a; }
                    .card { border: 2px solid #0f172a; border-radius: 20px; padding: 28px; display: inline-block; }
                    h1 { margin: 0 0 6px; font-size: 28px; }
                    p { margin: 4px 0 16px; color: #475569; font-size: 14px; }
                    img { width: 240px; height: 240px; }
                    .code { margin-top: 12px; font-weight: bold; font-size: 14px; }
                </style>
            </head>
            <body>
                <div class="card">
                    <img src="${window.location.origin}/logo-el-sazon.jpg" alt="El Sazón" style="width:130px;height:auto;margin-bottom:10px;" />
                    <h1>${mesa.numero_mesa}</h1>
                    <p>Escanea el QR de <strong>El Sazón</strong> para ver la carta y pedir</p>
                    <img src="${qrDataUrl}" alt="QR ${mesa.numero_mesa}" />
                    <div class="code">${mesa.codigo_qr}</div>
                </div>
                <script>window.onload = function() { window.print(); };</script>
            </body>
            </html>
        `);
        w.document.close();
    };

    return (
        <article className="qr-mesa-card">
            <div className="order-head">
                <div>
                    <div className="order-id">{mesa.numero_mesa}</div>
                    <div className="order-meta">
                        {mesa.codigo_qr} · {mesa.capacidad} personas
                    </div>
                </div>
                <span className={`badge badge-${mesa.estado}`}>{mesa.estado}</span>
            </div>

            <div className="qr-preview-box">
                {qrDataUrl ? (
                    <img
                        src={qrDataUrl}
                        alt={`Código QR para ${mesa.numero_mesa}`}
                        className="qr-preview-img"
                    />
                ) : (
                    <div className="mesa-meta">Generando QR...</div>
                )}
            </div>

            <div className="qr-url-text" title={urlDestino}>
                {urlDestino}
            </div>

            <div className="qr-card-actions">
                <button
                    type="button"
                    className="btn btn-dark btn-sm"
                    disabled={!qrDataUrl}
                    onClick={descargarPng}
                >
                    <Download size={15} />
                    <span>Descargar PNG</span>
                </button>
                <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={!qrDataUrl}
                    onClick={imprimirQr}
                >
                    <Printer size={15} />
                    <span>Imprimir</span>
                </button>
            </div>

            {onAbrirMesa && (
                <button
                    type="button"
                    className="btn btn-secondary btn-sm btn-full"
                    onClick={() => onAbrirMesa(mesa.codigo_qr)}
                >
                    <ExternalLink size={15} />
                    <span>Abrir vista de esta mesa</span>
                </button>
            )}
        </article>
    );
}
