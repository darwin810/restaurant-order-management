import React, { useCallback, useEffect, useState } from "react";
import {
    ChefHat,
    ConciergeBell,
    Delete,
    Lock,
    LogOut,
    Menu,
    Receipt,
    Settings,
    ShieldCheck,
    Utensils,
    X,
} from "lucide-react";
import { verificarPinStaff } from "./services/api";
import VistaCliente from "./components/VistaCliente";
import VistaMesero from "./components/VistaMesero";
import VistaCocina from "./components/VistaCocina";
import VistaCaja from "./components/VistaCaja";
import VistaAdmin from "./components/VistaAdmin";

const STAFF_SESSION_KEY = "el_sazon_staff_session_v1";

const ROLES = [
    { id: "cliente", label: "Cliente", Icon: Utensils },
    { id: "mesero", label: "Mesero", Icon: ConciergeBell },
    { id: "cocina", label: "Cocina", Icon: ChefHat },
    { id: "caja", label: "Caja", Icon: Receipt },
    { id: "admin", label: "Administrador", Icon: Settings },
];

const ROLES_STAFF = new Set(["mesero", "cocina", "caja", "admin"]);
const ROLES_VALIDOS = new Set(ROLES.map((r) => r.id));

function leerSesionStaff() {
    try {
        const raw = window.sessionStorage.getItem(STAFF_SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.permisos) && parsed.rol) {
            return parsed;
        }
        return null;
    } catch {
        return null;
    }
}

function guardarSesionStaff(sesion) {
    try {
        if (sesion) {
            window.sessionStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(sesion));
        } else {
            window.sessionStorage.removeItem(STAFF_SESSION_KEY);
        }
    } catch {
        // ignorar
    }
}

function leerParametrosIniciales() {
    const params = new URLSearchParams(window.location.search);
    const pathname = window.location.pathname.replace(/\/+$/, "").toLowerCase();
    const matchRutaMesa = window.location.pathname.match(/^\/mesa\/([^/]+)$/i);
    const qrDesdeRuta = matchRutaMesa ? decodeURIComponent(matchRutaMesa[1]) : "";
    const qr = (params.get("qr") || qrDesdeRuta || "QR-MESA-01").trim() || "QR-MESA-01";

    const rutaRol = pathname.replace(/^\//, "");
    const vistaQuery = (params.get("vista") || "").trim().toLowerCase();

    let vistaSolicitada = "cliente";
    if (ROLES_VALIDOS.has(vistaQuery)) {
        vistaSolicitada = vistaQuery;
    } else if (ROLES_STAFF.has(rutaRol)) {
        vistaSolicitada = rutaRol;
    } else if (rutaRol === "staff") {
        vistaSolicitada = "admin";
    }

    return { qr, vistaSolicitada };
}

export default function App() {
    const iniciales = leerParametrosIniciales();
    const [sesionStaff, setSesionStaff] = useState(() => leerSesionStaff());

    const tienePermisoInicial =
        iniciales.vistaSolicitada === "cliente" ||
        Boolean(sesionStaff?.permisos?.includes(iniciales.vistaSolicitada));

    const [vista, setVista] = useState(
        tienePermisoInicial ? iniciales.vistaSolicitada : "cliente"
    );
    const [codigoQr, setCodigoQr] = useState(iniciales.qr);
    const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);

    // Modal táctil de PIN para personal del restaurante
    const [pinModalAbierto, setPinModalAbierto] = useState(
        ROLES_STAFF.has(iniciales.vistaSolicitada) && !tienePermisoInicial
    );
    const [rolPendientePin, setRolPendientePin] = useState(
        ROLES_STAFF.has(iniciales.vistaSolicitada) ? iniciales.vistaSolicitada : ""
    );
    const [pinValor, setPinValor] = useState("");
    const [pinError, setPinError] = useState("");
    const [verificandoPin, setVerificandoPin] = useState(false);

    const esStaffAutenticado = Boolean(sesionStaff && sesionStaff.permisos?.length > 0);
    const rolesVisibles = esStaffAutenticado
        ? ROLES.filter((r) => sesionStaff.permisos.includes(r.id))
        : [];

    const actualizarUrl = (nuevaVista, nuevoQr) => {
        const params = new URLSearchParams(window.location.search);
        params.set("vista", nuevaVista);
        if (nuevoQr) {
            params.set("qr", nuevoQr);
        }
        window.history.replaceState(null, "", `/?${params.toString()}`);
    };

    const cambiarVista = (nuevaVista) => {
        if (nuevaVista !== "cliente" && !sesionStaff?.permisos?.includes(nuevaVista)) {
            setRolPendientePin(nuevaVista);
            setPinValor("");
            setPinError("");
            setPinModalAbierto(true);
            return;
        }
        setVista(nuevaVista);
        setMenuMovilAbierto(false);
        actualizarUrl(nuevaVista, codigoQr);
    };

    const abrirMesaEnCliente = (nuevoQr) => {
        setCodigoQr(nuevoQr);
        setVista("cliente");
        setMenuMovilAbierto(false);
        actualizarUrl("cliente", nuevoQr);
    };

    const cerrarSesionStaff = () => {
        guardarSesionStaff(null);
        setSesionStaff(null);
        setVista("cliente");
        setMenuMovilAbierto(false);
        actualizarUrl("cliente", codigoQr);
    };

    const enviarPin = useCallback(
        async (codigoIngresado) => {
            if (codigoIngresado.length < 4 || verificandoPin) return;
            setVerificandoPin(true);
            setPinError("");
            try {
                const resp = await verificarPinStaff(codigoIngresado, rolPendientePin);
                const nuevaSesion = {
                    rol: resp.rol,
                    nombre: resp.nombre,
                    permisos: resp.permisos,
                };
                guardarSesionStaff(nuevaSesion);
                setSesionStaff(nuevaSesion);
                const destino = resp.vista_inicial || resp.rol || "admin";
                setVista(destino);
                actualizarUrl(destino, codigoQr);
                setPinModalAbierto(false);
                setPinValor("");
                setRolPendientePin("");
            } catch (err) {
                setPinError(err.message || "PIN incorrecto");
                setPinValor("");
            } finally {
                setVerificandoPin(false);
            }
        },
        [verificandoPin, rolPendientePin, codigoQr]
    );

    const agregarDigitoPin = useCallback(
        (digito) => {
            if (verificandoPin) return;
            setPinError("");
            setPinValor((prev) => {
                if (prev.length >= 4) return prev;
                const next = `${prev}${digito}`;
                if (next.length === 4) {
                    window.setTimeout(() => enviarPin(next), 120);
                }
                return next;
            });
        },
        [verificandoPin, enviarPin]
    );

    const borrarDigitoPin = useCallback(() => {
        if (verificandoPin) return;
        setPinError("");
        setPinValor((prev) => prev.slice(0, -1));
    }, [verificandoPin]);

    // Soporte de teclado físico cuando el modal de PIN está abierto
    useEffect(() => {
        if (!pinModalAbierto) return undefined;
        const onKeyDown = (e) => {
            if (/^\d$/.test(e.key)) {
                agregarDigitoPin(e.key);
            } else if (e.key === "Backspace") {
                borrarDigitoPin();
            } else if (e.key === "Escape") {
                setPinModalAbierto(false);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [pinModalAbierto, agregarDigitoPin, borrarDigitoPin]);

    const rolActual = ROLES.find((r) => r.id === vista) || ROLES[0];

    return (
        <div className="app-shell">
            <header className="topbar">
                <div className="topbar-inner">
                    <div
                        className="brand"
                        onClick={() => cambiarVista("cliente")}
                        role="button"
                        tabIndex={0}
                        aria-label="Ir al inicio de El Sazón"
                    >
                        <img
                            src="/logo-el-sazon.jpg"
                            alt="Logo El Sazón"
                            className="brand-logo-img"
                        />
                        <div className="brand-text-group">
                            <span className="brand-name">El Sazón</span>
                            <span className="brand-tagline">
                                {esStaffAutenticado
                                    ? `POS · ${sesionStaff.nombre}`
                                    : "Gourmet · Carta Digital"}
                            </span>
                        </div>
                    </div>

                    {/* Navegación de roles visible SOLO para personal autenticado por PIN */}
                    {esStaffAutenticado && (
                        <>
                            <nav className="nav-tabs nav-desktop" aria-label="Roles del sistema">
                                {rolesVisibles.map(({ id, label, Icon }) => (
                                    <button
                                        key={id}
                                        type="button"
                                        className={`nav-tab ${vista === id ? "active" : ""}`}
                                        onClick={() => cambiarVista(id)}
                                    >
                                        <Icon size={15} strokeWidth={2} aria-hidden="true" />
                                        <span>{label}</span>
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    className="nav-tab nav-tab-logout"
                                    onClick={cerrarSesionStaff}
                                    title="Bloquear panel y volver a modo cliente"
                                >
                                    <LogOut size={14} strokeWidth={2} aria-hidden="true" />
                                    <span>Salir</span>
                                </button>
                            </nav>

                            <div className="mobile-header-actions">
                                <span className="mobile-role-chip">{rolActual.label}</span>
                                <button
                                    type="button"
                                    className="hamburger-btn"
                                    aria-label="Abrir menú de roles"
                                    aria-expanded={menuMovilAbierto}
                                    onClick={() => setMenuMovilAbierto((v) => !v)}
                                >
                                    {menuMovilAbierto ? <X size={20} /> : <Menu size={20} />}
                                </button>
                            </div>
                        </>
                    )}
                </div>

                {/* Menú desplegable de roles en teléfono (solo personal autenticado) */}
                {esStaffAutenticado && menuMovilAbierto && (
                    <nav className="mobile-nav-drawer" aria-label="Selector de roles móvil">
                        {rolesVisibles.map(({ id, label, Icon }) => (
                            <button
                                key={id}
                                type="button"
                                className={`mobile-nav-item ${vista === id ? "active" : ""}`}
                                onClick={() => cambiarVista(id)}
                            >
                                <span className="mobile-nav-label">
                                    <Icon size={17} strokeWidth={2} aria-hidden="true" />
                                    <span>{label}</span>
                                </span>
                                {vista === id && <span className="mobile-nav-dot" />}
                            </button>
                        ))}
                        <button
                            type="button"
                            className="mobile-nav-item mobile-nav-logout"
                            onClick={cerrarSesionStaff}
                        >
                            <span className="mobile-nav-label">
                                <LogOut size={17} strokeWidth={2} aria-hidden="true" />
                                <span>Cerrar sesión personal</span>
                            </span>
                        </button>
                    </nav>
                )}
            </header>

            <main className="main-content">
                {vista === "cliente" && (
                    <VistaCliente key={codigoQr} codigoQrInicial={codigoQr} />
                )}
                {esStaffAutenticado &&
                    vista === "mesero" &&
                    sesionStaff.permisos.includes("mesero") && (
                        <VistaMesero onAbrirMesaCliente={abrirMesaEnCliente} />
                    )}
                {esStaffAutenticado &&
                    vista === "cocina" &&
                    sesionStaff.permisos.includes("cocina") && <VistaCocina />}
                {esStaffAutenticado &&
                    vista === "caja" &&
                    sesionStaff.permisos.includes("caja") && <VistaCaja />}
                {esStaffAutenticado &&
                    vista === "admin" &&
                    sesionStaff.permisos.includes("admin") && (
                        <VistaAdmin onAbrirMesaCliente={abrirMesaEnCliente} />
                    )}
            </main>

            <footer className="app-footer">
                <div className="app-footer-inner">
                    <span>El Sazón Gourmet · Sistema de Pedidos QR</span>
                    {!esStaffAutenticado ? (
                        <button
                            type="button"
                            className="staff-lock-link"
                            onClick={() => {
                                setRolPendientePin("");
                                setPinValor("");
                                setPinError("");
                                setPinModalAbierto(true);
                            }}
                        >
                            <Lock size={12} />
                            <span>Personal</span>
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="staff-lock-link"
                            onClick={cerrarSesionStaff}
                        >
                            <LogOut size={12} />
                            <span>Bloquear POS ({sesionStaff.nombre})</span>
                        </button>
                    )}
                </div>
            </footer>

            {/* Modal táctil POS de verificación por PIN (4 dígitos) */}
            {pinModalAbierto && (
                <div
                    className="welcome-backdrop"
                    onClick={() => setPinModalAbierto(false)}
                >
                    <div
                        className="pin-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Acceso de personal con PIN"
                    >
                        <div className="pin-modal-head">
                            <div className="pin-modal-icon">
                                <ShieldCheck size={20} />
                            </div>
                            <div>
                                <h3>Acceso de Personal</h3>
                                <p className="mesa-meta">
                                    {rolPendientePin
                                        ? `Ingresa el PIN para acceder a ${rolPendientePin.toUpperCase()}`
                                        : "Ingresa tu PIN de 4 dígitos (Admin, Caja, Cocina o Mesero)"}
                                </p>
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setPinModalAbierto(false)}
                            >
                                <X size={15} />
                            </button>
                        </div>

                        <div className="pin-dots-row" aria-label="PIN ingresado">
                            {[0, 1, 2, 3].map((i) => (
                                <span
                                    key={i}
                                    className={`pin-dot ${pinValor.length > i ? "filled" : ""}`}
                                />
                            ))}
                        </div>

                        {pinError && <div className="pin-error-msg">{pinError}</div>}

                        <div className="pin-keypad">
                            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                                <button
                                    key={d}
                                    type="button"
                                    className="pin-key"
                                    disabled={verificandoPin}
                                    onClick={() => agregarDigitoPin(d)}
                                >
                                    {d}
                                </button>
                            ))}
                            <button
                                type="button"
                                className="pin-key pin-key-aux"
                                disabled={verificandoPin}
                                onClick={() => {
                                    setPinValor("");
                                    setPinError("");
                                }}
                            >
                                C
                            </button>
                            <button
                                type="button"
                                className="pin-key"
                                disabled={verificandoPin}
                                onClick={() => agregarDigitoPin("0")}
                            >
                                0
                            </button>
                            <button
                                type="button"
                                className="pin-key pin-key-aux"
                                disabled={verificandoPin}
                                onClick={borrarDigitoPin}
                                aria-label="Borrar último dígito"
                            >
                                <Delete size={18} />
                            </button>
                        </div>

                        <div className="pin-hint-bar">
                            <span>{verificandoPin ? "Verificando PIN..." : "PIN por rol protegido en servidor"}</span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
