import React, { useState } from "react";
import { Package, Lock, ArrowRight, ShieldCheck } from "lucide-react";

/* Pantalla de acceso (Fase 1: contraseña de equipo). Identidad navy + cian del
   Sistema Maestro. Envía la contraseña a /api/login; el servidor la compara con
   TEAM_PASSWORD y abre una cookie de sesión firmada. */
const C = {
  navy: "#1B2A4A", navyD: "#131F38", cyan: "#07C7E7", cyanD: "#0A9FBA",
  white: "#FFFFFF", line: "#CFDCE4", muted: "#5C6B70",
  red: "#B23A48", redbg: "#F9ECEE",
};
const F = {
  sans: "'IBM Plex Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  mono: "'IBM Plex Mono', ui-monospace, 'Consolas', monospace",
};

export default function Login({ onEntrar }) {
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function entrar(e) {
    if (e) e.preventDefault();
    if (!pass || cargando) return;
    setCargando(true); setError("");
    try {
      const r = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password: pass }),
      });
      if (r.ok) { onEntrar(); return; }
      if (r.status === 401) setError("Contraseña incorrecta. Verifícala e inténtalo de nuevo.");
      else if (r.status === 500) setError("El acceso aún no está configurado en el servidor.");
      else setError("No se pudo iniciar sesión. Inténtalo de nuevo.");
    } catch (_) {
      setError("Problema de conexión. Inténtalo de nuevo.");
    }
    setCargando(false);
  }

  return (
    <div style={{
      minHeight: "100vh", background: C.navy, color: C.white, fontFamily: F.sans,
      display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
      backgroundImage: "radial-gradient(rgba(7,199,231,0.16) 1px, transparent 1.6px)",
      backgroundSize: "20px 20px",
    }}>
      <div style={{
        width: "100%", maxWidth: 420, background: C.white, color: "#22343A",
        borderRadius: 16, overflow: "hidden", boxShadow: "0 10px 40px rgba(0,0,0,0.35)",
      }}>
        <div style={{ background: C.navyD, padding: "20px 24px" }} className="flex items-center gap-3">
          <div style={{ background: C.cyan, color: C.navy, borderRadius: 10, width: 40, height: 40 }}
            className="flex items-center justify-center shrink-0"><Package size={22} /></div>
          <div className="leading-tight">
            <div style={{ color: C.white, fontFamily: F.mono, letterSpacing: "0.08em" }} className="font-bold text-lg">SISTEMA&nbsp;INEDIT</div>
            <div style={{ color: C.cyan, fontFamily: F.mono, letterSpacing: "0.14em" }} className="text-[10px] uppercase">Estandarización de productos · Asistente V1</div>
          </div>
        </div>

        <form onSubmit={entrar} style={{ padding: 24 }}>
          <div style={{ color: C.navy }} className="font-semibold text-base mb-1">Acceso del equipo</div>
          <p style={{ color: C.muted }} className="text-sm mb-4">Introduce la contraseña del equipo para entrar. El acceso es privado.</p>

          <label style={{ color: C.muted, fontFamily: F.mono, letterSpacing: "0.08em" }} className="text-[10px] uppercase">Contraseña</label>
          <div style={{ border: "1px solid " + C.line, borderRadius: 10, marginTop: 6 }} className="flex items-center gap-2 px-3 py-2">
            <Lock size={16} style={{ color: C.cyanD }} />
            <input
              type="password" value={pass} autoFocus autoComplete="current-password"
              onChange={(e) => setPass(e.target.value)}
              placeholder="••••••••••"
              style={{ border: "none", fontFamily: F.sans }}
              className="flex-1 text-sm outline-none"
            />
          </div>

          {error && (
            <div style={{ background: C.redbg, color: C.red, border: "1px solid " + C.red, borderRadius: 8 }}
              className="px-3 py-2 text-sm mt-3">{error}</div>
          )}

          <button type="submit" disabled={cargando || !pass}
            style={{ background: C.navy, color: C.white, borderRadius: 10, border: "none", cursor: "pointer", width: "100%", fontFamily: F.sans }}
            className="mt-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
            {cargando ? "Entrando…" : (<>Entrar <ArrowRight size={16} /></>)}
          </button>

          <div style={{ color: C.muted }} className="text-xs mt-4 flex items-center gap-1.5">
            <ShieldCheck size={13} style={{ color: C.cyanD }} />
            La contraseña no se guarda en el navegador; se valida en el servidor.
          </div>
        </form>
      </div>
    </div>
  );
}
