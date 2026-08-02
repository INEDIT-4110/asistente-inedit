/* ============================================================================
   BATERÍA DE PROCEDENCIA — de dónde salió cada dato.
   ----------------------------------------------------------------------------
   Lo que protege: que un dato buscado fuera NO se pueda confundir con uno que
   venía en el archivo o que dijo el dueño. Si esa distinción se borra, dentro
   de un año nadie sabrá qué revisar, y lo buscado fuera se equivoca de vez en
   cuando. Por eso «web» sin URL se rechaza: una fuente que no se puede abrir
   no es una fuente.
   ============================================================================ */
let pass = 0, fail = 0;
function ok(nombre, cond, extra) {
  if (cond) { pass++; console.log("  ✓ " + nombre); }
  else { fail++; console.log("  ✗ " + nombre + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
}

(async () => {
  const P = await import("./client/src/lib/procedencia.js");

  console.log("— EL VOCABULARIO DE FUENTES ES CERRADO —");
  ok("acepta las seis fuentes", P.FUENTES.every((f) => P.fuenteValida(f)) && P.FUENTES.length === 6);
  ok("no acepta una inventada", !P.fuenteValida("adivinado") && !P.fuenteValida(""));
  ok("tolera mayúsculas y espacios", P.fuenteValida("  WEB "));

  console.log("— UNA FUENTE WEB SIN URL NO ES UNA FUENTE —");
  ok("rechaza web sin URL", !P.anotarProcedencia({}, "material", "web", "").ok);
  ok("rechaza web con texto que no es URL", !P.anotarProcedencia({}, "material", "web", "lo vi en internet").ok);
  ok("rechaza un protocolo que no se puede abrir", !P.anotarProcedencia({}, "material", "web", "ftp://x.com/a").ok);
  ok("rechaza un host sin punto", !P.anotarProcedencia({}, "material", "web", "http://localhost").ok);
  ok("acepta una URL de verdad", P.anotarProcedencia({}, "material", "web", "https://www.pavco.com.co/tubo").ok);
  ok("y el motivo del rechazo lo dice claro",
    /URL/.test(P.anotarProcedencia({}, "material", "web", "").motivo || ""));

  console.log("— LAS DEMÁS FUENTES NO EXIGEN URL —");
  for (const f of ["archivo", "linea", "categoria", "dueño", "inferido"]) {
    ok("«" + f + "» se anota sin URL", P.anotarProcedencia({}, "uso", f, "").ok);
  }

  console.log("— NO SE MUTA EL PRODUCTO QUE LLEGA —");
  {
    const original = { nombre: "LIJA #100" };
    const r = P.anotarProcedencia(original, "material", "archivo", "columna MATERIAL");
    ok("el original sigue sin procedencia", original.procedencia === undefined);
    ok("la copia sí la tiene", !!r.producto.procedencia.material);
    ok("y conserva el resto del producto", r.producto.nombre === "LIJA #100");
    /* Dos anotaciones seguidas no se pisan: son dimensiones distintas. */
    const r2 = P.anotarProcedencia(r.producto, "uso", "inferido", "es una lija");
    ok("anotar otra dimensión conserva la anterior",
      !!r2.producto.procedencia.material && !!r2.producto.procedencia.uso);
    /* La misma dimensión sí se reemplaza: el dato se corrigió. */
    const r3 = P.anotarProcedencia(r2.producto, "material", "dueño", "lo confirmó el dueño");
    ok("la misma dimensión se reemplaza con la fuente más firme",
      r3.producto.procedencia.material.fuente === "dueño");
  }

  console.log("— SIN DIMENSIÓN NO SE ANOTA NADA —");
  ok("falta la dimensión -> se rechaza", !P.anotarProcedencia({}, "", "archivo", "").ok);
  ok("dimensión con espacios se normaliza",
    P.anotarProcedencia({}, "  MATERIAL ", "archivo", "").producto.procedencia.material !== undefined);

  console.log("— QUÉ HAY QUE REVISAR —");
  {
    const base = { nombre: "TUBO", referencia: "TB-1" };
    let p = P.anotarProcedencia(base, "material", "archivo", "col MATERIAL").producto;
    p = P.anotarProcedencia(p, "medida", "web", "https://pavco.com.co/x").producto;
    p = P.anotarProcedencia(p, "uso", "inferido", "tubería de presión").producto;
    const rev = P.datosPorRevisar(p);
    ok("solo web e inferido entran en «a revisar»", rev.length === 2, rev.map((x) => x.dimension));
    ok("lo del archivo NO entra", !rev.some((x) => x.dimension === "material"));
    ok("un producto sin procedencia no tiene nada que revisar", P.datosPorRevisar({}).length === 0);

    const res = P.resumenProcedencia([p, { nombre: "OTRO" }]);
    ok("el resumen cuenta por fuente", res.porFuente.archivo === 1 && res.porFuente.web === 1 && res.porFuente.inferido === 1);
    ok("y lista los productos con datos a revisar", res.aRevisar.length === 1 && res.aRevisar[0].referencia === "TB-1");
    ok("el total de anotados cuadra", res.totalAnotados === 3);
    ok("un catálogo vacío no revienta", P.resumenProcedencia([]).totalAnotados === 0 && P.resumenProcedencia(null).aRevisar.length === 0);

    const txt = P.procedenciaLegible(p);
    ok("el texto del reporte nombra la dimensión y la fuente", /material: archivo/.test(txt) && /medida: web/.test(txt));
    ok("y lleva la URL dentro", /pavco\.com\.co/.test(txt));
    ok("un producto sin procedencia da texto vacío", P.procedenciaLegible({}) === "");
  }

  console.log("\nRESULTADO procedencia: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
