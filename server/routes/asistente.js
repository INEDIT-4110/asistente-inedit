const express = require("express");
const { registrarUso } = require("../db");

const router = express.Router();

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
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
   ============================================================================ */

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

  const { systemStatic, systemDynamic, messages, mode, escalar, negocio } = req.body || {};
  if (!Array.isArray(messages)) {
    return res.status(400).json({ error: { message: "Faltan los mensajes." } });
  }

  const esLote = mode === "lote";
  const modelo = esLote
    ? (process.env.ANTHROPIC_MODEL_LOTE || "claude-haiku-4-5")
    : (process.env.ANTHROPIC_MODEL || "claude-sonnet-5");

  const system = [];
  if (systemStatic) {
    system.push({ type: "text", text: String(systemStatic), cache_control: { type: "ephemeral" } });
  }
  if (systemDynamic) {
    system.push({ type: "text", text: String(systemDynamic) });
  }

  const cuerpo = { model: modelo, max_tokens: MAX_TOKENS, system, messages };

  // Escalado: normal = bajo; si el cliente pide 'escalar' (no pudo validar la
  // respuesta anterior), se sube UN escalón antes de rendirse.
  const nivel = escalar ? "medium" : "low";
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
        modo: esLote ? "lote" : "interactivo",
        modelo,
        escalado: !!escalar,
        entrada: data.usage.input_tokens || 0,
        salida: data.usage.output_tokens || 0,
        cacheLectura: data.usage.cache_read_input_tokens || 0,
        cacheEscritura: data.usage.cache_creation_input_tokens || 0,
      }).catch(() => {});
    }

    return res.status(r.status).json(data);
  } catch (e) {
    return res.status(502).json({ error: { message: "No se pudo contactar con la IA. Inténtalo de nuevo." } });
  }
});

module.exports = router;
