const express = require("express");
const { consultar, esTransitorio, fusionar } = require("../db");

const router = express.Router();

/* Almacén clave-valor sobre Postgres (JSONB). Rutas protegidas por sesión
   (se monta detrás de requireSession en index.js). Espeja la interfaz que
   usaba window.storage en el artefacto. */

// GET /api/kv?key=...    -> { value: <json | null> }
// GET /api/kv?prefix=... -> { keys: [...] }
router.get("/", async (req, res) => {
  try {
    const { key, prefix } = req.query;
    if (typeof key === "string") {
      const { rows } = await consultar("SELECT v FROM kv WHERE k = $1", [key]);
      return res.json({ value: rows.length ? rows[0].v : null });
    }
    if (typeof prefix === "string") {
      const { rows } = await consultar(
        "SELECT k FROM kv WHERE k LIKE $1 ORDER BY k",
        [prefix + "%"]
      );
      return res.json({ keys: rows.map((r) => r.k) });
    }
    return res.status(400).json({ error: "Indica 'key' o 'prefix'." });
  } catch (e) {
    if (esTransitorio(e)) return res.status(503).json({ error: "La base de datos está despertando. Reintenta en unos segundos." });
    return res.status(500).json({ error: "Error de almacenamiento." });
  }
});

// POST /api/kv  { key, value }
router.post("/", async (req, res) => {
  try {
    const { key, value } = req.body || {};
    if (typeof key !== "string" || !key) return res.status(400).json({ error: "Falta 'key'." });
    if (value === undefined) return res.status(400).json({ error: "Falta 'value'." });
    // El cliente envía value como string JSON válido; se guarda como JSONB.
    const jsonText = typeof value === "string" ? value : JSON.stringify(value);
    await consultar(
      `INSERT INTO kv (k, v, updated_at) VALUES ($1, $2::jsonb, now())
       ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, updated_at = now()`,
      [key, jsonText]
    );
    return res.json({ ok: true });
  } catch (e) {
    if (esTransitorio(e)) return res.status(503).json({ error: "La base de datos está despertando. Tu cambio no se guardó; reintenta en unos segundos." });
    return res.status(500).json({ error: "No se pudo guardar." });
  }
});

/* POST /api/kv/merge  { key, value }
   COMBINA el objeto recibido con el que ya existe, en una sola operación
   atómica de Postgres, en vez de reemplazarlo. Pensado para el aprendizaje del
   negocio (diccionario y sinónimos): con varias pestañas o varias personas
   guardando a la vez, nadie borra lo que aprendió el otro.
   Devuelve el objeto YA combinado, para que el cliente refresque su estado con
   la verdad del servidor y no con su copia local. */
router.post("/merge", async (req, res) => {
  try {
    const { key, value } = req.body || {};
    if (typeof key !== "string" || !key) return res.status(400).json({ error: "Falta 'key'." });
    if (value === undefined) return res.status(400).json({ error: "Falta 'value'." });
    const jsonText = typeof value === "string" ? value : JSON.stringify(value);
    // Debe ser un OBJETO: combinar solo tiene sentido sobre pares clave-valor.
    let parsed;
    try { parsed = JSON.parse(jsonText); } catch (_) { return res.status(400).json({ error: "'value' no es JSON válido." }); }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return res.status(400).json({ error: "Para combinar, 'value' debe ser un objeto." });
    }
    const { rows } = await fusionar(key, jsonText);
    return res.json({ ok: true, value: rows.length ? rows[0].v : parsed });
  } catch (e) {
    if (esTransitorio(e)) return res.status(503).json({ error: "La base de datos está despertando. Reintenta en unos segundos." });
    return res.status(500).json({ error: "No se pudo combinar." });
  }
});

// DELETE /api/kv?key=...
router.delete("/", async (req, res) => {
  try {
    const { key } = req.query;
    if (typeof key !== "string" || !key) return res.status(400).json({ error: "Falta 'key'." });
    await consultar("DELETE FROM kv WHERE k = $1", [key]);
    return res.json({ ok: true });
  } catch (e) {
    if (esTransitorio(e)) return res.status(503).json({ error: "La base de datos está despertando. Reintenta en unos segundos." });
    return res.status(500).json({ error: "No se pudo eliminar." });
  }
});

module.exports = router;
