const express = require("express");
const { consultar, esTransitorio, fusionar, reclamar, renovar, liberar, ajustarInventario, fijarInventario } = require("../db");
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

/* ---------------------------------------------------------------------------
   UN 500 NO PUEDE SER MUDO.
   Los `catch` devolvían «No se pudo guardar.» sin dejar rastro de POR QUÉ. Al
   importar 728 productos, el guardado del progreso empezó a fallar y ni el
   navegador ni el servidor decían nada: hizo falta montar un receptor aparte
   para descubrir que Postgres respondía 22P05 (un carácter sin equivalente en
   la codificación de la base). Con esta línea, ese diagnóstico está en el
   registro del servidor desde el primer fallo.
   Se registra el CÓDIGO, el mensaje y la clave — nunca el valor: el contenido
   es dato del negocio y no tiene por qué acabar en un log.
--------------------------------------------------------------------------- */
function fallo(res, e, donde, mensaje, clave) {
  console.error("[INEDIT] " + donde + " falló"
    + (clave ? " (clave " + clave + ")" : "")
    + ": " + (e && e.code ? e.code + " " : "") + (e && e.message ? e.message : e));
  return res.status(500).json({ error: mensaje });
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
    return fallo(res, e, "lectura de kv", "Error de almacenamiento.", req.query && (req.query.key || req.query.prefix));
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
    return fallo(res, e, "escritura de kv", "No se pudo guardar.", req.body && req.body.key);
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
    return fallo(res, e, "combinacion de kv", "No se pudo combinar.", req.body && req.body.key);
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
    return fallo(res, e, "conteo por prefijos", "No se pudo contar.");
  }
});

/* ============================================================================
   RECLAMO DEL LOTE (Fase 2b-resistencia)
   ----------------------------------------------------------------------------
   El resultado se distingue por CÓDIGO DE ESTADO, no por un campo dentro de un
   200: ganar es 200, perder es 409. Así "¿quién se quedó el lote?" se responde
   contando códigos y no interpretando cuerpos — que es lo que hace que la
   prueba de concurrencia sea inequívoca en vez de una lectura de buena fe.

   ⚠ AQUÍ SE FALLA CERRADO, al revés que en el techo diario. Si la base no
   responde se devuelve 503 y NADIE obtiene el reclamo. Conceder un reclamo que
   no se pudo escribir es justo lo que permitiría que dos pestañas se creyeran
   dueñas del mismo lote. El techo protege dinero y puede permitirse un
   sobrepaso; esto protege integridad y no puede. Ver el comentario largo de
   `reclamar()` en db.js antes de tocar cualquiera de los dos.
   ============================================================================ */
const TTL_MIN_MS = 5000;
const TTL_MAX_MS = 300000;

function ttlValido(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  // Se acota por arriba a propósito: un cliente que pidiera un TTL de un año
  // dejaría el lote bloqueado hasta entonces si su pestaña muriera.
  return Math.min(TTL_MAX_MS, Math.max(TTL_MIN_MS, Math.round(n)));
}

function datosDelReclamo(valor) {
  const expira = valor && Number(valor.expira);
  return {
    duenio: (valor && valor.duenio) || null,
    expira: Number.isFinite(expira) ? expira : null,
    segundosRestantes: Number.isFinite(expira) ? Math.max(0, Math.ceil((expira - Date.now()) / 1000)) : null,
  };
}

// POST /api/kv/reclamar  { key, duenio, ttlMs }  -> 200 (ganado) | 409 (de otro)
router.post("/reclamar", async (req, res) => {
  try {
    const { key, duenio, ttlMs } = req.body || {};
    if (typeof key !== "string" || !key) return res.status(400).json({ error: "Falta 'key'." });
    if (typeof duenio !== "string" || !duenio) return res.status(400).json({ error: "Falta 'duenio'." });
    const ttl = ttlValido(ttlMs);
    if (ttl === null) return res.status(400).json({ error: "'ttlMs' debe ser un número." });
    const r = await reclamar(key, duenio, ttl);
    if (r.ganado) return res.json({ ganado: true, ...datosDelReclamo(r.valor) });
    return res.status(409).json({ ganado: false, ...datosDelReclamo(r.valor) });
  } catch (e) {
    if (esTransitorio(e)) return res.status(503).json({ error: "La base de datos está despertando. No se pudo reservar el lote; reintenta en unos segundos." });
    return fallo(res, e, "reserva del lote", "No se pudo reservar el lote.", req.body && req.body.key);
  }
});

// POST /api/kv/renovar  { key, duenio, ttlMs }  -> 200 | 409 (ya no es tuyo)
router.post("/renovar", async (req, res) => {
  try {
    const { key, duenio, ttlMs } = req.body || {};
    if (typeof key !== "string" || !key) return res.status(400).json({ error: "Falta 'key'." });
    if (typeof duenio !== "string" || !duenio) return res.status(400).json({ error: "Falta 'duenio'." });
    const ttl = ttlValido(ttlMs);
    if (ttl === null) return res.status(400).json({ error: "'ttlMs' debe ser un número." });
    const r = await renovar(key, duenio, ttl);
    if (r.renovado) return res.json({ renovado: true, ...datosDelReclamo(r.valor) });
    return res.status(409).json({ renovado: false });
  } catch (e) {
    if (esTransitorio(e)) return res.status(503).json({ error: "No se pudo renovar la reserva." });
    return fallo(res, e, "renovacion de la reserva", "No se pudo renovar la reserva.", req.body && req.body.key);
  }
});

// POST /api/kv/liberar  { key, duenio }
router.post("/liberar", async (req, res) => {
  try {
    const { key, duenio } = req.body || {};
    if (typeof key !== "string" || !key) return res.status(400).json({ error: "Falta 'key'." });
    if (typeof duenio !== "string" || !duenio) return res.status(400).json({ error: "Falta 'duenio'." });
    const r = await liberar(key, duenio);
    return res.json({ liberado: r.liberado });
  } catch (e) {
    if (esTransitorio(e)) return res.status(503).json({ error: "No se pudo liberar la reserva." });
    return fallo(res, e, "liberacion de la reserva", "No se pudo liberar la reserva.", req.body && req.body.key);
  }
});

/* POST /api/kv/inventario  { key, delta }  -> ajuste atómico (venta/reposición)
                            { key, set }    -> fijar absoluto (conteo inicial/corrección)
   Ambos clampan a 0 en el servidor (ver ajustarInventario/fijarInventario).
   Devuelve { anterior, nuevo } para que el cliente refresque con la verdad y
   avise si un decremento chocó contra el 0. */
router.post("/inventario", async (req, res) => {
  try {
    const { key, delta, set } = req.body || {};
    if (typeof key !== "string" || !key) return res.status(400).json({ error: "Falta 'key'." });
    let r;
    if (set !== undefined) {
      if (!Number.isFinite(Number(set))) return res.status(400).json({ error: "'set' debe ser un número." });
      r = await fijarInventario(key, Number(set));
    } else if (delta !== undefined) {
      if (!Number.isFinite(Number(delta))) return res.status(400).json({ error: "'delta' debe ser un número." });
      r = await ajustarInventario(key, Number(delta));
    } else {
      return res.status(400).json({ error: "Indica 'delta' (ajuste) o 'set' (fijar)." });
    }
    if (!r.ok) return res.status(404).json({ error: "El producto no existe (quizá se borró en otra pestaña)." });
    return res.json({ ok: true, anterior: r.anterior, nuevo: r.nuevo });
  } catch (e) {
    if (esTransitorio(e)) return res.status(503).json({ error: "La base de datos está despertando. El inventario no cambió; reintenta." });
    return fallo(res, e, "ajuste de inventario", "No se pudo actualizar el inventario.", req.body && req.body.key);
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
    return fallo(res, e, "borrado de kv", "No se pudo eliminar.", req.query && req.query.key);
  }
});

module.exports = router;
