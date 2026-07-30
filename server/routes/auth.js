const express = require("express");
const crypto = require("crypto");

const { limitar, devolver, claveDe } = require("../limites");

const router = express.Router();

/* ============================================================================
   AUTENTICACIÓN — todo aislado aquí (requisito de diseño del ARRANQUE).
   ----------------------------------------------------------------------------
   FASE 1 (ahora): una sola contraseña de equipo (TEAM_PASSWORD). El login abre
   una cookie de sesión firmada (cookie-session, se configura en index.js).

   FASE 2 (después): cuentas por persona — administradores de empresa, cada uno
   atado a UNA empresa y viendo solo los negocios de esa empresa. El almacén ya
   separa por negocio (cat:{id}:..., learn:{id}:...). Para escalar SIN tocar el
   resto de la app:
     · Añadir una tabla `users` (correo, hash de contraseña, rol, empresa).
       Sin registro abierto: las cuentas las crea el súper-admin.
     · En `login`, verificar el hash y guardar req.session.user = { id, empresa, rol }.
     · En `requireSession`, exigir user y (más adelante) filtrar por empresa.
   kv.js y asistente.js no cambian; el cliente tampoco.
   ============================================================================ */

// Comparación en tiempo constante (evita filtrar la longitud/coincidencia por timing).
function igualSeguro(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function login(req, res) {
  const esperada = process.env.TEAM_PASSWORD;
  if (!esperada) {
    return res.status(500).json({ error: "Falta configurar TEAM_PASSWORD en el servidor." });
  }
  const password = req.body && req.body.password;
  if (typeof password !== "string" || password.length === 0) {
    return res.status(400).json({ error: "Escribe la contraseña." });
  }
  if (!igualSeguro(password, esperada)) {
    return res.status(401).json({ error: "Contraseña incorrecta." });
  }
  /* El intento ACERTADO se devuelve a la cuota: quien sabe la contraseña no
     debe quedarse sin margen por haberse equivocado antes. Solo los fallos
     consumen el presupuesto de fuerza bruta. */
  devolver("login", claveDe(req));
  req.session.authed = true;
  req.session.desde = Date.now();
  // Fase 2: req.session.user = { id, empresa, rol };
  return res.json({ authenticated: true });
}

function logout(req, res) {
  req.session = null;
  return res.json({ ok: true });
}

function session(req, res) {
  return res.json({ authenticated: !!(req.session && req.session.authed) });
}

/* Middleware que protege /api/* (salvo login/logout/session). En Fase 1 valida
   la cookie de la contraseña de equipo; en Fase 2 se cambia por validación de
   usuario, sin tocar el resto de la app. */
function requireSession(req, res, next) {
  if (req.session && req.session.authed) return next();
  return res.status(401).json({ error: "Sesión requerida." });
}

/* ¿Puede esta sesión tocar claves con este prefijo?
   HOY: sí — el login de Fase 1 es una contraseña de equipo, así que todos los
   que entran son el mismo usuario y la interfaz ya les deja cambiar a cualquier
   negocio. No hay identidad de empresa en la sesión contra la que validar, y
   fingir una restricción aquí no protegería nada.
   FASE 2 (cuentas por persona): esta función pasa a comprobar que el prefijo
   pertenece a la empresa de req.session.user. Es el ÚNICO sitio que hay que
   cambiar — por eso vive aquí, con el resto de la autorización, y no repartida
   por las rutas. */
function prefijoPermitido(req, prefijo) {
  if (typeof prefijo !== "string" || !prefijo) return false;
  // Fase 2: return prefijo.startsWith("cat:" + req.session.user.empresa) || ...
  return true;
}

/* LÍMITE EN EL LOGIN. La contraseña es UNA y compartida: sin esto, probarla por
   fuerza bruta es gratis. 10 intentos por 15 minutos por origen — suficiente
   para equivocarse varias veces, inviable para adivinar. */
router.post("/login", limitar("login"), login);
router.post("/logout", logout);
router.get("/session", session);

module.exports = { router, requireSession, prefijoPermitido };
