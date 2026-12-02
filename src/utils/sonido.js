let audioCtxSingleton = null;

function obtenerAudioContext() {
    if (typeof window === "undefined") return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtxSingleton) {
        audioCtxSingleton = new Ctx();
    }
    if (audioCtxSingleton.state === "suspended") {
        audioCtxSingleton.resume().catch(() => {});
    }
    return audioCtxSingleton;
}

/**
 * Reproduce una campanita limpia de servicio usando Web Audio API (sin archivos externos).
 * tipo: "pedido" | "listo" | "llamada"
 */
export function reproducirCampana(tipo = "pedido") {
    try {
        const ctx = obtenerAudioContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const secuencias = {
            pedido: [
                { freq: 880, start: 0, dur: 0.16, vol: 0.16 },
                { freq: 1174.66, start: 0.14, dur: 0.28, vol: 0.18 },
            ],
            listo: [
                { freq: 1046.5, start: 0, dur: 0.14, vol: 0.16 },
                { freq: 1318.5, start: 0.13, dur: 0.14, vol: 0.16 },
                { freq: 1567.98, start: 0.26, dur: 0.3, vol: 0.18 },
            ],
            llamada: [
                { freq: 987.77, start: 0, dur: 0.14, vol: 0.18 },
                { freq: 783.99, start: 0.16, dur: 0.14, vol: 0.15 },
                { freq: 987.77, start: 0.32, dur: 0.26, vol: 0.18 },
            ],
        };

        const notas = secuencias[tipo] || secuencias.pedido;
        for (const n of notas) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "triangle";
            osc.frequency.setValueAtTime(n.freq, now + n.start);

            gain.gain.setValueAtTime(0.001, now + n.start);
            gain.gain.exponentialRampToValueAtTime(n.vol, now + n.start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0008, now + n.start + n.dur);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + n.start);
            osc.stop(now + n.start + n.dur + 0.02);
        }
    } catch {
        // ignorar si el navegador bloquea audio antes de la primera interacción
    }
}
