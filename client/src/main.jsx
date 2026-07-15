import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import Login from "./Login.jsx";

const C = { navy: "#1B2A4A", cyan: "#07C7E7", white: "#FFFFFF" };

/* Puerta de acceso: comprueba la sesión contra el servidor. Si no hay sesión,
   muestra el login de equipo; si la hay, monta el asistente. Toda la lógica de
   autenticación vive en el servidor (server/routes/auth.js); aquí solo se
   consulta el estado y se ofrece la pantalla de entrada. */
function Root() {
  const [estado, setEstado] = useState("cargando"); // cargando | fuera | dentro

  useEffect(() => {
    let vivo = true;
    fetch("/api/session", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { authenticated: false }))
      .then((d) => { if (vivo) setEstado(d && d.authenticated ? "dentro" : "fuera"); })
      .catch(() => { if (vivo) setEstado("fuera"); });
    return () => { vivo = false; };
  }, []);

  if (estado === "cargando") return <Splash />;
  if (estado === "fuera") return <Login onEntrar={() => setEstado("dentro")} />;
  return <App onSalir={() => setEstado("fuera")} />;
}

function Splash() {
  return (
    <div style={{
      minHeight: "100vh", background: C.navy, color: C.white,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "'IBM Plex Mono', ui-monospace, monospace", letterSpacing: "0.14em",
    }}>
      <span style={{ opacity: 0.85 }}>SISTEMA&nbsp;INEDIT · cargando…</span>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<Root />);
