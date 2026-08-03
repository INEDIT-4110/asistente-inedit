/* ============================================================================
   LÍMITE DE PETICIONES — la guarda que protege el SALDO y la CONTRASEÑA.
   ----------------------------------------------------------------------------
   POR QUÉ EXISTE, y por qué no basta con el techo diario:

   · El TECHO DIARIO (server/techo.js) cuenta productos por empresa y por día,
     pero la empresa la AFIRMA EL CLIENTE (pendiente 4 del login) y solo se
     cuentan las llamadas que SALIERON BIEN. Un bucle disparado que falla 5.000
     veces no toca el techo y sí se paga.
   · La contraseña es UNA, compartida por el equipo. Sin límite en el login,
     probarla por fuerza bruta es gratis — y en este proyecto ya hubo un caso
     real de exposición parcial de contraseña, así que el escenario no es
     hipotético.

   Este limitador NO confía en nada que declare el cliente: la clave es la
   SESIÓN (cookie firmada por el servidor) o, cuando aún no hay sesión —el
   login—, la IP. Es lo único que el navegador no puede reescribir a voluntad.

   VENTANA DESLIZANTE, en memoria. El servicio es uno solo y de un proceso, así
   que una tabla en memoria es proporcionada: no añade una dependencia nueva ni
   una escritura a la base por cada petición (que sería pagar con latencia la
   protección del saldo). Si algún día hay varias réplicas, esto se muda a la
   base — y hasta entonces el comentario evita que alguien lo crea distribuido.

   FALLA CERRADO: si no hay clave con la que contar, se usa "sin-clave" y se
   cuenta igual. Nunca "no sé quién eres, entonces pasa".
   ============================================================================ */

/* Reglas por ámbito. Los números salen del uso REAL medido, no de un número
   redondo: el lote procesa una línea por llamada, secuencialmente, y cada una
   tarda ~2-4 s -> como mucho ~30 llamadas por minuto. 90/min deja tres veces
   ese margen (dos pestañas y un pico) y sigue cortando un bucle disparado, que
   haría cientos por minuto. */
const REGLAS = {
  asistente: { ventanaMs: 60000, tope: 90, que: "llamadas a la IA" },
  /* El login es lo contrario: pocos intentos, ventana larga. El número se calibró
     con un riesgo OPERATIVO real que la prueba en vivo destapó: toda la ferretería
     sale por UNA sola IP, así que un tope bajo significa que una persona que se
     equivoque tecleando deja al NEGOCIO ENTERO sin entrar durante 15 minutos.
     20 intentos por 15 minutos son ~1.900 al día: inútiles para adivinar una
     contraseña que no sea trivial, y suficientes para que varias personas del
     mostrador se equivoquen sin bloquear a los demás. Un límite que en la práctica
     apaga el negocio se acaba desactivando, y entonces no protege nada. */
  login: { ventanaMs: 900000, tope: 20, que: "intentos de contraseña" },
  /* Escrituras de datos: generosas (una importación escribe muchas), pero no
     infinitas. */
  escritura: { ventanaMs: 60000, tope: 600, que: "escrituras" },
};

/* clave -> array de marcas de tiempo (ms). Se poda al consultar, así que no
   crece sin control aunque nadie limpie. */
const registros = new Map();

/* Se limpia lo que ya no cuenta para ninguna ventana, cada tanto, para que un
   pico de sesiones distintas no deje memoria ocupada para siempre. */
let ultimaPurga = 0;
function purgar(ahora) {
  if (ahora - ultimaPurga < 300000) return;   // como mucho cada 5 min
  ultimaPurga = ahora;
  const masLarga = Math.max(...Object.values(REGLAS).map((r) => r.ventanaMs));
  for (const [k, marcas] of registros) {
    const vivas = marcas.filter((t) => ahora - t < masLarga);
    if (vivas.length) registros.set(k, vivas); else registros.delete(k);
  }
}

/* ----------------------------------------------------------------------------
   consultar(ambito, clave, ahora) -> { permitido, restantes, esperaSegundos }
   Función PURA respecto al reloj (el tiempo entra por parámetro) para poder
   probar la frontera de la ventana sin esperar un minuto real.
---------------------------------------------------------------------------- */
function consultar(ambito, clave, ahora) {
  const regla = REGLAS[ambito];
  if (!regla) return { permitido: true, restantes: Infinity, esperaSegundos: 0 };
  const t = typeof ahora === "number" ? ahora : Date.now();
  purgar(t);

  const k = ambito + "|" + (clave || "sin-clave");
  const previas = (registros.get(k) || []).filter((x) => t - x < regla.ventanaMs);

  if (previas.length >= regla.tope) {
    /* Cuánto falta para que la más antigua salga de la ventana: se devuelve para
       poder responder un Retry-After honesto en vez de "prueba luego". */
    const masAntigua = Math.min(...previas);
    const esperaSegundos = Math.max(1, Math.ceil((regla.ventanaMs - (t - masAntigua)) / 1000));
    registros.set(k, previas);   // se guarda la poda, no el intento rechazado
    return { permitido: false, restantes: 0, esperaSegundos, tope: regla.tope, que: regla.que };
  }

  previas.push(t);
  registros.set(k, previas);
  return { permitido: true, restantes: regla.tope - previas.length, esperaSegundos: 0, tope: regla.tope, que: regla.que };
}

/* Un intento que resultó legítimo puede devolverse (el login correcto no debe
   gastar cuota de fuerza bruta). Quita la marca más reciente de esa clave. */
function devolver(ambito, clave, ahora) {
  const k = ambito + "|" + (clave || "sin-clave");
  const marcas = registros.get(k);
  if (!marcas || !marcas.length) return;
  marcas.pop();
  if (marcas.length) registros.set(k, marcas); else registros.delete(k);
}

/* Identidad con la que se cuenta. NUNCA algo que el cliente pueda cambiar a
   voluntad (ni `empresa`, ni un encabezado suyo): la sesión firmada, y si no
   hay, la IP. */
function claveDe(req) {
  const s = req && req.session;
  if (s && s.authed && s.desde) return "ses:" + s.desde;      // estable por sesión
  const ip = (req && (req.ip || (req.connection && req.connection.remoteAddress))) || "";
  return "ip:" + String(ip);
}

/* Middleware. `ambito` elige la regla; el mensaje es en español y dice qué
   pasó, cuánto esperar y por qué existe el límite — no "429". */
function limitar(ambito) {
  return function (req, res, next) {
    const r = consultar(ambito, claveDe(req));
    if (r.permitido) {
      res.setHeader("X-Limite-Restantes", String(r.restantes));
      return next();
    }
    res.setHeader("Retry-After", String(r.esperaSegundos));
    return res.status(429).json({
      error: {
        /* Redacción SIN concordancia de género a propósito: `que` cambia por
           ámbito ("intentos de contraseña", "llamadas a la IA", "escrituras") y
           un "Demasiadas intentos" es exactamente el descuido que no se admite
           en los mensajes. "Se superó el límite de N …" funciona con todos. */
        message: "Se superó el límite de " + r.tope + " " + r.que + " en poco tiempo. "
          + "Espera " + r.esperaSegundos + " segundo(s) y reintenta. "
          + "Este límite existe para que un error o un bucle no consuma el saldo de la cuenta.",
      },
      limite: { ambito, tope: r.tope, esperaSegundos: r.esperaSegundos },
    });
  };
}

/* Para el endpoint de salud: cuántas claves se están vigilando ahora mismo.
   No expone las claves (son identificadores de sesión), solo el tamaño. */
function estado() {
  return { clavesVigiladas: registros.size, reglas: REGLAS };
}

module.exports = { limitar, consultar, devolver, claveDe, estado, REGLAS };
