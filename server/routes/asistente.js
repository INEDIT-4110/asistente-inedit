const express = require("express");

const router = express.Router();

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const MAX_TOKENS = 2000;

/* ============================================================================
   PROXY DE LA CLAVE DE ANTHROPIC. El navegador NUNCA ve ANTHROPIC_API_KEY.
   ----------------------------------------------------------------------------
   · Elige el modelo según 'mode':
       interactivo -> ANTHROPIC_MODEL      (Sonnet 5, calidad en lo ambiguo)
       lote        -> ANTHROPIC_MODEL_LOTE (Haiku 4.5, volumen barato)
     Sin 'mode' -> interactivo.
   · CACHÉ DE PROMPTS (la mayor palanca de costo): el system se envía como dos
     bloques. El estático (las REGLAS, ~4.700 tokens) se marca con
     cache_control ephemeral -> ese prefijo se cachea (lecturas ~10% del precio
     de entrada). Lo dinámico (negocio + referencias inyectadas) va DESPUÉS,
     fuera del punto de caché, porque cambia en cada llamada.
   · El prompt caching es GA: NO requiere cabecera anthropic-beta.
   Se reenvía la respuesta de Anthropic tal cual (sin filtrar): el cliente
   conserva su propio parseo. En error, se pasa el status y el cuerpo.
   ============================================================================ */
router.post("/", async (req, res) => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: { message: "Falta ANTHROPIC_API_KEY en el servidor." } });
  }

  const { systemStatic, systemDynamic, messages, mode } = req.body || {};
  if (!Array.isArray(messages)) {
    return res.status(400).json({ error: { message: "Faltan los mensajes." } });
  }

  const modelo = mode === "lote"
    ? (process.env.ANTHROPIC_MODEL_LOTE || "claude-haiku-4-5")
    : (process.env.ANTHROPIC_MODEL || "claude-sonnet-5");

  // system como array de bloques, con el punto de caché tras las REGLAS.
  const system = [];
  if (systemStatic) {
    system.push({ type: "text", text: String(systemStatic), cache_control: { type: "ephemeral" } });
  }
  if (systemDynamic) {
    system.push({ type: "text", text: String(systemDynamic) });
  }

  try {
    const r = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
      },
      body: JSON.stringify({
        model: modelo,
        max_tokens: MAX_TOKENS,
        system,
        messages,
      }),
    });
    const data = await r.json().catch(() => ({}));
    return res.status(r.status).json(data);
  } catch (e) {
    return res.status(502).json({ error: { message: "No se pudo contactar con la IA. Inténtalo de nuevo." } });
  }
});

module.exports = router;
