const { Pool } = require("pg");

/* Pool de Postgres + creación del esquema. Una sola tabla clave-valor (JSONB):
   la clave ya viene namespaced por negocio (cat:{id}:..., learn:{id}:...), así
   que basta una tabla y NO hacen falta migraciones cuando la app evoluciona. */

const connectionString = process.env.DATABASE_URL;

/* SSL automático: la URL interna de Railway (*.railway.internal) y localhost NO
   usan SSL; la URL pública sí. Se puede forzar con DATABASE_SSL=require. */
function decidirSSL(cs) {
  const forzado = (process.env.DATABASE_SSL || "").toLowerCase();
  if (forzado === "require" || forzado === "true" || forzado === "1") return { rejectUnauthorized: false };
  if (forzado === "disable" || forzado === "false" || forzado === "0") return false;
  if (!cs) return false;
  const interno = /railway\.internal|localhost|127\.0\.0\.1|\[::1\]/i.test(cs);
  return interno ? false : { rejectUnauthorized: false };
}

const pool = new Pool({
  connectionString,
  ssl: decidirSSL(connectionString),
});

async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS kv (
      k          TEXT PRIMARY KEY,
      v          JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now()
    );
  `);
  // Índice para list(prefix) con LIKE 'prefijo%'
  await pool.query(`CREATE INDEX IF NOT EXISTS kv_prefix_idx ON kv (k text_pattern_ops);`);
}

module.exports = { pool, initDB };
