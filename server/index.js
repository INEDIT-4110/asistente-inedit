require("dotenv").config();

const path = require("path");
const express = require("express");
const cookieSession = require("cookie-session");
const { limitar } = require("./limites");

const { ensureDB } = require("./db");
const { router: authRouter, requireSession } = require("./routes/auth");
const kvRouter = require("./routes/kv");
const asistenteRouter = require("./routes/asistente");
const usoRouter = require("./routes/uso");
const { router: saludRouter, anotarLlamadaIA } = require("./routes/salud");

const app = express();

/* CORRECCIÓN 4 — detectar producción por DOS señales, no una.
   `NODE_ENV` puede no venir puesta (Railway no la inyecta sola), y sin ella la
   cookie de sesión saldría sin `secure` sobre HTTPS. `RAILWAY_ENVIRONMENT` sí
   la inyecta Railway siempre. Con ambas, la sesión queda protegida aunque una
   falte; en local no hay ninguna y la cookie funciona sobre HTTP. */
const enProduccion = process.env.NODE_ENV === "production" || !!process.env.RAILWAY_ENVIRONMENT;

// Railway va detrás de un proxy: necesario para que las cookies 'secure' funcionen.
app.set("trust proxy", 1);
app.use(express.json({ limit: "2mb" }));

// Sesión firmada en la propia cookie (sin store -> sobrevive a los redeploys).
const secret = process.env.SESSION_SECRET;
if (!secret) {
  console.warn("[INEDIT] Aviso: falta SESSION_SECRET. Usa una cadena larga y aleatoria en producción.");
}
app.use(cookieSession({
  name: "inedit_sesion",
  secret: secret || "dev-inseguro-cambia-esto",
  httpOnly: true,
  sameSite: "lax",
  secure: enProduccion,
  maxAge: 30 * 24 * 60 * 60 * 1000, // 30 días
}));

// Rutas PÚBLICAS de autenticación (/api/login, /api/logout, /api/session).
app.use("/api", authRouter);

// A partir de aquí, TODO /api/* exige sesión válida.
app.use("/api", requireSession);
app.use("/api/kv", limitar("escritura"), kvRouter);
/* LÍMITE ANTES DEL PROXY DE LA IA: es la única puerta que gasta dinero real.
   Va aquí y no dentro de la ruta para que ni un cambio futuro en la ruta pueda
   dejarla sin guarda. Ver server/limites.js para los números y su razón. */
app.use("/api/asistente", limitar("asistente"), asistenteRouter);
app.use("/api/uso", usoRouter);
/* Monitoreo LIGERO (no una plataforma): un extremo que contesta si la base
   responde, cuanto se gasto hoy y la tasa de error de la ultima hora. Pide
   sesion, no es publico, y no devuelve nada sensible. */
app.use("/api/salud", saludRouter);

// En producción, servir el build estático de React (client/dist).
const distDir = path.join(__dirname, "..", "client", "dist");
app.use(express.static(distDir));
// SPA fallback: cualquier ruta que no sea /api/* devuelve index.html.
app.get(/^(?!\/api\/).*/, (req, res) => {
  res.sendFile(path.join(distDir, "index.html"));
});

const PORT = process.env.PORT || 3001;

/* El servidor escucha YA: no espera a Postgres. En Serverless, esperar a una
   base dormida solo retrasa el arranque y, si falla, dejaba la app inservible.
   El esquema se crea perezosamente en la primera consulta (ensureDB). */
app.listen(PORT, () => {
  console.log("[INEDIT] Servidor en http://localhost:" + PORT + (enProduccion ? " (producción)" : " (local)"));
});

/* Calentamiento opcional: adelanta la creación del esquema para que la primera
   petición del usuario no pague la espera. Si falla, NO es fatal — ensureDB lo
   reintentará en la primera consulta real. */
ensureDB()
  .then(() => console.log("[INEDIT] Base de datos lista."))
  .catch((e) => console.warn("[INEDIT] Base de datos aún no disponible (se reintentará al primer uso):", e.message));
