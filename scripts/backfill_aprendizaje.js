#!/usr/bin/env node
/* ============================================================================
   BACKFILL DEL APRENDIZAJE — de una sola vez, para catálogos ya cargados.
   ----------------------------------------------------------------------------
   POR QUÉ EXISTE: hasta la corrección de hoy, `resolverGrupoCategoria` guardaba
   los productos SIN aprender. Esa es la vía principal de una importación real
   —de los 187 productos de Ferretería INEDIT, 178 entraron aprobando una
   categoría retenida por la compuerta—, así que `learn:{negocio}` se quedó
   vacío: la disciplina «misma palabra, misma abreviatura» (IN-05-05) perdía su
   memoria de una importación a la siguiente.

   El código ya no produce ese hueco. Este script repara lo que YA está escrito.

   NO LLAMA AL MODELO. Es extracción pura de lo que el catálogo ya contiene: la
   referencia de cada producto lleva dentro las abreviaturas que se usaron, y
   `mapaPalabraAbreviatura` / `abreviaturaDeMarca` saben leerlas. Cuesta cero.

   LA REGLA QUE RESPETA (la misma de `abreviaturasFijadas`): solo se aprende una
   palabra que hoy tiene UNA sola abreviatura en uso. Si el catálogo ya usa dos
   para la misma palabra, NO se elige una — elegir sería decidir por el dueño, y
   además fijaría en el aprendizaje una inconsistencia que la auditoría debe
   seguir mostrando. Tampoco se pisa lo que ya estuviera aprendido.

   USO:
     node scripts/backfill_aprendizaje.js <negocio> <url-app> <contraseña> [--aplicar]
   Sin `--aplicar` va EN SECO: dice qué escribiría y no escribe nada.

   Escribe por `/api/kv/merge` —el mismo endpoint atómico que usa la app—, no
   por SQL: así pasa por la sesión y combina en vez de reemplazar, que es lo que
   evita que dos backfills o un backfill y una sesión abierta se pisen.
   ============================================================================ */
const path = require("path");
const { pathToFileURL } = require("url");

const [negocio, urlApp, password, ...resto] = process.argv.slice(2);
const APLICAR = resto.includes("--aplicar");

if (!negocio || !urlApp || !password) {
  console.error("Uso: node scripts/backfill_aprendizaje.js <negocio> <url-app> <contraseña> [--aplicar]");
  process.exit(1);
}
const base = String(urlApp).replace(/\/+$/, "");

(async () => {
  /* Los módulos del cliente son ESM; se cargan por URL de archivo para que esto
     funcione igual en Windows que en Linux. */
  const dir = path.join(__dirname, "..", "client", "src", "lib");
  const { mapaPalabraAbreviatura, abreviaturaDeMarca } =
    await import(pathToFileURL(path.join(dir, "clasificacion.js")).href);

  const r = await fetch(base + "/api/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }),
  });
  if (!r.ok) { console.error("Login falló (" + r.status + "). ¿Contraseña correcta?"); process.exit(1); }
  const cookie = (r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get("set-cookie")])
    .filter(Boolean).map((c) => c.split(";")[0]).join("; ");
  const pedir = async (ruta, opciones) => {
    const res = await fetch(base + ruta, { ...opciones, headers: { "Content-Type": "application/json", Cookie: cookie, ...(opciones || {}).headers } });
    if (!res.ok) throw new Error(ruta + " -> " + res.status);
    return res.json();
  };

  /* ---- 1. El catálogo tal como está escrito ---- */
  const cat = await pedir("/api/kv?full=1&prefix=" + encodeURIComponent("cat:" + negocio + ":prod:"));
  const productos = (cat.items || []).map((x) => (typeof x.v === "string" ? JSON.parse(x.v) : x.v)).filter(Boolean);
  console.log("Negocio: " + negocio + " · " + productos.length + " productos en el catálogo");

  /* ---- 2. Lo que ya estaba aprendido: no se pisa ---- */
  const previo = await pedir("/api/kv?full=1&prefix=" + encodeURIComponent("learn:" + negocio + ":"));
  const yaDict = {}, yaSin = {};
  for (const x of (previo.items || [])) {
    const v = typeof x.v === "string" ? JSON.parse(x.v) : x.v;
    if (x.k.endsWith(":dict")) Object.assign(yaDict, v || {});
    else if (x.k.endsWith(":sin")) Object.assign(yaSin, v || {});
  }
  console.log("Aprendizaje previo: " + Object.keys(yaDict).length + " abreviaturas · " + Object.keys(yaSin).length + " sinónimos\n");

  /* ---- 3. Extraer palabra -> abreviatura de las referencias ya escritas ---- */
  const usos = new Map();   // PALABRA -> Set(abreviaturas vistas)
  const anotar = (palabra, abrev) => {
    const p = String(palabra || "").toUpperCase().trim(), a = String(abrev || "").toUpperCase().trim();
    if (!p || !a) return;
    if (!usos.has(p)) usos.set(p, new Set());
    usos.get(p).add(a);
  };
  for (const prod of productos) {
    for (const { palabra, abrev } of (mapaPalabraAbreviatura(prod) || [])) anotar(palabra, abrev);
    const am = abreviaturaDeMarca(prod);
    if (am && prod.marca) anotar(prod.marca, am);
  }

  const nuevoDict = {}, divergentes = [], yaEstaban = [];
  for (const [palabra, set] of usos) {
    if (palabra.length < 4) continue;                       // igual que abreviaturasFijadas
    if (set.size > 1) { divergentes.push(palabra + " -> " + [...set].join(" / ")); continue; }
    if (yaDict[palabra]) { yaEstaban.push(palabra); continue; }
    nuevoDict[palabra] = [...set][0];
  }

  /* ---- 4. Sinónimos que los productos ya traen anotados ---- */
  const nuevoSin = {};
  for (const prod of productos) {
    for (const s of (Array.isArray(prod.sinonimosDetectados) ? prod.sinonimosDetectados : [])) {
      if (!s || !s.entrada || !s.canonico) continue;
      const e = String(s.entrada).toUpperCase();
      if (!yaSin[e] && !nuevoSin[e]) nuevoSin[e] = String(s.canonico).toUpperCase();
    }
  }

  console.log("Palabras con abreviatura en uso: " + usos.size);
  console.log("  se aprenden (una sola abreviatura, ≥4 letras): " + Object.keys(nuevoDict).length);
  console.log("  ya estaban aprendidas, no se tocan ..........: " + yaEstaban.length);
  console.log("  DIVERGENTES, no se aprenden .................: " + divergentes.length);
  divergentes.slice(0, 12).forEach((d) => console.log("      " + d));
  if (divergentes.length > 12) console.log("      … y " + (divergentes.length - 12) + " más");
  console.log("  sinónimos nuevos ............................: " + Object.keys(nuevoSin).length);

  const muestra = Object.entries(nuevoDict).slice(0, 10).map(([p, a]) => a + " = " + p);
  if (muestra.length) console.log("\n  muestra: " + muestra.join(" · "));

  if (!APLICAR) { console.log("\n(EN SECO: no se escribió nada. Repite con --aplicar)"); return; }

  /* ---- 5. Escribir, combinando. Cada clave por separado y aislada: si una
             falla, la otra ya escrita sigue firme. ---- */
  let ok = 0;
  if (Object.keys(nuevoDict).length) {
    await pedir("/api/kv/merge", { method: "POST", body: JSON.stringify({ key: "learn:" + negocio + ":dict", value: JSON.stringify(nuevoDict) }) });
    ok += Object.keys(nuevoDict).length;
  }
  if (Object.keys(nuevoSin).length) {
    await pedir("/api/kv/merge", { method: "POST", body: JSON.stringify({ key: "learn:" + negocio + ":sin", value: JSON.stringify(nuevoSin) }) });
    ok += Object.keys(nuevoSin).length;
  }
  const despues = await pedir("/api/kv?full=1&prefix=" + encodeURIComponent("learn:" + negocio + ":"));
  const finDict = {}, finSin = {};
  for (const x of (despues.items || [])) {
    const v = typeof x.v === "string" ? JSON.parse(x.v) : x.v;
    if (x.k.endsWith(":dict")) Object.assign(finDict, v || {});
    else if (x.k.endsWith(":sin")) Object.assign(finSin, v || {});
  }
  console.log("\nESCRITAS " + ok + " entradas.");
  console.log("Aprendizaje ahora: " + Object.keys(finDict).length + " abreviaturas · " + Object.keys(finSin).length + " sinónimos");
})().catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
