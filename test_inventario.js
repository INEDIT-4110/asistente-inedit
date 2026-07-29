/* ============================================================================
   BATERÍA DE INVENTARIO — client/src/lib/inventario.js (Fase 6)
   Determinista, sin red. ESM importado desde CommonJS con import() dinámico.
   ============================================================================ */
(async () => {
  const I = await import("./client/src/lib/inventario.js");
  let pass = 0, fail = 0;
  const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  -> " + JSON.stringify(x) : "")); } };

  console.log("— SIN DATO ≠ CONFIRMADO EN CERO —");
  ok("undefined es sin dato", I.tieneDato(undefined) === false);
  ok("null y '' son sin dato", I.tieneDato(null) === false && I.tieneDato("") === false);
  ok("0 SÍ es dato (confirmado en cero)", I.tieneDato(0) === true);
  ok("un número normal es dato", I.tieneDato(7) === true);
  ok("texto no numérico no es dato", I.tieneDato("hola") === false);

  console.log("— ESTADO DEL STOCK EN LAS FRONTERAS (umbral 5) —");
  ok("sin dato -> 'sin-dato'", I.estadoStock(undefined, 5) === "sin-dato");
  ok("0 -> 'sin-stock' (confirmado, NO sin-dato)", I.estadoStock(0, 5) === "sin-stock");
  ok("3 -> 'bajo'", I.estadoStock(3, 5) === "bajo");
  ok("5 (== umbral) -> 'bajo'", I.estadoStock(5, 5) === "bajo");
  ok("6 (> umbral) -> 'ok'", I.estadoStock(6, 5) === "ok");
  ok("sin umbral usa el default 5", I.estadoStock(5, undefined) === "bajo" && I.estadoStock(6, undefined) === "ok");

  console.log("— UMBRAL EN DOS CAPAS —");
  const cfg = { categorias: { "PANELES LED": { stockMinimo: 10 }, BROCHAS: {} } };
  ok("override del producto manda", I.umbralDe(cfg, "PANELES LED", { stockMinimo: 3 }) === 3);
  ok("si no, la categoría", I.umbralDe(cfg, "PANELES LED", {}) === 10);
  ok("categoría sin stockMinimo -> default 5", I.umbralDe(cfg, "BROCHAS", {}) === 5);
  ok("categoría desconocida -> default 5", I.umbralDe(cfg, "LO QUE SEA", null) === 5);
  ok("producto con override 0 se respeta (no cae al default)", I.umbralDe(cfg, "BROCHAS", { stockMinimo: 0 }) === 0);

  console.log("— VALOR EN INVENTARIO —");
  ok("cantidad × costo", I.valorInventarioProducto(4, 7500) === 30000);
  ok("sin dato -> null (no se inventa)", I.valorInventarioProducto(undefined, 7500) === null);
  ok("0 confirmado × costo = 0 (es un valor, no null)", I.valorInventarioProducto(0, 7500) === 0);
  ok("sin costo -> null", I.valorInventarioProducto(4, undefined) === null && I.valorInventarioProducto(4, 0) === null);

  console.log("— AGREGADO: solo con dato Y costo, y EXCLUYE la papelera —");
  const catalogo = [
    { id: "a", cantidad: 4 }, { id: "b", cantidad: 10 },
    { id: "c", cantidad: 2 },          // sin precio -> no cuenta
    { id: "d" },                        // sin dato -> no cuenta
    { id: "e", cantidad: 0 },           // confirmado en cero -> suma 0, cuenta
  ];
  const precios = { a: { costoEfectivo: 1000 }, b: { costoEfectivo: 500 }, e: { costoEfectivo: 9999 } };
  const r = I.valorInventarioTotal(catalogo, precios);
  ok("total = 4×1000 + 10×500 + 0×9999 = 9000", r.total === 9000, r);
  ok("contados = 3 (a, b, e; NO c sin precio ni d sin dato)", r.contados === 3, r);
  /* La papelera se excluye POR CONSTRUCCIÓN: el agregado solo mira `catalogo`.
     Un producto trasheado no está en catalogo, así que aunque tenga precio en
     `precios`, no se suma. Se comprueba: si estuviera en `precios` pero no en
     `catalogo`, no aparece. */
  const preciosConTrasheado = { ...precios, zzz: { costoEfectivo: 100000 } };
  const r2 = I.valorInventarioTotal(catalogo, preciosConTrasheado);
  ok("un id con precio pero NO en el catálogo (trasheado) no suma nada", r2.total === 9000, r2);

  console.log("\nRESULTADO: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("ERROR:", e); process.exit(1); });
