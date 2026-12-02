import { Router, Request, Response } from "express";
import { obtenerMenuCompletoIA } from "../models/menumodel";

const router = Router();
const IA_SERVICE_URL = (process.env.IA_SERVICE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

const OPENROUTER_MODELS = [
    process.env.OPENROUTER_MODEL || "nvidia/nemotron-3-ultra-550b-a55b:free",
    process.env.OPENROUTER_FALLBACK_MODEL || "",
    "baidu/ernie-5.5-flash-preview:free",
    "google/gemma-4-26b-a4b-it:free",
    "nvidia/nemotron-3.5-lightning:free",
].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

interface MensajeHistorial {
    role: "user" | "assistant";
    content: string;
}

interface AccionAgregar {
    plato_id: number;
    cantidad: number;
    observaciones?: string;
}

interface AccionesIA {
    agregar: AccionAgregar[];
    quitar: number[];
    mostrar_pago: boolean;
}

const STOPWORDS = new Set([
    "de", "la", "el", "los", "las", "con", "sin", "del", "al", "un", "una",
    "uno", "unos", "unas", "para", "por", "en", "y", "o", "mi", "me", "te",
    "lo", "orden", "pedido", "plato", "platos", "quiero", "dame", "pon",
]);

function normalizar(texto: string): string {
    return (texto || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9/\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function encontrarPlatosEnTexto(texto: string, menuDatos: any[]): any[] {
    const norm = normalizar(texto);
    if (!norm) return [];

    const encontrados: any[] = [];
    for (const plato of menuDatos) {
        const nombreNorm = normalizar(plato.nombre || "");
        if (!nombreNorm) continue;

        if (norm.includes(nombreNorm)) {
            encontrados.push(plato);
            continue;
        }

        const tokens = nombreNorm
            .split(" ")
            .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
        if (tokens.length === 0) continue;

        const hits = tokens.filter((t) => norm.includes(t)).length;
        const minimo = tokens.length <= 2 ? tokens.length : Math.ceil(tokens.length * 0.5);
        if (hits >= minimo) {
            encontrados.push(plato);
        }
    }
    return encontrados;
}

function extraerCantidad(texto: string): number {
    const norm = normalizar(texto);
    const palabrasNumero: Record<string, number> = {
        un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6,
    };
    const matchDigito = norm.match(/\b(\d+)\s*(?:x\b|platos?|porcion|unidades?)?/);
    if (matchDigito) {
        const n = Number(matchDigito[1]);
        if (Number.isInteger(n) && n >= 1 && n <= 20) return n;
    }
    for (const [pal, num] of Object.entries(palabrasNumero)) {
        if (new RegExp(`\\b${pal}\\b`).test(norm)) return num;
    }
    return 1;
}

function extraerObservacion(texto: string): string {
    const match = texto.match(/\b(sin\s+[a-záéíóúñ\s]{2,35}|poco\s+[a-záéíóúñ\s]{2,25}|bien\s+[a-záéíóúñ\s]{2,25}|extra\s+[a-záéíóúñ\s]{2,25})/i);
    return match ? match[1].trim() : "";
}

function extraerAccionesDeEtiqueta(
    textoCrudo: string,
    menuIds: Set<number>
): { textoLimpio: string; acciones: AccionesIA } {
    const acciones: AccionesIA = { agregar: [], quitar: [], mostrar_pago: false };
    const regex = /\[\[ACCIONES:\s*(\{[\s\S]*?\})\s*\]\]/i;
    const match = textoCrudo.match(regex);

    if (!match) {
        return { textoLimpio: textoCrudo.trim(), acciones };
    }

    const textoLimpio = textoCrudo.replace(regex, "").trim();
    try {
        const parsed = JSON.parse(match[1]);
        if (Array.isArray(parsed?.agregar)) {
            for (const item of parsed.agregar) {
                const pid = Number(item?.plato_id);
                const cant = Math.max(1, Math.min(20, Math.round(Number(item?.cantidad) || 1)));
                if (menuIds.has(pid)) {
                    acciones.agregar.push({
                        plato_id: pid,
                        cantidad: cant,
                        observaciones:
                            typeof item?.observaciones === "string"
                                ? item.observaciones.trim().slice(0, 255)
                                : "",
                    });
                }
            }
        }
        if (Array.isArray(parsed?.quitar)) {
            for (const q of parsed.quitar) {
                const pid = Number(q);
                if (menuIds.has(pid)) acciones.quitar.push(pid);
            }
        }
        if (parsed?.mostrar_pago === true) {
            acciones.mostrar_pago = true;
        }
    } catch {
        // ignorar JSON malformado de la etiqueta
    }

    return { textoLimpio, acciones };
}

function inferirAccionesDesdeContexto(
    mensajeUsuario: string,
    historial: MensajeHistorial[],
    menuDatos: any[],
    accionesActuales: AccionesIA
): AccionesIA {
    const norm = normalizar(mensajeUsuario);
    const resultado: AccionesIA = {
        agregar: [...accionesActuales.agregar],
        quitar: [...accionesActuales.quitar],
        mostrar_pago: accionesActuales.mostrar_pago,
    };

    const quierePagar =
        /\b(pagar|pago|cuenta|boleta|yape|yapear|efectivo|caja|confirmar|listo|eso es todo|nada mas|ya esta|proceder)\b/.test(
            norm
        );
    if (quierePagar) {
        resultado.mostrar_pago = true;
    }

    const quiereQuitar = /\b(quita|quitalo|elimina|eliminalo|saca|sacalo|borra|borrar)\b/.test(
        norm
    );
    const quiereAgregar =
        /\b(ponlo|ponme|pon|poner|agregal[oa]s?|agrega|agregame|anade|anadelo|sumal[oa]|dame|quiero|pide|pideme|ordena|ordenar|para la orden|a la orden|al carrito|me llevo|si ese|si por favor|mandalo)\b/.test(
            norm
        );

    if (quiereQuitar && resultado.quitar.length === 0) {
        const platosDirectos = encontrarPlatosEnTexto(mensajeUsuario, menuDatos);
        for (const p of platosDirectos) {
            resultado.quitar.push(Number(p.id));
        }
    }

    if (quiereAgregar && !quiereQuitar && resultado.agregar.length === 0) {
        let platosObjetivo = encontrarPlatosEnTexto(mensajeUsuario, menuDatos);

        // Si el usuario dice "ponlo para la orden" / "agrégalo" sin repetir el nombre, buscar en los últimos mensajes
        if (platosObjetivo.length === 0) {
            for (let i = historial.length - 1; i >= Math.max(0, historial.length - 4); i--) {
                const encontrados = encontrarPlatosEnTexto(historial[i].content, menuDatos);
                if (encontrados.length > 0) {
                    platosObjetivo = [encontrados[0]];
                    break;
                }
            }
        }

        if (platosObjetivo.length > 0) {
            const cantidad = extraerCantidad(mensajeUsuario);
            const observaciones = extraerObservacion(mensajeUsuario);
            for (const p of platosObjetivo.slice(0, 3)) {
                resultado.agregar.push({
                    plato_id: Number(p.id),
                    cantidad,
                    observaciones,
                });
            }
            resultado.mostrar_pago = true;
        }
    }

    if (resultado.agregar.length > 0) {
        resultado.mostrar_pago = true;
    }

    return resultado;
}

function respuestaRespaldoMenu(
    mensaje: string,
    menuDatos: any[],
    acciones: AccionesIA
): string {
    if (acciones.agregar.length > 0) {
        const nombres = acciones.agregar
            .map((a) => {
                const p = menuDatos.find((m) => Number(m.id) === a.plato_id);
                return p
                    ? `${a.cantidad}x ${p.nombre} (S/ ${(Number(p.precio) * a.cantidad).toFixed(2)})`
                    : null;
            })
            .filter(Boolean)
            .join(", ");
        if (nombres) {
            return `¡Listo! Ya agregué ${nombres} a tu orden. Si deseas algo más dímelo, o puedes pagar ahora mismo con Yape o Efectivo en Caja aquí abajo.`;
        }
    }

    if (!menuDatos || menuDatos.length === 0) {
        return "Disculpa, en este momento no puedo consultar la carta. Puedes revisar los platos en pantalla o consultar con el personal de El Sazón.";
    }

    const matchPresupuesto = mensaje
        .toLowerCase()
        .match(/(?:s\/?\.?\s*|soles?\s*|tengo\s*)(\d+(?:\.\d+)?)/);
    let platos = menuDatos;
    if (matchPresupuesto) {
        const limite = Number(matchPresupuesto[1]);
        const filtrados = menuDatos.filter((p) => Number(p.precio) <= limite);
        if (filtrados.length > 0) platos = filtrados;
    }

    const resumen = platos
        .slice(0, 4)
        .map((p) => `${p.nombre} (S/ ${Number(p.precio).toFixed(2)})`)
        .join(", ");

    return `¡Hola! En El Sazón hoy tenemos disponibles: ${resumen}. Si te provoca alguno, dime "ponlo para la orden" y yo lo agrego a tu pedido.`;
}

async function responderDirectoOpenRouter(
    mensaje: string,
    historial: MensajeHistorial[],
    menuDatos: any[],
    carritoActual: any[]
): Promise<string> {
    const apiKey = (process.env.OPENROUTER_API_KEY || "").trim();
    if (!apiKey) {
        return "";
    }

    let instrucciones = [
        "Eres el mesero virtual inteligente de El Sazón (restaurante gourmet). Hablas de forma cálida, cercana, natural y directa (máximo 3 o 4 líneas).",
        "",
        "Reglas:",
        "- Responde en español, como un mesero amable atendiendo en mesa.",
        "- Usa SOLO los platos disponibles del menú JSON; nunca inventes platos, precios ni ingredientes. Si piden algo que no existe en el menú (ej. Inca Kola si no está en el JSON), dilo con amabilidad y sugiere lo que sí hay disponible.",
        "- Si preguntan por alérgenos: avisa qué ingrediente tiene es_alergeno: true, aclara si alguno es null y recuerda que no se puede garantizar ausencia total de trazas.",
        "- SÍ puedes gestionar la orden del cliente: cuando pida agregar un plato del menú (ej. 'ponlo para la orden', 'dame 2 lomo saltado'), confirma con alegría que lo agregaste y recuérdale que puede pagar abajo con Yape o Efectivo en Caja.",
        "- SIEMPRE que agregues, quites o el cliente quiera pagar, añade EXACTAMENTE al final de tu respuesta esta etiqueta JSON válida (sin markdown alrededor):",
        '  [[ACCIONES:{"agregar":[{"plato_id":ID,"cantidad":1,"observaciones":""}],"quitar":[],"mostrar_pago":true}]]',
        "- Solo usa plato_id reales que existan en el menú JSON. Si no hay acción sobre el carrito, no incluyas la etiqueta.",
    ].join("\n");

    if (menuDatos.length > 0) {
        instrucciones += `\n\nMenú disponible (JSON):\n${JSON.stringify(menuDatos)}`;
    } else {
        instrucciones += "\n\nEl menú no está disponible en este momento.";
    }

    if (carritoActual.length > 0) {
        instrucciones += `\n\nCarrito actual del cliente:\n${JSON.stringify(carritoActual)}`;
    }

    const mensajes = [
        { role: "system", content: instrucciones },
        ...historial.slice(-20),
        { role: "user", content: mensaje },
    ];

    for (const model of OPENROUTER_MODELS) {
        try {
            const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    model,
                    messages: mensajes,
                    max_tokens: 700,
                    temperature: 0.5,
                }),
                signal: AbortSignal.timeout(15000),
            });

            if (!resp.ok) continue;
            const json: any = await resp.json().catch(() => null);
            const contenido = json?.choices?.[0]?.message?.content;
            if (typeof contenido === "string" && contenido.trim()) {
                return contenido.trim();
            }
        } catch {
            continue;
        }
    }

    return "";
}

router.post("/chat", async (req: Request, res: Response) => {
    try {
        const mensaje = typeof req.body?.mensaje === "string" ? req.body.mensaje.trim() : "";
        const rawHistorial = Array.isArray(req.body?.historial) ? req.body.historial : [];
        const carritoActual = Array.isArray(req.body?.carrito) ? req.body.carrito : [];
        const historial: MensajeHistorial[] = rawHistorial
            .filter(
                (m: any) =>
                    m &&
                    (m.role === "user" || m.role === "assistant") &&
                    typeof m.content === "string" &&
                    m.content.trim()
            )
            .slice(-20);

        if (!mensaje) {
            return res.status(400).json({ error: "El mensaje no puede estar vacío" });
        }

        const menuDatos = await obtenerMenuCompletoIA().catch(() => []);
        const menuIds = new Set<number>(menuDatos.map((p: any) => Number(p.id)));

        let textoCrudo = "";

        // 1. En local (o si IA_SERVICE_URL externo está configurado), intentar Python FastAPI
        const usarPythonLocal = !process.env.VERCEL || Boolean(process.env.IA_SERVICE_URL);
        if (usarPythonLocal) {
            try {
                const response = await fetch(`${IA_SERVICE_URL}/chat`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ mensaje, historial }),
                    signal: AbortSignal.timeout(20000),
                });
                const data: any = await response.json().catch(() => null);
                if (response.ok && typeof data?.respuesta === "string" && data.respuesta.trim()) {
                    textoCrudo = data.respuesta.trim();
                }
            } catch {
                // fallback a OpenRouter directo en Node
            }
        }

        // 2. Respaldo directo en Node/Express (Vercel o si Python no está activo)
        if (!textoCrudo) {
            textoCrudo = await responderDirectoOpenRouter(
                mensaje,
                historial,
                menuDatos,
                carritoActual
            );
        }

        // 3. Extraer acciones estructuradas de la etiqueta LLM + refuerzo determinístico por contexto
        const { textoLimpio, acciones: accionesEtiqueta } = extraerAccionesDeEtiqueta(
            textoCrudo,
            menuIds
        );
        const acciones = inferirAccionesDesdeContexto(
            mensaje,
            historial,
            menuDatos,
            accionesEtiqueta
        );

        let respuestaFinal = textoLimpio;
        if (!respuestaFinal) {
            respuestaFinal = respuestaRespaldoMenu(mensaje, menuDatos, acciones);
        } else if (
            acciones.agregar.length > 0 &&
            !/agreg|añad|orden|carrito|pagar|yape|caja/i.test(respuestaFinal)
        ) {
            const resumenAgregado = acciones.agregar
                .map((a) => {
                    const p = menuDatos.find((m: any) => Number(m.id) === a.plato_id);
                    return p ? `${a.cantidad}x ${p.nombre}` : null;
                })
                .filter(Boolean)
                .join(", ");
            if (resumenAgregado) {
                respuestaFinal += `\n\nListo, agregué ${resumenAgregado} a tu orden. Puedes confirmar el pago abajo con Yape o Efectivo en Caja.`;
            }
        }

        const nuevoHistorial = [
            ...historial,
            { role: "user" as const, content: mensaje },
            { role: "assistant" as const, content: respuestaFinal },
        ].slice(-20);

        return res.status(200).json({
            respuesta: respuestaFinal,
            historial: nuevoHistorial,
            acciones,
        });
    } catch (error: any) {
        console.error("Error al procesar chat IA:", error?.message || error);
        return res.status(503).json({
            error: "El asistente IA no pudo responder en este momento.",
        });
    }
});

export default router;
