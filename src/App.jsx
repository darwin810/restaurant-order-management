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
    { id: "cliente", label: "Cliente", desc: "Carta y pedido QR", Icon: Utensils },
    { id: "mesero", label: "Mesero", desc: "Croquis y entregas", Icon: ConciergeBell },
    { id: "cocina", label: "Cocina", desc: "Comandas en curso", Icon: ChefHat },
    { id: "caja", label: "Caja", desc: "Cobros y boletas", Icon: Receipt },
    { id: "admin", label: "Administrador", desc: "Carta, IA y QR", Icon: Settings },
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

    const abrirMesaEnCliente = (nuevoQr) => {
        setCodigoQr(nuevoQr);
        setVista("cliente");
        setMenuMovilAbierto(false);
        actualizarUrl("cliente", nuevoQr);
    };

    const rolActual = ROLES.find((r) => r.id === vista) || ROLES[0];

    return (
        <div className="pos-shell">
            {/* Barra lateral fija en escritorio (formato POS profesional) */}
            <aside className="pos-sidebar" aria-label="Navegación principal">
                <div
                    className="pos-sidebar-brand"
                    onClick={() => cambiarVista("cliente")}
                    role="button"
                    tabIndex={0}
                    aria-label="Ir al inicio de El Sazón"
                >
                    <img
                        src="/logo-el-sazon.jpg"
                        alt="Logo El Sazón"
                        className="pos-sidebar-logo"
                    />
                    <div className="pos-sidebar-brand-text">
                        <span className="pos-sidebar-title">El Sazón</span>
                        <span className="pos-sidebar-sub">RESTAURANTE · POS</span>
                    </div>
                </div>

                <div className="pos-sidebar-section-label">MÓDULOS</div>

                <nav className="pos-sidebar-nav" aria-label="Roles del sistema">
                    {ROLES.map(({ id, label, desc, Icon }) => {
                        const activo = vista === id;
                        return (
                            <button
                                key={id}
                                type="button"
                                className={`pos-nav-item ${activo ? "active" : ""}`}
                                onClick={() => cambiarVista(id)}
                            >
                                <span className="pos-nav-icon">
                                    <Icon size={17} strokeWidth={2} aria-hidden="true" />
                                </span>
                                <span className="pos-nav-copy">
                                    <strong>{label}</strong>
                                    <small>{desc}</small>
                                </span>
                            </button>
                        );
                    })}
                </nav>

                <div className="pos-sidebar-footer">
                    <span className="pos-online-dot" />
                    <div className="pos-sidebar-footer-text">
                        <strong>Sistema en línea</strong>
                        <span>El Sazón Gourmet S.A.C.</span>
                    </div>
                </div>
            </aside>

            {/* Columna derecha de trabajo (móvil header + contenido + pie) */}
            <div className="pos-workspace">
                {/* Cabecera móvil compacta (solo visible en <= 920px) */}
                <header className="pos-mobile-topbar">
                    <div className="pos-mobile-topbar-inner">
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
                                <span className="brand-tagline">{rolActual.label}</span>
                            </div>
                        </div>

                        <div className="mobile-header-actions" style={{ display: "flex" }}>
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

                {/* Barra contextual limpia en escritorio */}
                <div className="pos-context-bar">
                    <div className="pos-context-left">
                        <span className="pos-context-kicker">EL SAZÓN · MÓDULO ACTIVO</span>
                        <h1 className="pos-context-title">{rolActual.label}</h1>
                    </div>
                    <div className="pos-context-right">
                        <span className="pos-context-pill">{rolActual.desc}</span>
                    </div>
                </div>

                <main className="main-content pos-main">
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
                    <span>El Sazón Gourmet · Sistema POS y Pedidos QR</span>
                </footer>
            </div>
        </div>
    );
}
