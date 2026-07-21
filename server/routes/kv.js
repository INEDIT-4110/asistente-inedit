const express = require("express");
const { consultar, esTransitorio, fusionar } = require("../db");
const { prefijoPermitido } = require("./auth");

const router = express.Router();

/* En LIKE, `%` y `_` son comodines: un prefijo `%` casaría con TODA la tabla
   (con full=1, eso sería volcar la base entera en una respuesta) y un `_` casa
   cualquier carácter. Los prefijos vienen del cliente, así que se escapan
   siempre. La barra invertida es el escape por defecto de Postgres; se declara
   explícito para no depender de la configuración del servidor. */
function escaparLike(s) {
  return String(s).replace(/([\\%_])/g, "\\$1");
}

/* Respuesta común cuando el prefijo no está permitido (hoy solo si viene vacío;
   en la Fase 2, cuando no pertenezca a la empresa de la sesión). */
function rechazarPrefijo(res) {
  return res.status(403).json({ error: "Prefijo no permitido para esta sesión." });
}

/* Almacén clave-valor sobre Postgres (JSONB). Rutas protegidas por sesión
   (se monta detrás de requireSession en index.js). Espeja la interfaz que
   usaba window.storage en el artefacto. */

// GET /api/kv?key=...           -> { value: <json | null> }
// GET /api/kv?prefix=...        -> { keys: [...] }
// GET /api/kv?prefix=...&full=1 -> { items: [{ k, v }] }   (lectura masiva)
router.get("/", async (req, res) => {
  try {
    const { key, prefix, full } = req.query;
    if (typeof key === "string") {
      const { rows } = await consultar("SELECT v FROM kv WHERE k = $1", [key]);
      return res.json({ value: rows.length ? rows[0].v : null });
    }
    if (typeof prefix === "string") {
      if (!prefijoPermitido(req, prefix)) return rechazarPrefijo(res);
      const patron = escaparLike(prefix) + "%";
      /* full=1 trae claves Y valores en UNA consulta. Sin esto el cliente
         listaba las claves y luego pedía cada valor por separado: 1.001
         peticiones para 1.000 productos. */
      if (full === "1" || full === "true") {
        const { rows } = await consultar(
          "SELECT k, v FROM kv WHERE k LIKE $1 ESCAPE '\\' ORDER BY k",
          [patron]
        );
        return res.json({ items: rows.map((r) => ({ k: r.k, v: r.v })) });
      }
      const { rows } = await consultar(
        "SELECT k FROM kv WHERE k LIKE $1 ESCAPE '\\' ORDER BY k",
        [patron]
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

/* POST /api/kv/count  { prefixes: [...] } -> { counts: { prefijo: n } }
   Cuenta varios prefijos en UNA sola consulta. Antes, para saber cuántos
   productos tiene cada negocio, el cliente pedía la lista completa de claves de
   cada uno y hacía .length: N peticiones trayendo miles de claves por la red
   para acabar leyendo un número.
   La consulta es genérica a propósito: el servidor NO aprende la estructura de
   las claves (cat:{negocio}:prod:). Si mañana cambia el esquema de nombres,
   esto sigue sirviendo. */
router.post("/count", async (req, res) => {
  try {
    const { prefixes } = req.body || {};
    if (!Array.isArray(prefixes)) return res.status(400).json({ error: "Falta 'prefixes' (lista)." });
    if (!prefixes.length) return res.json({ counts: {} });
    if (prefixes.length > 200) return res.status(400).json({ error: "Demasiados prefijos en una sola consulta." });
    for (const p of prefixes) {
      if (!prefijoPermitido(req, p)) return rechazarPrefijo(res);
    }
    // Se manda el prefijo original como etiqueta y el escapado como patrón.
    const etiquetas = prefixes.map(String);
    const patrones = etiquetas.map((p) => escaparLike(p) + "%");
    const { rows } = await consultar(
      `SELECT t.etiqueta, count(kv.k)::int AS n
         FROM unnest($1::text[], $2::text[]) AS t(etiqueta, patron)
         LEFT JOIN kv ON kv.k LIKE t.patron ESCAPE '\\'
        GROUP BY t.etiqueta`,
      [etiquetas, patrones]
    );
    const counts = {};
    for (const p of etiquetas) counts[p] = 0;
    for (const r of rows) counts[r.etiqueta] = r.n;
    return res.json({ counts });
  } catch (e) {
    if (esTransitorio(e)) return res.status(503).json({ error: "La base de datos está despertando. Reintenta en unos segundos." });
    return res.status(500).json({ error: "No se pudo contar." });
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
