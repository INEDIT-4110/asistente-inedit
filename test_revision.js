/* ============================================================================
   BATERÍA · REVISIÓN NO BLOQUEANTE.
   ----------------------------------------------------------------------------
   Lo que protege: que un problema de forma no cueste el producto, y que una
   colisión de verdad siga costándolo.

   La prueba que de verdad importa no es que la tabla esté bien escrita, sino
   que cubra al validador REAL. Por eso este archivo no compara textos
   inventados: hace que el validador congelado produzca cada uno de sus
   mensajes y comprueba dónde cae. Si mañana el validador aprende una regla
   nueva y aquí nadie la clasifica, la prueba del cierre lo grita.
   ============================================================================ */
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  → " + JSON.stringify(x) : "")); } };

(async () => {
  const R = await import("./client/src/lib/revision.js");
  const { validar, advertenciasRef } = await import("./validador_v6.js");

  /* Cada caso hace que el validador diga UNA cosa concreta. El producto y el
     catálogo son los mínimos para provocarla. */
  const CASOS = [
    { id: "nombre-vacio", p: { nombre: "", referencia: "AB-1" }, cat: [] },
    { id: "referencia-vacia", p: { nombre: "TUBO", referencia: "" }, cat: [] },
    { id: "referencia-parece-ean", p: { nombre: "TUBO", referencia: "7701234567890" }, cat: [] },
    { id: "referencia-igual-al-codigo", p: { nombre: "TUBO", referencia: "12345678", codigoBarras: "12345678" }, cat: [] },
    { id: "referencia-con-espacios", p: { nombre: "TUBO", referencia: "AB CD" }, cat: [] },
    { id: "referencia-mal-formada", p: { nombre: "TUBO", referencia: "AB--CD" }, cat: [] },
    { id: "referencia-duplicada", p: { nombre: "TUBO", referencia: "AB-1" }, cat: [{ id: "x", referencia: "AB-1" }] },
    { id: "codigo-barras-duplicado", p: { nombre: "TUBO", referencia: "AB-1", codigoBarras: "77012345" }, cat: [{ id: "x", codigoBarras: "77012345" }] },
    { id: "nombre-repetido", p: { nombre: "TUBO", referencia: "AB-1" }, cat: [{ id: "x", nombre: "TUBO" }] },
  ];

  console.log("— LA TABLA CUBRE AL VALIDADOR REAL, NO A UNO IMAGINADO —");
  const vistos = new Set();
  for (const c of CASOS) {
    const v = validar(c.p, c.cat, R.SIN_EXCLUIR);
    const textos = v.errores.filter((t) => R.reglaDe(t).id === c.id);
    ok("el validador produce «" + c.id + "»", textos.length === 1, v.errores);
    for (const t of v.errores) vistos.add(R.reglaDe(t).id);
  }
  ok("ningún mensaje del validador queda sin clasificar", !vistos.has("desconocida"), [...vistos]);
  const enTabla = R.REGLAS.map((r) => r.id).sort().join(",");
  ok("y ninguna regla de la tabla es inalcanzable", [...vistos].sort().join(",") === enTabla,
    { vistos: [...vistos].sort(), enTabla });

  console.log("— LO QUE ROMPE EL CATÁLOGO SIGUE BLOQUEANDO —");
  {
    const dup = R.revisar({ nombre: "TUBO", referencia: "AB-1" }, [{ id: "x", referencia: "AB-1" }], { validar });
    ok("una referencia repetida NO entra", !dup.ok);
    ok("y el motivo es el del validador, no uno inventado", /duplicad/i.test(dup.motivo));
    const sinNombre = R.revisar({ nombre: "", referencia: "AB-1" }, [], { validar });
    ok("un producto sin nombre NO entra", !sinNombre.ok);
    const cb = R.revisar({ nombre: "T", referencia: "AB-1", codigoBarras: "77012345" }, [{ id: "x", codigoBarras: "77012345" }], { validar });
    ok("un código de barras repetido NO entra", !cb.ok);
  }

  console.log("— LO QUE ES DE FORMA ENTRA, MARCADO —");
  {
    const esp = R.revisar({ nombre: "TUBO", referencia: "AB CD" }, [], { validar });
    ok("una referencia con espacios SÍ entra", esp.ok);
    ok("pero queda observada", esp.observaciones.length === 1);
    ok("con qué hacer al respecto", /Quita los espacios/.test(esp.observaciones[0].arreglo));

    const sinRef = R.revisar({ nombre: "TUBO", referencia: "" }, [], { validar });
    ok("un producto sin referencia SÍ entra (el ID ya lo identifica)", sinRef.ok);
    ok("y queda en la lista de lo que falta completar", sinRef.observaciones[0].id === "referencia-vacia");

    const mismoNombre = R.revisar({ nombre: "TUBO", referencia: "AB-2" }, [{ id: "x", nombre: "TUBO", referencia: "AB-1" }], { validar });
    ok("el mismo nombre ya no bloquea: la llave es el ID", mismoNombre.ok);
    ok("pero se avisa por si acaso es duplicado", mismoNombre.observaciones[0].id === "nombre-repetido");
  }

  console.log("— VARIOS HALLAZGOS A LA VEZ SE REPARTEN, NO SE MEZCLAN —");
  {
    /* Sin nombre (bloquea) y con referencia mal formada (observa) a la vez. */
    const r = R.revisar({ nombre: "", referencia: "AB--CD" }, [], { validar });
    ok("el que bloquea manda sobre el resultado", !r.ok);
    ok("el bloqueante va en su montón", r.bloqueantes.length === 1 && r.bloqueantes[0].id === "nombre-vacio");
    ok("y la observación en el suyo", r.observaciones.length === 1 && r.observaciones[0].id === "referencia-mal-formada");
  }

  console.log("— LAS ADVERTENCIAS DE FORMATO NUNCA BLOQUEAN —");
  {
    /* `advertenciasRef` ya nacía como aviso; aquí se comprueba que sigue así. */
    const p = { nombre: 'TUBO PVC 1"', referencia: "TUBERIA-PVC-1", categoria: "TUBERÍA DE PRESIÓN" };
    const avisos = advertenciasRef(p);
    ok("el caso de prueba sí produce advertencias", avisos.length > 0, avisos);
    const r = R.revisar(p, [], { validar, avisosDe: advertenciasRef });
    ok("el producto entra igual", r.ok);
    ok("y las advertencias viajan como observaciones", r.observaciones.some((o) => o.id === R.FORMATO_REFERENCIA));
  }

  console.log("— FALLA HACIA EL LADO SEGURO —");
  {
    const desconocido = R.reglaDe("Una regla que el validador aprenderá en 2027 (Parte XX).");
    ok("un mensaje sin clasificar se trata como bloqueante", desconocido.dureza === R.BLOQUEA);
    ok("y se dice que no está clasificado", desconocido.id === "desconocida");
    const c = R.clasificar(["Mensaje nuevo desconocido"]);
    ok("por eso no se cuela en las observaciones", c.observaciones.length === 0 && c.bloqueantes.length === 1);
  }
  {
    /* Sin validador inyectado no hay veredicto. `ok` en verdadero sería tan
       falso como en falso: lo que hay que saber es que NO se revisó. */
    const r = R.revisar({ nombre: "X" }, []);
    ok("sin validador se dice que no se revisó", r.revisado === false);
    ok("y no se inventan hallazgos", r.bloqueantes.length === 0 && r.observaciones.length === 0);
    ok("con validador sí se marca revisado", R.revisar({ nombre: "X", referencia: "A-1" }, [], { validar }).revisado === true);
  }

  console.log("— LA OBSERVACIÓN SE PEGA AL PRODUCTO Y SE DESPEGA —");
  {
    const p = { nombre: "TUBO", referencia: "" };
    const conObs = R.conObservaciones(p, [{ id: "referencia-vacia", texto: "Falta la referencia (obligatorio, Parte V)." }]);
    ok("el producto queda marcado", conObs.observaciones.length === 1);
    ok("sin mutar el original", p.observaciones === undefined);
    ok("se guarda el id y el texto, no la función de arreglo",
      Object.keys(conObs.observaciones[0]).sort().join(",") === "id,texto");
    const limpio = R.conObservaciones(conObs, []);
    ok("corregido, la marca vieja NO se queda pegada", limpio.observaciones === undefined);
    ok("y el resto del producto sobrevive", limpio.nombre === "TUBO");
  }

  console.log("— EL RESUMEN DICE POR DÓNDE EMPEZAR —");
  {
    const cat = [
      { nombre: "A", observaciones: [{ id: "referencia-vacia", texto: "x" }] },
      { nombre: "B", observaciones: [{ id: "referencia-vacia", texto: "x" }, { id: "nombre-repetido", texto: "y" }] },
      { nombre: "C" },
    ];
    const r = R.resumenObservaciones(cat);
    ok("lo más frecuente va primero", r.lista[0].id === "referencia-vacia" && r.lista[0].cuantos === 2, r.lista);
    ok("cuenta productos, no observaciones", r.conAlguna === 2 && r.total === 3);
    ok("y da un ejemplo para reconocerlo", r.lista[0].ejemplo === "A");
    ok("se puede ir a los que tienen una observación concreta",
      R.productosCon(cat, "nombre-repetido").map((p) => p.nombre).join() === "B");
    ok("o a todos los que tengan alguna", R.productosCon(cat).length === 2);
    ok("un catálogo limpio no reporta nada", R.resumenObservaciones([{ nombre: "A" }]).lista.length === 0);
    ok("un catálogo vacío no revienta", R.resumenObservaciones([]).total === 0 && R.productosCon(null).length === 0);
  }

  console.log("— SE PUEDE LEER ANTES DE CONFIRMAR —");
  {
    ok("dice cuando no entra", /^NO ENTRA:/.test(R.legible(R.revisar({ nombre: "" }, [], { validar }))));
    ok("dice con cuántas observaciones entra",
      /^Entra con 1 observación:/.test(R.legible(R.revisar({ nombre: "T", referencia: "" }, [], { validar }))));
    ok("y dice cuando está limpio",
      R.legible(R.revisar({ nombre: "TUBO PVC", referencia: "TB-PVC" }, [], { validar })) === "Entra sin observaciones.");
    ok("sin revisión no inventa texto", R.legible(null) === "");
  }

  console.log("\nRESULTADO revisión: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
