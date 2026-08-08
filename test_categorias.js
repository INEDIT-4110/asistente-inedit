/* ============================================================================
   BATERÍA DE LA COMPUERTA DE CATEGORÍAS — client/src/lib/categorias.js
   ----------------------------------------------------------------------------
   Lo que protege: que NINGUNA categoría entre al vocabulario del negocio sin
   que el dueño lo apruebe (Sistema Maestro, Partes XVI y XVIII), y que ningún
   producto se guarde bajo una categoría no aprobada.

   Por qué hace falta, medido: la misma tanda de 50 productos, corrida dos veces
   sobre el mismo archivo, dio vocabularios distintos («SIERRAS Y SIERRAS DE
   ARCO» vs «HERRAMIENTAS DE CORTE»). Sin compuerta el idioma del catálogo lo
   decide el azar de la corrida.
   ============================================================================ */
(async () => {
  const G = await import("./client/src/lib/categorias.js");
  let pass = 0, fail = 0;
  const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  -> " + JSON.stringify(x) : "")); } };

  const cat = [{ categoria: "BROCAS", nombre: "BROCA 1/4" }, { categoria: "ILUMINACIÓN", nombre: "PANEL" }];

  console.log("— QUÉ PUEDE USARSE SIN PREGUNTAR —");
  ok("una categoría con productos ya guardados: admitida", G.categoriaAdmitida(cat, [], "BROCAS"));
  ok("una categoría aprobada aunque no tenga productos: admitida", G.categoriaAdmitida([], ["GRIFERIA"], "GRIFERIA"));
  ok("una categoría que NO existe ni está aprobada: NO admitida", !G.categoriaAdmitida(cat, [], "HOJAS DE SIERRA"));
  ok("plegando acentos: ILUMINACION admitida por ILUMINACIÓN existente", G.categoriaAdmitida(cat, [], "ILUMINACION"));
  ok("vacía nunca es admitida", !G.categoriaAdmitida(cat, ["X"], "") && !G.categoriaAdmitida(cat, [], null));
  ok("devuelve la ortografía YA FIJADA, no la variante", G.categoriaEquivalente(cat, [], "ILUMINACION") === "ILUMINACIÓN");

  console.log("— AGRUPAR: se revisan CATEGORÍAS, no productos —");
  const mk = (linea, catProp, fam) => ({ dimensionFaltante: "categoria_nueva_propuesta", categoriaPropuesta: catProp,
    familiaPropuesta: fam, linea, resp: { producto: { nombre: linea.toUpperCase(), referencia: "R-" + linea.length, categoria: catProp, familia: fam, categoriaNueva: true } } });
  const pend = [
    mk("segueta 18", "HOJAS DE SIERRA", "HERRAMIENTAS"),
    mk("segueta 24", "HOJAS DE SIERRA", "HERRAMIENTAS"),
    mk("hoja sierra 32", "HOJAS DE SIERRA", "HERRAMIENTAS"),
    mk("llave 1/2", "LLAVES", "HERRAMIENTAS"),
    { dimensionFaltante: "material", linea: "otra cosa" },   // NO es propuesta: se ignora
  ];
  const g = G.agruparPropuestas(pend, cat, []);
  ok("3 productos de la misma categoría son UN grupo", g.length === 2, g.map((x) => x.categoria + ":" + x.items.length));
  ok("el grupo mayor va primero", g[0].items.length === 3 && g[0].categoria === "HOJAS DE SIERRA", g[0].categoria);
  ok("las pendientes de otro tipo NO se cuelan", g.reduce((s, x) => s + x.items.length, 0) === 4);
  ok("el grupo trae la familia propuesta", g[0].familias.includes("HERRAMIENTAS"), g[0].familias);
  ok("el grupo trae ejemplos para decidir sin abrir nada", g[0].ejemplos.length >= 2, g[0].ejemplos);

  console.log("— LA GEMELA COMO AYUDA AL APROBAR («esto se parece a X») —");
  const conCortinas = [{ categoria: "ACCESORIOS PARA CORTINAS" }];
  const g2 = G.agruparPropuestas([mk("argolla", "ACCESORIOS DE CORTINA", "HOGAR")], conCortinas, []);
  ok("avisa de la gemela existente al proponer una casi igual", g2[0].gemela === "ACCESORIOS PARA CORTINAS", g2[0].gemela);
  const g3 = G.agruparPropuestas([mk("llave", "LLAVES", "HERR")], conCortinas, []);
  ok("sin gemela, no inventa una", g3[0].gemela === null, g3[0].gemela);
  ok("también encuentra la gemela entre las APROBADAS, no solo en el catálogo",
    G.gemelaDe([], ["ACCESORIOS PARA CORTINAS"], "ACCESORIOS DE CORTINA") === "ACCESORIOS PARA CORTINAS");

  console.log("— RESOLVER: aprobar / renombrar / fusionar —");
  {
    const r = G.resolverPropuesta(g[0], "aprobar");
    ok("aprobar: la categoría entra tal cual", r.ok && r.categoria === "HOJAS DE SIERRA" && r.aprobar === true, r.categoria);
    ok("aprobar: devuelve los 3 productos que esperaban", r.productos.length === 3, r.productos.length);
    ok("aprobar: los productos llevan la categoría resuelta", r.productos.every((p) => p.producto.categoria === "HOJAS DE SIERRA"));
    ok("aprobar: se les quita la marca de «nueva» (la decisión ya se tomó)",
      r.productos.every((p) => p.producto.categoriaNueva === false));
  }
  {
    const r = G.resolverPropuesta(g[0], "renombrar", "SEGUETAS Y HOJAS");
    ok("renombrar: entra con el nombre del dueño", r.categoria === "SEGUETAS Y HOJAS" && r.aprobar === true);
    ok("renombrar: los productos van con ese nombre", r.productos.every((p) => p.producto.categoria === "SEGUETAS Y HOJAS"));
  }
  {
    const r = G.resolverPropuesta(g[0], "fusionar", "BROCAS");
    ok("fusionar: NO añade categoría nueva al vocabulario", r.aprobar === false, r.aprobar);
    ok("fusionar: los productos van a la existente", r.productos.every((p) => p.producto.categoria === "BROCAS"));
  }
  ok("renombrar sin nombre se rechaza (no crea una categoría vacía)", !G.resolverPropuesta(g[0], "renombrar", "  ").ok);

  console.log("— EL VOCABULARIO APROBADO NO SE DUPLICA —");
  ok("añade la nueva", G.conAprobada([], "BROCAS").length === 1);
  ok("no duplica la misma", G.conAprobada(["BROCAS"], "BROCAS").length === 1);
  ok("no duplica plegando acentos", G.conAprobada(["ILUMINACIÓN"], "ILUMINACION").length === 1);
  ok("no añade vacías", G.conAprobada(["BROCAS"], "   ").length === 1);
  ok("no muta la lista original", (() => { const a = ["X"]; G.conAprobada(a, "Y"); return a.length === 1; })());

  console.log("— TRAS APROBAR, LA CATEGORÍA YA NO PREGUNTA —");
  {
    const aprob = G.conAprobada([], "HOJAS DE SIERRA");
    ok("lo que se aprobó queda admitido para los siguientes productos",
      G.categoriaAdmitida([], aprob, "HOJAS DE SIERRA"));
    ok("y una variante suya con acento distinto también", G.categoriaAdmitida([], G.conAprobada([], "ILUMINACIÓN"), "ILUMINACION"));
  }

  console.log("— APROBAR TAMBIÉN TIENE QUE APRENDER —");
  {
    /* De los 187 productos de Ferretería, 178 entraron aprobando una categoría,
       no por el bucle del lote. Si las propuestas de abreviatura no viajan con
       el producto, `learn:{negocio}` se queda vacío y la disciplina «misma
       palabra, misma abreviatura» (IN-05-05) pierde su memoria de una
       importación a la siguiente. Medido: learn:inedit-ferreteria estaba vacío. */
    const pend = [{
      dimensionFaltante: "categoria_nueva_propuesta", categoriaPropuesta: "LIMAS", linea: "LIMA REDONDA 6\"",
      resp: { producto: { nombre: "LIMA REDONDA 6\"", categoria: "LIMAS", categoriaNueva: true },
              propuestas: ["Abreviatura nueva: LM = LIMA (pendiente de aprobación)"] },
    }];
    const g2 = G.agruparPropuestas(pend, [], []);
    const r2 = G.resolverPropuesta(g2[0], "aprobar");
    ok("las propuestas de abreviatura viajan con el producto resuelto",
      Array.isArray(r2.productos[0].propuestas) && r2.productos[0].propuestas.length === 1);
    ok("y son las que trajo la pendiente, no otras",
      /LM = LIMA/.test(r2.productos[0].propuestas[0]));
    const sinProp = G.resolverPropuesta(G.agruparPropuestas([{ ...pend[0], resp: { producto: pend[0].resp.producto } }], [], [])[0], "aprobar");
    ok("sin propuestas devuelve lista vacía, nunca undefined",
      Array.isArray(sinProp.productos[0].propuestas) && sinProp.productos[0].propuestas.length === 0);
  }

  console.log("— RENOMBRAR UNA CATEGORÍA EN EL VOCABULARIO —");
  {
    /* El caso que costó un fallo real: corregir SOLO la tilde. `conAprobada`
       pliega acentos, así que con la vieja dentro considera la nueva
       equivalente y no la añade. Renombrar es quitar y poner, en ese orden. */
    const ap = ["GRIFERIA LAVAPLATOS", "TUBERÍA DE PRESIÓN"];
    const cat = [{ categoria: "GRIFERÍA LAVAPLATOS" }];       // ya renombrados
    const r = G.renombrada(ap, "GRIFERIA LAVAPLATOS", "GRIFERÍA LAVAPLATOS", cat);
    ok("la nueva entra al vocabulario aunque solo cambie la tilde", r.includes("GRIFERÍA LAVAPLATOS"), r);
    ok("y la vieja sale", !r.includes("GRIFERIA LAVAPLATOS"));
    ok("lo demás no se toca", r.includes("TUBERÍA DE PRESIÓN"));
    ok("no muta la lista que recibe", ap.length === 2);
  }
  {
    /* Si algún producto se quedó atrás, la vieja NO sale: sacarla lo dejaría en
       una categoría no aprobada, que es lo que la compuerta impide. */
    const ap = ["REGILLAS Y TAPAS"];
    const r = G.renombrada(ap, "REGILLAS Y TAPAS", "REJILLAS Y TAPAS", [{ categoria: "REGILLAS Y TAPAS" }]);
    ok("con un producto rezagado, la vieja se queda", r.includes("REGILLAS Y TAPAS"));
    ok("y la nueva también entra", r.includes("REJILLAS Y TAPAS"));
    ok("y ese producto sigue admitido", G.categoriaAdmitida([{ categoria: "REGILLAS Y TAPAS" }], r, "REGILLAS Y TAPAS"));
  }
  {
    ok("renombrar a lo mismo no cambia nada", G.renombrada(["A"], "A", "A", []).join() === "A");
    ok("sin origen no hace nada", G.renombrada(["A"], "", "B", []).join() === "A");
    ok("sin destino tampoco", G.renombrada(["A"], "A", "  ", []).join() === "A");
    ok("una lista vacía no revienta", G.renombrada(null, "A", "B", null).join() === "B");
    ok("una categoría que no estaba aprobada igual añade la nueva",
      G.renombrada([], "VIEJA", "NUEVA", []).join() === "NUEVA");
  }

  console.log("— EL REFUERZO DE IN-05-05 NO SE APAGA AL PRIMER DESLIZ —");
  {
    const mapa = (p) => p.pares || [];
    /* Una palabra usada 5 veces igual: se refuerza, como siempre. */
    const uniforme = Array.from({ length: 5 }, () => ({ pares: [{ palabra: "LECHOZA", abrev: "LE" }] }));
    ok("una palabra consistente se refuerza", G.abreviaturasFijadas(uniforme, mapa).join() === "LE = LECHOZA");
    /* El caso medido: 4 con LE y 1 con LC. Antes, esa sola divergencia apagaba
       el refuerzo y la tanda entera seguía divergiendo. */
    const conDesliz = [...uniforme, { pares: [{ palabra: "LECHOZA", abrev: "LC" }] }];
    const r = G.abreviaturasFijadas(conDesliz, mapa);
    ok("un desliz NO apaga el refuerzo de esa palabra", r.length === 1, r);
    ok("y se refuerza la mayoritaria, que es el criterio que el catálogo ya tiene", r[0] === "LE = LECHOZA");
    /* Sin mayoría clara sí sería elegir por el dueño: ahí se calla. */
    const empate = [{ pares: [{ palabra: "TRASPARENTE", abrev: "TR" }] }, { pares: [{ palabra: "TRASPARENTE", abrev: "TS" }] }];
    ok("en empate se calla: elegir ahí sí sería decidir por el dueño", G.abreviaturasFijadas(empate, mapa).length === 0);
    const tresIguales = [{ pares: [{ palabra: "PLASTICA", abrev: "PT" }] }, { pares: [{ palabra: "PLASTICA", abrev: "PT" }] },
      { pares: [{ palabra: "PLASTICA", abrev: "PC" }] }];
    ok("dos tercios bastan para saber cuál es el criterio", G.abreviaturasFijadas(tresIguales, mapa)[0] === "PT = PLASTICA");
  }
  {
    const mapa = (p) => p.pares || [];
    /* El tope antiguo cortaba por POSICIÓN en el catálogo: con 829 productos,
       palabras enteras no llegaban nunca al prompt. Ahora cae lo que menos se usa. */
    const muchos = [];
    for (let i = 0; i < 60; i++) muchos.push({ pares: [{ palabra: "PALABRA" + i, abrev: "P" + i }] });
    for (let i = 0; i < 30; i++) muchos.push({ pares: [{ palabra: "MUYUSADA", abrev: "MU" }] });
    const r = G.abreviaturasFijadas(muchos, mapa, 10);
    ok("con tope, se conserva lo MÁS usado, no lo primero que apareció", r[0] === "MU = MUYUSADA", r.slice(0, 3));
    ok("y el tope se respeta", r.length === 10);
    ok("el tope por defecto ya no es 40", G.abreviaturasFijadas(muchos, mapa).length > 40);
    ok("una palabra corta no se refuerza (no aporta)",
      G.abreviaturasFijadas([{ pares: [{ palabra: "TEE", abrev: "TE" }] }], mapa).length === 0);
    ok("un catálogo vacío no revienta", G.abreviaturasFijadas([], mapa).length === 0);
    ok("y uno nulo tampoco", G.abreviaturasFijadas(null, mapa).length === 0);
  }

  console.log("\nRESULTADO categorías: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
