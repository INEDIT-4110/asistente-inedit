const express = require("express");
const { registrarUso } = require("../db");
const { elegirModelo } = require("../modelos");
const { anotarLlamadaIA } = require("./salud");
const { estadoTecho } = require("../techo");

const router = express.Router();

/* La URL es fija en producción. Se permite sobrescribirla SOLO por variable de
   entorno para poder probar el enrutado (qué modelo sale con cada perfil, qué
   queda registrado en uso_ia) sin gastar tokens reales. Si la variable no está
   —el caso normal, incluido Railway— apunta a Anthropic y nada cambia. */
const ANTHROPIC_URL = process.env.ANTHROPIC_URL || "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const MAX_TOKENS = 2000;

/* ============================================================================
   PROXY DE LA CLAVE DE ANTHROPIC. El navegador NUNCA ve ANTHROPIC_API_KEY.
   ----------------------------------------------------------------------------
   · Modelo según 'mode': interactivo -> ANTHROPIC_MODEL (Sonnet 5),
     lote -> ANTHROPIC_MODEL_LOTE (Haiku 4.5). Sin 'mode' -> interactivo.
   · CACHÉ DE PROMPTS: el system va en dos bloques; el estático (las REGLAS) se
     marca con cache_control ephemeral. Lo dinámico va después del punto de
     caché. Es GA: no requiere cabecera beta.
   · COSTO (ítems 4-5): Sonnet 5 corre por defecto en effort ALTO y con
     pensamiento adaptativo ACTIVO — para extraer un JSON de un producto eso es
     gasto puro. Aquí se baja a effort BAJO y se apaga el pensamiento, con
     ESCALADO: si el cliente no pudo validar la respuesta, reintenta enviando
     'escalar' y entonces se sube a effort MEDIO. Barato de normal, potente
     cuando el producto difícil lo pide.
   · CONSUMO: cada llamada registra tokens (entrada/salida/caché) con negocio y
     modo, para medir con números si el ajuste de costo funcionó.
   · TECHO DIARIO (Fase 2b): antes de llamar a la IA se comprueba cuánto lleva
     gastado hoy la empresa. Pasado el techo del plan -> 429 SIN llamar (el
     objetivo es no pagar la llamada que se va a rechazar).
   ============================================================================ */

/* ----------------------------------------------------------------------------
   DÓNDE SE PUEDE LIMITAR DE VERDAD — para no confundir un corte con una guarda.

   El cliente NO envía el lote: envía UNA LÍNEA POR LLAMADA. De ahí que:

   · `lote_max` (líneas por lote) sea SOLO del navegador. El servidor nunca ve
     "este lote trae 900 líneas", ve 900 peticiones sueltas. Pedirle al cliente
     que declare el tamaño del lote sería volver a confiar en el cliente, así
     que el corte de `App.jsx` es EXPERIENCIA DE USUARIO, no una protección de
     gasto. Nadie debe leerlo como tal.

   · `techo_diario` sí sea una guarda real: cuenta HECHOS ya ocurridos (filas de
     `uso_ia`), no promesas. Es lo único aquí que efectivamente corta.
---------------------------------------------------------------------------- */

/* No todos los modelos aceptan 'effort'. En Haiku 4.5 (el del lote) enviarlo
   devuelve 400 y rompería la importación de listas entera. Ante un modelo
   desconocido se OMITE: omitir es inofensivo, enviarlo de más es un fallo duro. */
function soportaEsfuerzo(modelo) {
  const m = String(modelo || "").toLowerCase();
  if (m.includes("haiku")) return false;
  return /opus-4-[5-9]|sonnet-5|sonnet-4-6|fable-5|mythos-5/.test(m);
}

/* Apagar el pensamiento: aceptado en Sonnet 5 / Opus 4.x, pero en Fable/Mythos
   el pensamiento es siempre activo y {type:"disabled"} devuelve 400. */
function soportaApagarPensamiento(modelo) {
  const m = String(modelo || "").toLowerCase();
  if (m.includes("fable") || m.includes("mythos")) return false;
  return soportaEsfuerzo(m);
}

router.post("/", async (req, res) => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: { message: "Falta ANTHROPIC_API_KEY en el servidor." } });
  }

  const { systemStatic, systemDynamic, messages, mode, escalar, perfil, negocio, empresa } = req.body || {};
  if (!Array.isArray(messages)) {
    return res.status(400).json({ error: { message: "Faltan los mensajes." } });
  }

  /* ⚠ IDENTIDAD DE EMPRESA AFIRMADA POR EL CLIENTE.
     Con el login de Fase 1 (una contraseña de equipo) la sesión no guarda
     empresa, así que aquí se confía en el `empresa` que manda el navegador.
     Quien edite la petición puede declararse otra empresa y usar su techo.

     Se acepta porque esto limita COSTO, no acceso: quien ya tiene la
     contraseña compartida puede gastar de todos modos, y el techo sigue
     frenando el caso que de verdad ocurre —el bucle disparado, el archivo
     subido dos veces, la pestaña olvidada procesando—. Lo que NO se acepta es
     que el cliente declare su PLAN: eso se lee de la base (ver techo.js).

     Se cierra cuando exista req.session.user.empresa.
     Ver docs/registros/Pendientes_Login_Empresa_Fase2.md */
  const techo = await estadoTecho(empresa);
  if (techo.ok && techo.excedido) {
    return res.status(429).json({
      error: { message: "Se alcanzó el límite de " + techo.techo + " productos por día del plan " + techo.plan + ". Vuelve mañana o cambia de plan." },
      techo: { usadas: techo.usadas, techo: techo.techo, plan: techo.plan },
    });
  }
  /* FALLA ABIERTO EN LA MEDICIÓN, a propósito, y con la asimetría escrita:
     el PLAN falla cerrado (desconocido -> Básico) pero el CONTEO falla abierto
     (si la base está despertando, se deja pasar y se avisa en el log). Negarle
     el producto a todo el mundo porque el contador está dormido es peor que el
     pequeño sobrepaso que esto permite: es una guarda de costo, no un control
     de acceso. Que nadie lo "arregle" a 500 sin entender esta frase. */

  /* MODO DE TRABAJO (Fase 7B): el `perfil` que eligió la persona decide modelo y
     esfuerzo en lo INTERACTIVO; el lote sigue en el modelo barato pase lo que
     pase (ver server/modelos.js). La decisión es pura y está probada aparte:
     un selector que no cambiara el modelo sería peor que no tenerlo. */
  const eleccion = elegirModelo({ mode, perfil, escalar, env: process.env });
  const esLote = eleccion.esLote;
  const modelo = eleccion.modelo;

  const system = [];
  if (systemStatic) {
    system.push({ type: "text", text: String(systemStatic), cache_control: { type: "ephemeral" } });
  }
  if (systemDynamic) {
    system.push({ type: "text", text: String(systemDynamic) });
  }

  const cuerpo = { model: modelo, max_tokens: MAX_TOKENS, system, messages };

  // El esfuerzo sale de la MISMA decisión que el modelo (perfil + escalado),
  // para que no puedan divergir: antes eran dos ternarios independientes.
  const nivel = eleccion.esfuerzo;
  if (soportaEsfuerzo(modelo)) cuerpo.output_config = { effort: nivel };
  if (soportaApagarPensamiento(modelo)) cuerpo.thinking = { type: "disabled" };

  try {
    const r = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
      },
      body: JSON.stringify(cuerpo),
    });
    const data = await r.json().catch(() => ({}));

    // Registro de consumo: nunca debe tumbar la llamada del usuario.
    if (r.ok && data && data.usage) {
      registrarUso({
        negocio: negocio || "(sin negocio)",
        // La empresa se graba TAL CUAL era en esta llamada y no se reescribe
        // nunca: es lo que hace que mover un negocio de empresa no arrastre su
        // consumo pasado. Ver contarUsoHoy() en db.js.
        empresa: empresa || null,
        modo: esLote ? "lote" : "interactivo",
        modelo,
        escalado: !!escalar,
        entrada: data.usage.input_tokens || 0,
        salida: data.usage.output_tokens || 0,
        cacheLectura: data.usage.cache_read_input_tokens || 0,
        cacheEscritura: data.usage.cache_creation_input_tokens || 0,
      }).catch(() => {});
    }

    /* Se anota si la llamada salio bien o mal: uso_ia solo guarda los exitos
       (es la base del techo), asi que sin esto los fallos no dejan rastro. */
    anotarLlamadaIA(!r.ok);
    return res.status(r.status).json(data);
  } catch (e) {
    return res.status(502).json({ error: { message: "No se pudo contactar con la IA. Inténtalo de nuevo." } });
  }
});

module.exports = router;
