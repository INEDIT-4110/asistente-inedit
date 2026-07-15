require("dotenv").config();

const path = require("path");
const express = require("express");
const cookieSession = require("cookie-session");

const { initDB } = require("./db");
const { router: authRouter, requireSession } = require("./routes/auth");
const kvRouter = require("./routes/kv");
const asistenteRouter = require("./routes/asistente");

const app = express();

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
  secure: process.env.NODE_ENV === "production",
  maxAge: 30 * 24 * 60 * 60 * 1000, // 30 días
}));

// Rutas PÚBLICAS de autenticación (/api/login, /api/logout, /api/session).
app.use("/api", authRouter);

// A partir de aquí, TODO /api/* exige sesión válida.
app.use("/api", requireSession);
app.use("/api/kv", kvRouter);
app.use("/api/asistente", asistenteRouter);

// En producción, servir el build estático de React (client/dist).
const distDir = path.join(__dirname, "..", "client", "dist");
app.use(express.static(distDir));
// SPA fallback: cualquier ruta que no sea /api/* devuelve index.html.
app.get(/^(?!\/api\/).*/, (req, res) => {
  res.sendFile(path.join(distDir, "index.html"));
});

const PORT = process.env.PORT || 3001;

initDB()
  .then(() => {
    app.listen(PORT, () => console.log("[INEDIT] Servidor en http://localhost:" + PORT));
  })
  .catch((e) => {
    console.error("[INEDIT] No se pudo iniciar la base de datos:", e.message);
    // Se levanta igualmente para poder mostrar errores claros al equipo.
    app.listen(PORT, () => console.log("[INEDIT] Servidor SIN base de datos en http://localhost:" + PORT));
  });
