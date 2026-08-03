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

/* ============================================================================
   QUE EL SERVIDOR NUNCA MUERA MUDO.
   ----------------------------------------------------------------------------
   Esto existe por un caso REAL: durante el examen del catálogo de 728 productos,
   el proceso se cayó a mitad de un lote y nodemon solo dijo «app crashed», sin
   traza. Los datos sobrevivieron (el estado del lote es persistente y cuadró
   200 = 200), pero la CAUSA no se pudo diagnosticar porque no quedó registro de
   nada. Un fallo que no deja rastro se repite.

   Las dos redes, y por qué se comportan distinto:

   · `unhandledRejection` — una promesa que nadie capturó. Desde Node 15 esto
     MATA el proceso por defecto. Aquí se registra con su traza y se deja morir:
     que siga vivo con una operación a medias es peor que reiniciar limpio
     (Railway lo levanta solo).
   · `uncaughtException` — el proceso queda en estado desconocido. Se registra y
     se sale con código 1, a propósito: NO se intenta seguir sirviendo. Un
     servidor que sigue atendiendo tras una excepción no capturada puede
     responder cosas incoherentes, y este servidor escribe catálogos.

   Lo que NO hacen: tragarse el error. Solo garantizan que quede escrito antes.
   ============================================================================ */
function registrarMuerte(tipo, err) {
  const detalle = err && err.stack ? err.stack : String(err);
  console.error("[INEDIT] " + tipo + " — el servidor va a terminar. Traza:\n" + detalle);
}
process.on("unhandledRejection", (razon) => {
  registrarMuerte("PROMESA SIN CAPTURAR (unhandledRejection)", razon);
  process.exit(1);
});
process.on("uncaughtException", (err) => {
  registrarMuerte("EXCEPCIÓN SIN CAPTURAR (uncaughtException)", err);
  process.exit(1);
});
/* SIGTERM no es un fallo: es Railway (o un Ctrl-C) pidiendo cerrar. Se distingue
   en el log para no confundir un despliegue normal con una caída. */
process.on("SIGTERM", () => {
  console.log("[INEDIT] SIGTERM recibido: cierre ordenado (no es una caída).");
  process.exit(0);
});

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

/* FALLA CERRADO SIN SECRETO DE SESIÓN.
   Abajo hay un valor de reserva («dev-inseguro-cambia-esto») para que arrancar en
   local no exija configurar nada. Ese valor está ESCRITO EN EL REPOSITORIO, así
   que en producción no es un secreto: quien lea el código podría FIRMAR SUS
   PROPIAS COOKIES de sesión y entrar sin la contraseña.
   Hoy Railway tiene SESSION_SECRET puesto (verificado), pero depender de eso es
   depender de que nadie despliegue un entorno nuevo sin configurarlo — y ese
   fallo sería SILENCIOSO. Por eso, en producción, sin secreto no se arranca. */
if (enProduccion && !secret) {
  console.error("[INEDIT] FALTA SESSION_SECRET en producción. El servidor NO arranca: "
    + "sin él las cookies de sesión se firmarían con un valor que está en el repositorio, "
    + "y cualquiera podría falsificar una sesión. Configura SESSION_SECRET en las variables del servicio.");
  process.exit(1);
}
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
