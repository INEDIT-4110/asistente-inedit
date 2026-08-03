#!/usr/bin/env node
/* ============================================================================
   IMPORTAR UN NEGOCIO EN LA APP DESPLEGADA.
   ----------------------------------------------------------------------------
   Escribe por la API de la app (`/api/kv`), NO conectándose a Postgres. Dos
   razones, y las dos importan:
     · La base de Railway solo escucha en su red interna: desde fuera no se
       alcanza. La app sí es alcanzable por HTTPS, y ella habla con su base.
     · Escribir por la API pasa por la sesión y por las mismas validaciones que
       usa el asistente; escribir por SQL directo se las saltaría.

   ORDEN DE ESCRITURA (no es casual): primero el vocabulario aprobado, luego el
   aprendizaje, después los productos y sus precios. Si los productos entraran
   antes que el vocabulario, la compuerta de categorías los retendría.

   IDEMPOTENTE: `/api/kv` hace upsert por clave, así que repetir la importación
   no duplica nada. Se puede reintentar sin miedo si se corta a mitad.

   USO:
     node scripts/importar_negocio.js <archivo.json> <url-app> <contraseña>
   ============================================================================ */
const fs = require("fs");

const [archivo, urlApp, password] = process.argv.slice(2);
if (!archivo || !urlApp || !password) {
  console.error("Uso: node scripts/importar_negocio.js <archivo.json> <url-app> <contraseña>");
  process.exit(1);
}

const base = String(urlApp).replace(/\/+$/, "");

(async () => {
  const doc = JSON.parse(fs.readFileSync(archivo, "utf8"));
  if (doc.formato !== "inedit-export-v1") { console.error("Formato no reconocido:", doc.formato); process.exit(1); }
  console.log("Negocio: " + doc.negocio + " · " + doc.total + " claves · exportado " + doc.exportado);
  console.log("Destino: " + base + "\n");

  const r = await fetch(base + "/api/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }),
  });
  if (!r.ok) { console.error("Login falló (" + r.status + "). ¿Contraseña correcta?"); process.exit(1); }
  const cookie = (r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get("set-cookie")])
    .filter(Boolean).map((c) => c.split(";")[0]).join("; ");

  let ok = 0, fallos = [];
  for (const bloque of doc.bloques) {
    process.stdout.write("  " + bloque.nombre + " (" + bloque.claves.length + ")… ");
    for (const { k, v } of bloque.claves) {
      /* El valor va como TEXTO json, que es lo que espera /api/kv. */
      const cuerpo = JSON.stringify({ key: k, value: typeof v === "string" ? v : JSON.stringify(v) });
      let intento = 0, hecho = false;
      while (intento < 3 && !hecho) {
        intento++;
        try {
          const res = await fetch(base + "/api/kv", { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: cuerpo });
          if (res.ok) { hecho = true; ok++; break; }
          /* 503 = base despertando (Railway la duerme). Merece reintento; un
             400 no, porque volvería a fallar igual. */
          if (res.status !== 503) break;
          await new Promise((s) => setTimeout(s, 1500 * intento));
        } catch (e) { await new Promise((s) => setTimeout(s, 1500 * intento)); }
      }
      if (!hecho) fallos.push(k);
    }
    console.log("listo");
  }
  console.log("\nEscritas " + ok + " de " + doc.total + " claves.");
  if (fallos.length) {
    console.log("NO se escribieron " + fallos.length + ":");
    fallos.slice(0, 10).forEach((k) => console.log("   " + k));
    console.log("Reintenta el mismo comando: la escritura es idempotente y solo faltarán estas.");
    process.exit(1);
  }
  console.log("Importación completa. Abre la app y verifica el catálogo del negocio.");
})().catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
