import React, { useState } from "react";
import {
    ChefHat,
    ConciergeBell,
    Menu,
    Receipt,
    Settings,
    Utensils,
    X,
} from "lucide-react";
import VistaCliente from "./components/VistaCliente";
import VistaMesero from "./components/VistaMesero";
import VistaCocina from "./components/VistaCocina";
import VistaCaja from "./components/VistaCaja";
import VistaAdmin from "./components/VistaAdmin";

const ROLES = [
    { id: "cliente", label: "Cliente", Icon: Utensils },
    { id: "mesero", label: "Mesero", Icon: ConciergeBell },
    { id: "cocina", label: "Cocina", Icon: ChefHat },
    { id: "caja", label: "Caja", Icon: Receipt },
    { id: "admin", label: "Administrador", Icon: Settings },
];

const ROLES_VALIDOS = new Set(ROLES.map((r) => r.id));

function leerParametrosIniciales() {
    const params = new URLSearchParams(window.location.search);
    const matchRutaMesa = window.location.pathname.match(/^\/mesa\/([^/]+)$/i);
    const qrDesdeRuta = matchRutaMesa ? decodeURIComponent(matchRutaMesa[1]) : "";
    const qr = (params.get("qr") || qrDesdeRuta || "QR-MESA-01").trim() || "QR-MESA-01";
    const vistaParam = (params.get("vista") || "cliente").trim().toLowerCase();
    const vista = ROLES_VALIDOS.has(vistaParam) ? vistaParam : "cliente";
    return { qr, vista };
}

export default function App() {
    const iniciales = leerParametrosIniciales();
    const [vista, setVista] = useState(iniciales.vista);
    const [codigoQr, setCodigoQr] = useState(iniciales.qr);
    const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);

    const actualizarUrl = (nuevaVista, nuevoQr) => {
        const params = new URLSearchParams(window.location.search);
        params.set("vista", nuevaVista);
        if (nuevoQr) {
            params.set("qr", nuevoQr);
        }
        const nuevaUrl = `${window.location.pathname}?${params.toString()}`;
        window.history.replaceState(null, "", nuevaUrl);
    };

    const cambiarVista = (nuevaVista) => {
        setVista(nuevaVista);
        setMenuMovilAbierto(false);
        actualizarUrl(nuevaVista, codigoQr);
    };

    const cambiarQr = (nuevoQr) => {
        setCodigoQr(nuevoQr);
        actualizarUrl(vista, nuevoQr);
    };

    const abrirMesaEnCliente = (nuevoQr) => {
        setCodigoQr(nuevoQr);
        setVista("cliente");
        setMenuMovilAbierto(false);
        actualizarUrl("cliente", nuevoQr);
    };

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
                            <span className="brand-tagline">Gourmet · Pedidos QR</span>
                        </div>
                    </div>

                    {/* Navegación de roles en escritorio */}
                    <nav className="nav-tabs nav-desktop" aria-label="Roles del sistema">
                        {ROLES.map(({ id, label, Icon }) => (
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
                    </nav>

                    {/* Controles compactos en teléfono */}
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
                </div>

                {/* Menú desplegable de roles en teléfono */}
                {menuMovilAbierto && (
                    <nav className="mobile-nav-drawer" aria-label="Selector de roles móvil">
                        {ROLES.map(({ id, label, Icon }) => (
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
                    </nav>
                )}
            </header>

            <main className="main-content">
                {vista === "cliente" && (
                    <VistaCliente key={codigoQr} codigoQrInicial={codigoQr} />
                )}
                {vista === "mesero" && (
                    <VistaMesero onAbrirMesaCliente={abrirMesaEnCliente} />
                )}
                {vista === "cocina" && <VistaCocina />}
                {vista === "caja" && <VistaCaja />}
                {vista === "admin" && (
                    <VistaAdmin onAbrirMesaCliente={abrirMesaEnCliente} />
                )}
            </main>

            <footer className="app-footer">
                <span>El Sazón · Gourmet · Sistema de Pedidos QR</span>
            </footer>
        </div>
    );
}
