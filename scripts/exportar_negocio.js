#!/usr/bin/env node
/* ============================================================================
   EXPORTAR UN NEGOCIO — para llevar datos de una base a otra.
   ----------------------------------------------------------------------------
   POR QUÉ EXISTE: la base local de desarrollo y la de Railway son DOS BASES
   DISTINTAS. Fusionar `dev` a `main` despliega el CÓDIGO, no los datos: un
   catálogo cargado en local no aparece en producción. Sin esta pieza, el trabajo
   de estandarizar 728 productos habría que repetirlo —y volverlo a pagar— contra
   la base desplegada.

   QUÉ EXPORTA (todo lo que define un negocio, nada más):
     cat:{negocio}:prod:*   los productos
     precio:{negocio}:*     sus precios
     learn:{negocio}:*      el aprendizaje (abreviaturas y sinónimos)
     config:categorias:{n}  el vocabulario APROBADO por el dueño
     config:precio:{n}      los parámetros de precio
   NO exporta el estado del lote (`lote:`) ni la papelera (`trash:`): son de
   trabajo en curso, no del catálogo, y arrastrarlos a producción resucitaría
   una sesión a medias.

   USO:
     node scripts/exportar_negocio.js <negocio> [archivo.json]
   Lee DATABASE_URL del entorno (o de .env por dotenv).
   ============================================================================ */
require("dotenv").config();
const fs = require("fs");
const { Pool } = require("pg");

const negocio = process.argv[2];
const salida = process.argv[3] || ("export_" + (negocio || "negocio") + ".json");

if (!negocio) {
  console.error("Falta el negocio. Uso: node scripts/exportar_negocio.js <negocio> [archivo.json]");
  process.exit(1);
}

const cs = process.env.DATABASE_URL;
if (!cs) { console.error("Falta DATABASE_URL."); process.exit(1); }
const interno = /railway\.internal|localhost|127\.0\.0\.1|\[::1\]/i.test(cs);
const pool = new Pool({ connectionString: cs, ssl: interno ? false : { rejectUnauthorized: false }, max: 3 });

/* Los prefijos que definen el negocio, en el orden en que se deben ESCRIBIR al
   importar: primero el vocabulario aprobado (si no, la compuerta retendría los
   productos), luego el aprendizaje, luego los productos y sus precios. */
function patrones(n) {
  return [
    { nombre: "vocabulario aprobado", like: "config:categorias:" + n },
    { nombre: "parámetros de precio", like: "config:precio:" + n },
    { nombre: "aprendizaje", like: "learn:" + n + ":%" },
    { nombre: "productos", like: "cat:" + n + ":prod:%" },
    { nombre: "precios", like: "precio:" + n + ":%" },
  ];
}

(async () => {
  const bloques = [];
  let total = 0;
  for (const p of patrones(negocio)) {
    const { rows } = await pool.query("SELECT k, v FROM kv WHERE k LIKE $1 ORDER BY k", [p.like]);
    bloques.push({ nombre: p.nombre, claves: rows.map((r) => ({ k: r.k, v: r.v })) });
    total += rows.length;
    console.log("  " + String(rows.length).padStart(5) + "  " + p.nombre);
  }
  const doc = {
    formato: "inedit-export-v1",
    negocio,
    exportado: new Date().toISOString(),
    origen: (cs.match(/@([^/]+)/) || ["", "?"])[1],
    total,
    bloques,
  };
  fs.writeFileSync(salida, JSON.stringify(doc, null, 1));
  console.log("\n" + total + " claves -> " + salida);
  console.log("Para llevarlo a la app desplegada:  node scripts/importar_negocio.js " + salida + " https://<tu-app> <contraseña>");
  await pool.end();
})().catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
