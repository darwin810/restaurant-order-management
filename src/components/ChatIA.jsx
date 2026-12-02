import React, { useEffect, useRef, useState } from "react";
import {
    AlertTriangle,
    Banknote,
    Bot,
    Check,
    CheckCircle2,
    Plus,
    Send,
    ShoppingBag,
    Smartphone,
    X,
} from "lucide-react";
import { enviarMensajeIA } from "../services/api";
import CategoryIcon from "./CategoryIcon";

const SUGERENCIAS_RAPIDAS = [
    "Soy alérgico a la leche, ¿qué puedo comer?",
    "¿Qué platos tienen hoy?",
    "Ponme 1 Lomo Saltado para la orden",
];

const STOPWORDS = new Set([
    "de", "la", "el", "los", "las", "con", "sin", "del", "al", "un", "una",
    "para", "por", "en", "y", "o",
]);

function normalizar(texto) {
    return (texto || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9/\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function formatearPrecio(valor) {
    return `S/ ${(Number(valor) || 0).toFixed(2)}`;
}

function seleccionarPlatosParaRespuesta(
    preguntaUsuario,
    respuestaIa,
    menu,
    platosDescartados = []
) {
    if (!Array.isArray(menu) || menu.length === 0) return [];

    const idsDescartados = new Set(
        (Array.isArray(platosDescartados) ? platosDescartados : []).map((d) =>
            Number(d?.id ?? d)
        )
    );
    const menuSeguro = menu.filter((p) => !idsDescartados.has(Number(p.id)));
    if (menuSeguro.length === 0) return [];

    const respNorm = normalizar(respuestaIa);
    const pregNorm = normalizar(preguntaUsuario);

    const mencionados = menuSeguro.filter((plato) => {
        const nombreNorm = normalizar(plato.nombre);
        if (!nombreNorm) return false;
        if (respNorm.includes(nombreNorm)) return true;

        const tokens = nombreNorm
            .split(" ")
            .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
        if (tokens.length === 0) return false;

        const coincidencias = tokens.filter((t) => respNorm.includes(t)).length;
        const minimo = tokens.length <= 2 ? tokens.length : Math.ceil(tokens.length * 0.5);
        return coincidencias >= minimo;
    });

    if (mencionados.length > 0) {
        return mencionados.slice(0, 4);
    }

    const pideMenu =
        /\b(menu|carta|plato|platos|tienen|ofrecen|recomiend|comer|pedir|hoy|precio|disponible|ver|foto|imagen|bebida|inca|kola|gaseosa|alergic|alergia|intoleran|puedo)\b/.test(
            pregNorm
        );

    if (pideMenu) {
        const matchPresupuesto = pregNorm.match(
            /(?:s\/?\s*|soles?\s*|tengo\s*)(\d+(?:\.\d+)?)/
        );
        if (matchPresupuesto) {
            const limite = Number(matchPresupuesto[1]);
            const dentroPresupuesto = menuSeguro.filter((p) => Number(p.precio) <= limite);
            if (dentroPresupuesto.length > 0) {
                return dentroPresupuesto.slice(0, 4);
            }
        }
        return menuSeguro.slice(0, 4);
    }

    return [];
}

function MiniDishCard({ plato, onAgregar }) {
    const [imgError, setImgError] = useState(false);
    const [agregado, setAgregado] = useState(false);

    const handleAgregar = () => {
        if (!onAgregar) return;
        onAgregar(plato, 1, "");
        setAgregado(true);
        window.setTimeout(() => setAgregado(false), 1200);
    };

    return (
        <div className="ia-dish-card">
            <div className="ia-dish-thumb-wrap">
                {plato.imagen_url && !imgError ? (
                    <img
                        className="ia-dish-thumb"
                        src={plato.imagen_url}
                        alt={plato.nombre}
                        loading="lazy"
                        onError={() => setImgError(true)}
                    />
                ) : (
                    <div className="ia-dish-thumb-fallback">
                        <CategoryIcon categoria={plato.categoria} size={20} />
                    </div>
                )}
            </div>

            <div className="ia-dish-info">
                <div className="ia-dish-name">{plato.nombre}</div>
                <div className="ia-dish-bottom">
                    <span className="ia-dish-price">{formatearPrecio(plato.precio)}</span>
                    {onAgregar && (
                        <button
                            type="button"
                            className={`ia-dish-add-btn ${agregado ? "added" : ""}`}
                            onClick={handleAgregar}
                        >
                            {agregado ? <Check size={13} /> : <Plus size={13} />}
                            <span>{agregado ? "Agregado" : "Agregar"}</span>
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function ChatIA({
    abierto,
    onCerrar,
    mesaNombre,
    clienteNombre,
    menu = [],
    carrito = [],
    totalCarrito = 0,
    enviandoPago = false,
    onAgregarPlato,
    onQuitarPlato,
    onPagarDesdeIA,
}) {
    const saludo = clienteNombre
        ? `¡Hola ${clienteNombre}${mesaNombre ? `, bienvenido a El Sazón (${mesaNombre})` : ", bienvenido a El Sazón"}!`
        : `¡Hola${mesaNombre ? `, bienvenido a El Sazón (${mesaNombre})` : ", bienvenido a El Sazón"}!`;

    const [mensajes, setMensajes] = useState([
        {
            role: "assistant",
            content: `${saludo} Pregúntame por nuestra carta o dime qué deseas pedir (ej. "ponlo para la orden") y yo gestiono todo tu pedido hasta el pago.`,
            platos: [],
            resumenAccion: "",
        },
    ]);

    useEffect(() => {
        setMensajes((prev) => {
            if (prev.length === 1 && prev[0].role === "assistant") {
                return [
                    {
                        role: "assistant",
                        content: `${saludo} Pregúntame por nuestra carta o dime qué deseas pedir (ej. "ponlo para la orden") y yo gestiono todo tu pedido hasta el pago.`,
                        platos: [],
                        resumenAccion: "",
                    },
                ];
            }
            return prev;
        });
    }, [saludo]);

    const [historialBackend, setHistorialBackend] = useState([]);
    const [texto, setTexto] = useState("");
    const [enviando, setEnviando] = useState(false);
    const [error, setError] = useState("");
    const finChatRef = useRef(null);

    useEffect(() => {
        if (abierto) {
            finChatRef.current?.scrollIntoView({ behavior: "smooth" });
        }
    }, [mensajes, enviando, abierto, carrito.length]);

    if (!abierto) return null;

    const totalItems = carrito.reduce((acc, item) => acc + item.cantidad, 0);

    const enviar = async (contenido) => {
        const limpio = contenido.trim();
        if (!limpio || enviando) return;

        setError("");
        setTexto("");
        setMensajes((prev) => [
            ...prev,
            { role: "user", content: limpio, platos: [], resumenAccion: "" },
        ]);
        setEnviando(true);

        try {
            const carritoResumen = carrito.map((c) => ({
                plato_id: c.plato_id,
                nombre: c.nombre,
                cantidad: c.cantidad,
                precio_unitario: c.precio_unitario,
            }));
            const data = await enviarMensajeIA(limpio, historialBackend, carritoResumen);

            const acciones = data?.acciones || { agregar: [], quitar: [], mostrar_pago: false };
            const agregadosTexto = [];

            if (Array.isArray(acciones.agregar) && onAgregarPlato) {
                for (const itemAccion of acciones.agregar) {
                    const platoReal = menu.find(
                        (p) => Number(p.id) === Number(itemAccion.plato_id)
                    );
                    if (platoReal) {
                        const cant = Math.max(1, Number(itemAccion.cantidad) || 1);
                        onAgregarPlato(platoReal, cant, itemAccion.observaciones || "");
                        agregadosTexto.push(`${cant}x ${platoReal.nombre}`);
                    }
                }
            }

            if (Array.isArray(acciones.quitar) && onQuitarPlato) {
                for (const pid of acciones.quitar) {
                    onQuitarPlato(Number(pid));
                }
            }

            const descartados = Array.isArray(data?.platos_descartados)
                ? data.platos_descartados
                : [];

            const platosSugeridos = seleccionarPlatosParaRespuesta(
                limpio,
                data.respuesta,
                menu,
                descartados
            );

            setMensajes((prev) => [
                ...prev,
                {
                    role: "assistant",
                    content: data.respuesta,
                    platos: platosSugeridos,
                    descartados,
                    resumenAccion:
                        agregadosTexto.length > 0
                            ? `Agregado a tu orden: ${agregadosTexto.join(", ")}`
                            : "",
                },
            ]);
            if (Array.isArray(data.historial)) {
                setHistorialBackend(data.historial);
            }
        } catch (err) {
            setError(err.message);
        } finally {
            setEnviando(false);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        enviar(texto);
    };

    return (
        <div className="ia-backdrop" onClick={onCerrar}>
            <div
                className="ia-modal"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Ayuda IA de El Sazón"
            >
                <div className="ia-header">
                    <div className="ia-header-left">
                        <div className="ia-avatar" aria-hidden="true">
                            <Bot size={20} strokeWidth={2} />
                        </div>
                        <div>
                            <h3 className="ia-title">Ayuda IA · El Sazón</h3>
                            <p className="ia-subtitle">
                                Consulta platos, arma tu pedido y paga aquí mismo
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={onCerrar}
                        aria-label="Cerrar chat"
                    >
                        <X size={16} />
                        <span>Cerrar</span>
                    </button>
                </div>

                <div className="ia-messages">
                    {mensajes.map((m, idx) => (
                        <div
                            key={idx}
                            className={`ia-msg-group ${
                                m.role === "user" ? "ia-msg-user" : "ia-msg-bot"
                            }`}
                        >
                            <div
                                className={`ia-bubble ${
                                    m.role === "user" ? "ia-bubble-user" : "ia-bubble-bot"
                                }`}
                            >
                                {m.content}
                            </div>

                            {m.resumenAccion && (
                                <div className="ia-action-pill">
                                    <CheckCircle2 size={14} />
                                    <span>{m.resumenAccion}</span>
                                </div>
                            )}

                            {Array.isArray(m.descartados) && m.descartados.length > 0 && (
                                <div className="ia-allergy-pill">
                                    <AlertTriangle size={14} />
                                    <span>
                                        Descartado por alergia:{" "}
                                        {m.descartados
                                            .map((d) =>
                                                d.ingredientesConflicto?.length
                                                    ? `${d.nombre} (${d.ingredientesConflicto.join(", ")})`
                                                    : d.nombre
                                            )
                                            .join(" · ")}
                                    </span>
                                </div>
                            )}

                            {m.role === "assistant" &&
                                Array.isArray(m.platos) &&
                                m.platos.length > 0 && (
                                    <div className="ia-dishes-list">
                                        {m.platos.map((plato) => (
                                            <MiniDishCard
                                                key={plato.id}
                                                plato={plato}
                                                onAgregar={onAgregarPlato}
                                            />
                                        ))}
                                    </div>
                                )}
                        </div>
                    ))}

                    {enviando && (
                        <div className="ia-bubble ia-bubble-bot ia-typing">
                            Consultando el menú...
                        </div>
                    )}

                    {error && (
                        <div className="alert alert-error" style={{ marginBottom: 0 }}>
                            <span>{error}</span>
                        </div>
                    )}

                    <div ref={finChatRef} />
                </div>

                {/* Resumen de orden + botones directos de pago gestionados por la IA */}
                {totalItems > 0 && onPagarDesdeIA && (
                    <div className="ia-checkout-bar">
                        <div className="ia-checkout-summary">
                            <span className="ia-checkout-title">
                                <ShoppingBag size={14} />
                                <span>
                                    Tu orden ({totalItems}{" "}
                                    {totalItems === 1 ? "plato" : "platos"})
                                </span>
                            </span>
                            <strong className="ia-checkout-total">
                                {formatearPrecio(totalCarrito)}
                            </strong>
                        </div>
                        <div className="ia-checkout-actions">
                            <button
                                type="button"
                                className="btn btn-yape btn-sm"
                                disabled={enviandoPago}
                                onClick={() => onPagarDesdeIA("yape")}
                            >
                                <Smartphone size={14} />
                                <span>Pagar con Yape</span>
                            </button>
                            <button
                                type="button"
                                className="btn btn-amber btn-sm"
                                disabled={enviandoPago}
                                onClick={() => onPagarDesdeIA("efectivo")}
                            >
                                <Banknote size={14} />
                                <span>Efectivo en Caja</span>
                            </button>
                        </div>
                    </div>
                )}

                {mensajes.length <= 2 && (
                    <div className="ia-suggestions">
                        {SUGERENCIAS_RAPIDAS.map((sug) => (
                            <button
                                key={sug}
                                type="button"
                                className="ia-suggestion-chip"
                                disabled={enviando}
                                onClick={() => enviar(sug)}
                            >
                                {sug}
                            </button>
                        ))}
                    </div>
                )}

                <form className="ia-form" onSubmit={handleSubmit}>
                    <input
                        className="input ia-input"
                        type="text"
                        maxLength={1000}
                        placeholder='Ej. "¿Tienen Inca Kola?" o "Ponlo para la orden"'
                        value={texto}
                        disabled={enviando}
                        onChange={(e) => setTexto(e.target.value)}
                    />
                    <button
                        type="submit"
                        className="btn btn-dark btn-sm"
                        disabled={enviando || !texto.trim()}
                    >
                        <Send size={15} />
                        <span>Enviar</span>
                    </button>
                </form>
            </div>
        </div>
    );
}
