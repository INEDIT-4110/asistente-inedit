const express = require("express");
const { pool } = require("../db");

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
      const { rows } = await pool.query("SELECT v FROM kv WHERE k = $1", [key]);
      return res.json({ value: rows.length ? rows[0].v : null });
    }
    if (typeof prefix === "string") {
      const { rows } = await pool.query(
        "SELECT k FROM kv WHERE k LIKE $1 ORDER BY k",
        [prefix + "%"]
      );
      return res.json({ keys: rows.map((r) => r.k) });
    }
    return res.status(400).json({ error: "Indica 'key' o 'prefix'." });
  } catch (e) {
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
    await pool.query(
      `INSERT INTO kv (k, v, updated_at) VALUES ($1, $2::jsonb, now())
       ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, updated_at = now()`,
      [key, jsonText]
    );
    return res.json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: "No se pudo guardar." });
  }
});

// DELETE /api/kv?key=...
router.delete("/", async (req, res) => {
  try {
    const { key } = req.query;
    if (typeof key !== "string" || !key) return res.status(400).json({ error: "Falta 'key'." });
    await pool.query("DELETE FROM kv WHERE k = $1", [key]);
    return res.json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: "No se pudo eliminar." });
  }
});

module.exports = router;
