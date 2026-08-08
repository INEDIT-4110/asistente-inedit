/* ============================================================================
   BATERÍA · BITÁCORA DE CAMBIOS.
   ----------------------------------------------------------------------------
   Lo que protege: que se pueda saber qué se tocó sin preguntárselo a quien lo
   tocó, y que una edición masiva se pueda deshacer. Guardar el valor ANTERIOR
   es lo que hace posible revertir; sin eso, aplicar una corrección a cuarenta
   productos es una trampa, no una función.
   ============================================================================ */
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  → " + JSON.stringify(x) : "")); } };

(async () => {
  const B = await import("./client/src/lib/bitacora.js");
  const ID = "IN-" + "A".repeat(22);
  const base = { idInterno: ID, referencia: "SM-PVC-PR-1", nombre: "SEMICODO PVC PRESIÓN 1\"", origen: "edicion-manual", ahora: 1000 };

  console.log("— QUÉ SE ANOTA Y QUÉ NO —");
  {
    const r = B.anotar({ ...base, cambios: [{ campo: "referencia", de: "SC-PVC-PR-1", a: "SM-PVC-PR-1" }] });
    ok("una entrada con un cambio real se crea", r.ok);
    ok("se ancla al ID permanente, no a la referencia", r.entrada.idInterno === ID);
    ok("guarda el valor ANTERIOR (es lo que permite revertir)", r.entrada.cambios[0].de === "SC-PVC-PR-1");
    ok("y el nuevo", r.entrada.cambios[0].a === "SM-PVC-PR-1");
    ok("conserva la foto del nombre y la referencia del momento",
      r.entrada.nombre.includes("SEMICODO") && r.entrada.referencia === "SM-PVC-PR-1");
    ok("registra el instante", r.entrada.en === 1000);
    ok("quien, por defecto, es el equipo", r.entrada.quien === "equipo");
  }
  {
    ok("un cambio que no cambia nada NO se anota",
      !B.anotar({ ...base, cambios: [{ campo: "nombre", de: "X", a: "X" }] }).ok);
    ok("una lista vacía tampoco", !B.anotar({ ...base, cambios: [] }).ok);
    ok("los cambios nulos se filtran, no revientan",
      !B.anotar({ ...base, cambios: [null, { campo: "", de: 1, a: 2 }] }).ok);
    ok("sin ID no se puede anclar -> se rechaza",
      !B.anotar({ ...base, idInterno: "", cambios: [{ campo: "n", de: "a", a: "b" }] }).ok);
    ok("y lo dice", /ID/.test(B.anotar({ ...base, idInterno: "", cambios: [{ campo: "n", de: "a", a: "b" }] }).motivo));
    /* Mezcla: solo los reales sobreviven. */
    const m = B.anotar({ ...base, cambios: [{ campo: "a", de: 1, a: 1 }, { campo: "b", de: 1, a: 2 }] });
    ok("de una mezcla se queda solo el cambio real", m.ok && m.entrada.cambios.length === 1 && m.entrada.cambios[0].campo === "b");
  }

  console.log("— EL ORIGEN ES VOCABULARIO CERRADO —");
  for (const o of B.ORIGENES) {
    ok("«" + o + "» es un origen válido", B.anotar({ ...base, origen: o, cambios: [{ campo: "n", de: "a", a: "b" }] }).ok);
  }
  ok("un origen inventado se rechaza",
    !B.anotar({ ...base, origen: "magia", cambios: [{ campo: "n", de: "a", a: "b" }] }).ok);
  ok("y sin origen tampoco pasa", !B.anotar({ ...base, origen: "", cambios: [{ campo: "n", de: "a", a: "b" }] }).ok);

  console.log("— REVERTIR —");
  {
    const e = B.anotar({ ...base, cambios: [
      { campo: "familia", de: "HERRAMIENTAS DE CORTE", a: "HERRAMIENTAS" },
      { campo: "categoria", de: "A", a: "B" }] }).entrada;
    const inv = B.cambiosInversos(e);
    ok("lo inverso intercambia de y a", inv[0].de === "HERRAMIENTAS" && inv[0].a === "HERRAMIENTAS DE CORTE");
    ok("y cubre TODOS los campos de la entrada", inv.length === 2);
    ok("aplicar lo inverso devuelve el valor original",
      inv[1].a === "A");
    ok("una entrada vacía no revienta", B.cambiosInversos(null).length === 0);
  }

  console.log("— HISTORIAL POR PRODUCTO —");
  {
    const ID2 = "IN-" + "B".repeat(22);
    let bit = [];
    bit = B.conEntrada(bit, B.anotar({ ...base, ahora: 100, cambios: [{ campo: "n", de: "1", a: "2" }] }).entrada);
    bit = B.conEntrada(bit, B.anotar({ ...base, ahora: 300, cambios: [{ campo: "n", de: "2", a: "3" }] }).entrada);
    bit = B.conEntrada(bit, B.anotar({ ...base, idInterno: ID2, ahora: 200, cambios: [{ campo: "n", de: "x", a: "y" }] }).entrada);
    ok("lo último entra primero", bit[0].en === 200);
    const h = B.historialDe(bit, ID);
    ok("el historial trae solo ese producto", h.length === 2);
    ok("y del más reciente al más antiguo", h[0].en === 300 && h[1].en === 100);
    ok("un ID sin historial da lista vacía", B.historialDe(bit, "IN-" + "C".repeat(22)).length === 0);
    ok("sin ID no adivina nada", B.historialDe(bit, "").length === 0);
  }

  console.log("— LOTES DE EDICIÓN MASIVA (para revertir el lote entero) —");
  {
    let bit = [];
    for (let i = 0; i < 3; i++) bit = B.conEntrada(bit, B.anotar({
      ...base, idInterno: "IN-" + String.fromCharCode(65 + i).repeat(22), origen: "edicion-masiva",
      motivo: "familias a HERRAMIENTAS", ahora: 10000 + i * 100,
      cambios: [{ campo: "familia", de: "X", a: "HERRAMIENTAS" }] }).entrada);
    bit = B.conEntrada(bit, B.anotar({ ...base, origen: "edicion-manual", ahora: 10050, cambios: [{ campo: "n", de: "a", a: "b" }] }).entrada);
    const lotes = B.lotesDe(bit);
    ok("las tres de la masiva forman UN lote", lotes.length === 1 && lotes[0].entradas.length === 3);
    ok("el lote conserva su motivo", lotes[0].motivo === "familias a HERRAMIENTAS");
    ok("la edición manual NO entra en los lotes", !lotes.some((l) => l.entradas.some((e) => e.origen === "edicion-manual")));
  }

  console.log("— TOPE Y RESUMEN —");
  {
    let bit = [];
    for (let i = 0; i < 12; i++) bit = B.conEntrada(bit, B.anotar({ ...base, ahora: i, cambios: [{ campo: "n", de: String(i), a: String(i + 1) }] }).entrada, 10);
    ok("el tope recorta y conserva lo RECIENTE", bit.length === 10 && bit[0].en === 11);
    const r = B.resumen(bit);
    ok("el resumen cuenta entradas", r.entradas === 10);
    ok("y productos distintos", r.productos === 1);
    ok("y agrupa por origen", r.porOrigen["edicion-manual"] === 10);
    ok("y por campo tocado", r.porCampo.n === 10);
    ok("un resumen de nada no revienta", B.resumen(null).entradas === 0);
  }

  console.log("— TEXTO LEGIBLE —");
  {
    const e = B.anotar({ ...base, cambios: [{ campo: "familia", de: "A", a: "B" }] }).entrada;
    const t = B.legible(e);
    ok("nombra el producto", /SEMICODO/.test(t));
    ok("dice el origen", /edicion-manual/.test(t));
    ok("y muestra de qué a qué", /«A» → «B»/.test(t));
    ok("sin entrada devuelve vacío", B.legible(null) === "");
  }

  console.log("— CREAR Y EXPORTAR TAMBIÉN SON HISTORIA —");
  {
    const ID = "IN-" + "A".repeat(22);
    const cre = B.anotar({ idInterno: ID, nombre: "TUBO", origen: "creacion",
      cambios: [{ campo: "creado", de: "", a: "TUBO" }], ahora: 1000 });
    ok("una creación se puede anotar", cre.ok, cre.motivo);
    const exp = B.anotar({ idInterno: ID, origen: "exportacion",
      cambios: [{ campo: "exportado", de: "", a: "737 productos" }], ahora: 1000 });
    ok("una exportación también", exp.ok);
    ok("un origen inventado sigue rechazándose", !B.anotar({ idInterno: ID, origen: "loquesea", cambios: [{ campo: "x", de: "", a: "y" }] }).ok);
  }
  {
    /* Revertir una creación sería borrar un producto —otra cosa, con su
       papelera— y una exportación no cambió nada que deshacer. */
    const ID = "IN-" + "B".repeat(22);
    const edicion = B.anotar({ idInterno: ID, origen: "edicion-manual", cambios: [{ campo: "nombre", de: "A", a: "B" }], ahora: 1 }).entrada;
    const creacion = B.anotar({ idInterno: ID, origen: "creacion", cambios: [{ campo: "creado", de: "", a: "A" }], ahora: 1 }).entrada;
    const exportacion = B.anotar({ idInterno: ID, origen: "exportacion", cambios: [{ campo: "exportado", de: "", a: "10" }], ahora: 1 }).entrada;
    ok("una edición se puede revertir", B.esRevertible(edicion));
    ok("una creación NO", !B.esRevertible(creacion));
    ok("una exportación tampoco", !B.esRevertible(exportacion));
    ok("ni una entrada sin cambios", !B.esRevertible({ origen: "edicion-manual", cambios: [] }));
    ok("ni una nula", !B.esRevertible(null));
  }

  console.log("— QUÉ CAMBIÓ DESDE LA ÚLTIMA VEZ —");
  {
    const ID = (c) => "IN-" + c.repeat(22);
    const bit = [
      { id: "1", en: 500, origen: "creacion", idInterno: ID("A") },
      { id: "2", en: 1500, origen: "creacion", idInterno: ID("B") },
      { id: "3", en: 1600, origen: "edicion-manual", idInterno: ID("B") },
      { id: "4", en: 1700, origen: "edicion-masiva", idInterno: ID("C") },
      { id: "5", en: 1800, origen: "exportacion", idInterno: ID("D") },
    ];
    const n = B.novedadesDesde(bit, 1000);
    ok("solo cuenta lo posterior a la marca", n.entradas === 4, n.entradas);
    ok("separa creados", n.creados === 1);
    ok("y exportaciones", n.exportaciones === 1);
    ok("todo lo demás es «ediciones», venga del camino que venga", n.ediciones === 2, n.ediciones);
    ok("cuenta productos distintos, no entradas", n.productos === 3, n.productos);
    ok("sin marca previa se dice «primera vez», no «0 cambios»",
      B.novedadesDesde(bit, undefined).primeraVez === true);
    ok("y en la primera vez no se afirma que haya novedades", B.novedadesDesde(bit, undefined).hay === false);
    ok("sin novedades, `hay` es falso", B.novedadesDesde(bit, 9999).hay === false);
    ok("una bitácora vacía no revienta", B.novedadesDesde([], 1).entradas === 0);
    ok("y una nula tampoco", B.novedadesDesde(null, 1).hay === false);
    ok("la clave de la última visita es por negocio", B.claveUltimaVisita("ws1") === "config:ultimaVisita:ws1");
  }

  console.log("\nRESULTADO bitácora: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
