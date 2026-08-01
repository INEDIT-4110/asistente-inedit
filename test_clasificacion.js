/* ============================================================================
   BATERÍA DE CLASIFICACIÓN — higiene de clasificación (client/src/lib/clasificacion.js)
   ----------------------------------------------------------------------------
   Primera batería committeada para un módulo lib/ nuevo. Nace del refuerzo de
   prompt: el bug real "BROCHA en dos familias" vivió solo en capturas, nunca en
   un archivo del proyecto. Aquí queda como caso dorado permanente.

   Casos SINTÉTICOS a propósito: no depende del .xlsx del catálogo real (que
   vive fuera del repo). La corrida contra el catálogo real es verificación
   aparte, reportada, no committeada.

   `clasificacion.js` es ESM; este archivo es CommonJS (como las otras baterías,
   para no poner "type":"module" y romperlas). Se importa con import() dinámico.
   ============================================================================ */

(async () => {
  const C = await import("./client/src/lib/clasificacion.js");
  let pass = 0, fail = 0;
  const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  -> " + JSON.stringify(x) : "")); } };

  console.log("— CONCEPTO BASE: colapsa medidas y marcas, no el tipo —");
  ok('BROCHA SINTÉTICA GOYA 1" -> "BROCHA SINTETICA"', C.conceptoBase('BROCHA SINTÉTICA GOYA 1"') === "BROCHA SINTETICA", C.conceptoBase('BROCHA SINTÉTICA GOYA 1"'));
  ok('BROCHA SINTÉTICA 1/2" -> "BROCHA SINTETICA" (misma base pese a la medida)', C.conceptoBase('BROCHA SINTÉTICA 1/2"') === "BROCHA SINTETICA", C.conceptoBase('BROCHA SINTÉTICA 1/2"'));
  ok("PANEL LED 18W y PANEL LED 24W comparten base", C.conceptoBase("PANEL LED REDONDO 18W") === C.conceptoBase("PANEL LED REDONDO 24W"));
  ok("la medida y el Kelvin no entran en la base", C.conceptoBase("BOMBILLO LED E27 9W 6500K") === "BOMBILLO LED", C.conceptoBase("BOMBILLO LED E27 9W 6500K"));
  ok("tipos distintos NO colapsan (ALAMBRE vs CABLE)", C.conceptoBase("ALAMBRE THHN 12") !== C.conceptoBase("CABLE ENCAUCHETADO 3X12"));

  console.log("— EL CASO BROCHA (caso dorado): dispara la señal —");
  const brocha = [
    { nombre: 'BROCHA SINTÉTICA GOYA 1"', categoria: "HERRAMIENTAS DE PINTURA", familia: "HERRAMIENTAS", id: "b1" },
    { nombre: 'BROCHA SINTÉTICA 1/2"', categoria: "PINTURAS Y ACABADOS", familia: "PINTURAS", id: "b2" },
  ];
  const dup = C.duplicadoEntreCategorias(brocha);
  ok("mismo concepto en dos categorías -> se marca", dup.length >= 1, dup.map((h) => h.detalle));
  ok("el hallazgo apunta al producto y nombra la otra categoría",
     dup[0] && dup[0].p && /HERRAMIENTAS DE PINTURA|PINTURAS Y ACABADOS/.test(dup[0].detalle), dup[0]);
  ok("ninguna de las dos es genérica -> confianza REVISAR (el humano decide cuál es la buena)",
     dup.every((h) => h.confianza === "revisar"), dup.map((h) => h.confianza));

  console.log("— REUSAR vs CREAR (el analog determinista del boolean de la IA) —");
  /* El boolean categoriaNueva lo pone la IA (se verifica en navegador con el
     modelo vivo). Aquí se prueba el detector que lo respalda: un producto casi
     igual a uno existente encuentra su categoría; uno distinto, no. */
  const cat = [
    { nombre: "PANEL LED REDONDO 18W", categoria: "PANELES LED", familia: "ILUMINACIÓN", id: "1" },
    { nombre: "BOMBILLO LED E27 9W", categoria: "BOMBILLOS LED", familia: "ILUMINACIÓN", id: "2" },
    { nombre: "CABLE ENCAUCHETADO 3X12", categoria: "CABLES", familia: "CABLES Y CONDUCTORES", id: "3" },
  ];
  ok("«PANELES LED SLIM» (casi igual) sugiere «PANELES LED» -> reusar", C.categoriasSimilares(cat, "PANELES LED SLIM").includes("PANELES LED"), C.categoriasSimilares(cat, "PANELES LED SLIM"));
  ok("«ADHESIVOS» (nada que ver) no sugiere ninguna existente -> crear", C.categoriasSimilares(cat, "ADHESIVOS").length === 0, C.categoriasSimilares(cat, "ADHESIVOS"));
  ok("familiasSimilares también funciona", C.familiasSimilares(cat, "ILUMINACIÓN DECORATIVA").includes("ILUMINACIÓN"), C.familiasSimilares(cat, "ILUMINACIÓN DECORATIVA"));

  console.log("— AISLAMIENTO POR NEGOCIO (Fase 1b): solo el catálogo dado —");
  ok("las sugerencias salen SOLO del catálogo pasado, no inventadas",
     C.categoriasSimilares(cat, "PANELES LED SLIM").every((c) => cat.some((p) => p.categoria === c)));
  ok("catálogo vacío no sugiere nada (no hay de dónde)", C.categoriasSimilares([], "PANELES LED").length === 0);

  console.log("— CONFIANZA: genérica/material = ALTA y primero —");
  const conGenerica = [
    { nombre: "TUBO CONDUIT EMT 1/2", categoria: "EMT", familia: "CANALIZACIÓN", id: "g1" },
    { nombre: "TUBO CONDUIT PVC 1/2", categoria: "TUBERÍA CONDUIT", familia: "CANALIZACIÓN", id: "g2" },
    { nombre: "TUBO CONDUIT PVC 3/4", categoria: "TUBERÍA CONDUIT", familia: "CANALIZACIÓN", id: "g3" },
  ];
  const dg = C.duplicadoEntreCategorias(conGenerica);
  ok("el cruce con EMT (material) sale con confianza ALTA", dg.some((h) => h.confianza === "alta"), dg.map((h) => h.confianza));
  ok("y va PRIMERO (alta antes que revisar)", dg.length === 0 || dg[0].confianza === "alta", dg[0]);
  ok("el detalle de alta explica que la genérica no clasifica", dg[0] && /no clasifica/.test(dg[0].detalle), dg[0] && dg[0].detalle);

  /* Caso dorado nacido de un bug hallado probando en navegador: con EMPATE 1-1
     entre una categoría propia y una genérica, la genérica NO puede ganar como
     destino — señalaría el producto bien archivado como el sospechoso, al revés. */
  const empate = [
    { nombre: "PANEL LED REDONDO 18W", categoria: "PANELES LED", familia: "ILUMINACIÓN", id: "e1" },
    { nombre: "PANEL LED CUADRADO 24W", categoria: "ELÉCTRICOS", familia: "ILUMINACIÓN", id: "e2" },
  ];
  const de = C.duplicadoEntreCategorias(empate);
  ok("en empate, el sospechoso es el de la categoría GENÉRICA (no al revés)",
     de.length === 1 && de[0].p.id === "e2" && de[0].confianza === "alta", de.map((h) => ({ id: h.p.id, conf: h.confianza })));
  ok("y el destino propuesto es la categoría que sí clasifica", de[0] && /«PANELES LED»/.test(de[0].detalle), de[0] && de[0].detalle);

  console.log("— CATEGORÍAS DELGADAS —");
  const delgadas = [
    { nombre: "PROGRAMADOR DIGITAL", categoria: "PROGRAMADORES", familia: "CONTROL", id: "d1" },
    { nombre: "PROGRAMADOR SEMANAL", categoria: "PROGRAMADORES", familia: "CONTROL", id: "d2" },
    { nombre: "MEDIDOR SOLITARIO", categoria: "MEDIDORES", familia: "CONTROL", id: "d3" },
    { nombre: "PANEL 1", categoria: "PANELES LED", familia: "ILUMINACIÓN", id: "d4" },
    { nombre: "PANEL 2", categoria: "PANELES LED", familia: "ILUMINACIÓN", id: "d5" },
    { nombre: "PANEL 3", categoria: "PANELES LED", familia: "ILUMINACIÓN", id: "d6" },
  ];
  const del = C.categoriasDelgadas(delgadas, 2);
  ok("categoría de 1 producto se marca (MEDIDORES)", del.some((h) => /MEDIDORES/.test(h.detalle)));
  ok("categoría de 2 se marca (PROGRAMADORES)", del.some((h) => /PROGRAMADORES/.test(h.detalle)));
  ok("categoría de 3 NO se marca (PANELES LED)", !del.some((h) => /PANELES LED/.test(h.detalle)));
  ok("la de 1 producto es confianza alta", del.find((h) => /MEDIDORES/.test(h.detalle)).confianza === "alta");

  console.log("— FORMA DE LOS HALLAZGOS: encaja en el panel {tipo, p, detalle} —");
  const todos = C.auditarClasificacion(conGenerica.concat(delgadas));
  ok("cada hallazgo trae tipo, p y detalle", todos.every((h) => h.tipo && h.p && typeof h.detalle === "string"), todos[0]);
  ok("los tipos son los esperados", todos.every((h) => ["Duplicado entre categorías", "Categoría con pocos productos"].includes(h.tipo)));

  console.log("— CATEGORÍAS GEMELAS: preguntar, no crear en silencio —");
  {
    /* CASO DORADO REAL (tanda de Ferretería, 2026-07-31): el asistente creó
       «ACCESORIOS DE CORTINA» teniendo «ACCESORIOS PARA CORTINAS» delante y no
       preguntó. Cualquiera ve que son la misma. */
    ok("el caso real: ACCESORIOS DE CORTINA ≡ ACCESORIOS PARA CORTINAS",
      C.sonGemelas("ACCESORIOS DE CORTINA", "ACCESORIOS PARA CORTINAS"));
    ok("solo el acento: ILUMINACIÓN ≡ ILUMINACION", C.sonGemelas("ILUMINACIÓN", "ILUMINACION"));
    ok("solo el plural: CANAL ≡ CANALES", C.sonGemelas("CANAL", "CANALES"));
    ok("plural en varias palabras: PANELES LED ≡ PANEL LED", C.sonGemelas("PANELES LED", "PANEL LED"));
    ok("vacía + plural: ACCESORIOS DE TUBERIA PVC ≡ ACCESORIOS PARA TUBERIAS PVC",
      C.sonGemelas("ACCESORIOS DE TUBERIA PVC", "ACCESORIOS PARA TUBERIAS PVC"));

    /* NEGATIVOS — que la señal no se abra de más: una categoría MÁS ESPECÍFICA
       no es gemela de la general, aunque compartan raíz. Si esto fallara, el
       asistente fusionaría categorías legítimamente distintas. */
    ok("NEGATIVO: TORNILLOS no es gemela de TORNILLOS DE FIJACION",
      !C.sonGemelas("TORNILLOS", "TORNILLOS DE FIJACION"));
    ok("NEGATIVO: LIJAS no es gemela de LIJAS Y ABRASIVOS",
      !C.sonGemelas("LIJAS", "LIJAS Y ABRASIVOS"));
    ok("NEGATIVO: categorías sin relación no son gemelas",
      !C.sonGemelas("BROCAS", "ABRASIVOS Y DISCOS"));
    ok("NEGATIVO: la misma cadena no es 'gemela' (no hay nada que preguntar)",
      !C.sonGemelas("CORTINAS", "CORTINAS") && !C.sonGemelas("CORTINAS", "cortinas"));
    ok("NEGATIVO: vacías no disparan", !C.sonGemelas("", "ACCESORIOS") && !C.sonGemelas("ACCESORIOS", ""));

    /* La gemela YA EXISTENTE en el catálogo, que es lo que dispara la pregunta. */
    const cat = [{ categoria: "ACCESORIOS PARA CORTINAS" }, { categoria: "BROCAS" }];
    ok("encuentra la gemela existente en el catálogo",
      C.categoriaGemelaExistente(cat, "ACCESORIOS DE CORTINA") === "ACCESORIOS PARA CORTINAS");
    ok("no inventa gemela cuando no la hay", C.categoriaGemelaExistente(cat, "GRIFERIA") === null);

    /* BARRIDO del catálogo ya existente: pares que se colaron antes. */
    const conGemelas = [{ categoria: "ACCESORIOS DE CORTINA" }, { categoria: "ACCESORIOS DE CORTINA" },
      { categoria: "ACCESORIOS PARA CORTINAS" }, { categoria: "BROCAS" }];
    const pares = C.categoriasGemelasDelCatalogo(conGemelas);
    ok("el barrido encuentra el par que ya convive en el catálogo", pares.length === 1, pares);
    ok("el barrido cuenta los productos de cada lado (para decidir cuál sobrevive)",
      pares[0] && pares[0].nA === 2 && pares[0].nB === 1, pares[0]);
    ok("un catálogo sin gemelas devuelve lista vacía",
      C.categoriasGemelasDelCatalogo([{ categoria: "BROCAS" }, { categoria: "GRIFERIA" }]).length === 0);
  }

  console.log("— IN-05-05: misma palabra, misma abreviatura —");
  {
    /* CASO DORADO REAL: la misma copa de cerda entró dos veces con TRUPER
       abreviada de dos formas (TR y TP). Las dos referencias son válidas por
       separado, así que el validador no puede verlo: se guardaron como dos
       productos distintos y nadie avisó. */
    const dos = [
      { nombre: "COPA CERDA METAL TRUPER 1/4X3/4", referencia: "CP-CD-MT-TR-1/4-3/4", marca: "TRUPER" },
      { nombre: "COPA CERDA METAL TRUPER 1/4 X 3/4", referencia: "CP-CD-MT-TP-1/4-3/4", marca: "TRUPER" },
    ];
    ok("deduce la abreviatura que usó cada producto", C.abreviaturaDeMarca(dos[0]) === "TR" && C.abreviaturaDeMarca(dos[1]) === "TP");
    const inc = C.marcasInconsistentes(dos);
    ok("detecta la marca abreviada de dos formas", inc.length === 1 && inc[0].marca === "TRUPER", inc);
    ok("informa cuáles son las dos abreviaturas", inc[0] && inc[0].abreviaturas.join(",") === "TP,TR", inc[0] && inc[0].abreviaturas);
    ok("lista los productos afectados para poder corregirlos", inc[0] && inc[0].productos.length === 2);

    /* NEGATIVOS: coherente no debe dar señal. */
    const coherente = [
      { nombre: "COPA CERDA TRUPER", referencia: "CP-CD-TR", marca: "TRUPER" },
      { nombre: "LLAVE TRUPER 1/2", referencia: "LL-TR-1/2", marca: "TRUPER" },
    ];
    ok("NEGATIVO: la misma abreviatura en dos productos no es inconsistencia", C.marcasInconsistentes(coherente).length === 0);
    ok("NEGATIVO: marcas distintas con abreviaturas distintas es lo correcto",
      C.marcasInconsistentes([{ nombre: "X TRUPER", referencia: "X-TR", marca: "TRUPER" }, { nombre: "Y PAVCO", referencia: "Y-PV", marca: "PAVCO" }]).length === 0);
    ok("NEGATIVO: sin marca no se inventa abreviatura", C.abreviaturaDeMarca({ nombre: "TUBO", referencia: "TB-1/2" }) === null);
    ok("NEGATIVO: un segmento que NO es subsecuencia de la marca no cuenta",
      C.abreviaturaDeMarca({ nombre: "COPA GOYA", referencia: "CP-MT-XZ", marca: "GOYA" }) === null);
    ok("la marca completa como segmento también vale", C.abreviaturaDeMarca({ nombre: "X PAVCO", referencia: "X-PAVCO", marca: "PAVCO" }) === "PAVCO");

    /* El mapa marca -> abreviaturas alimenta el prompt para PREVENIR el caso. */
    const mapa = C.abreviaturasPorMarca(coherente);
    ok("el mapa da una sola abreviatura por marca coherente", mapa.get("TRUPER").size === 1 && [...mapa.get("TRUPER")][0] === "TR");
  }

  console.log("— IN-05-05 EN LA PALABRA DEL PRODUCTO, no solo la marca —");
  {
    /* CASO DORADO REAL de la corrida: el mismo buje quedó como BU y como BJ, y
       SOLDAR como SD y como SO. Igual de grave que el de marca: dos referencias
       válidas por separado para el mismo producto. */
    const dos = [
      { nombre: "BUJE PVC PRESIÓN SOLDAR PAVCO 2x1 1/2", referencia: "BU-PVC-PR-SD-PV-2_1/2", marca: "PAVCO" },
      { nombre: "BUJE PVC PRESIÓN SOLDAR PAVCO 2X1 1/2", referencia: "BJ-PVC-PR-SO-PV-2_1/2", marca: "PAVCO" },
    ];
    const m0 = C.mapaPalabraAbreviatura(dos[0]).map((x) => x.abrev + "=" + x.palabra);
    ok("alinea segmento y palabra EN ORDEN (la referencia sigue al nombre)",
      m0.includes("BU=BUJE") && m0.includes("PR=PRESION") && m0.includes("SD=SOLDAR"), m0);
    const inc = C.palabrasInconsistentes(dos);
    const pal = inc.map((x) => x.palabra);
    ok("detecta BUJE abreviado de dos formas", pal.includes("BUJE"), pal);
    ok("detecta SOLDAR abreviado de dos formas", pal.includes("SOLDAR"), pal);
    const buje = inc.find((x) => x.palabra === "BUJE");
    ok("informa ambas abreviaturas y un ejemplo de cada una",
      buje && buje.abreviaturas.length === 2 && buje.abreviaturas.every((a) => a.ejemplo && a.ejemplo.referencia), buje && buje.abreviaturas);

    /* NEGATIVOS: lo coherente no debe dar señal, y un segmento que no abrevia
       ninguna palabra (una medida, una sigla de material) no se empareja. */
    const coh = [
      { nombre: "BUJE PVC PRESION", referencia: "BU-PVC-PR" },
      { nombre: "BUJE PVC SANITARIO", referencia: "BU-PVC-SN" },
    ];
    ok("NEGATIVO: la misma abreviatura en dos productos no es inconsistencia",
      !C.palabrasInconsistentes(coh).some((x) => x.palabra === "BUJE"));
    ok("NEGATIVO: palabras vacías (DE, PARA) no se emparejan",
      !C.mapaPalabraAbreviatura({ nombre: "TUBO DE PVC PARA AGUA", referencia: "TB-PVC-AG" }).some((x) => ["DE", "PARA"].includes(x.palabra)));
    ok("NEGATIVO: sin referencia o sin nombre no devuelve pares",
      C.mapaPalabraAbreviatura({ nombre: "TUBO" }).length === 0 && C.mapaPalabraAbreviatura({ referencia: "TB-1" }).length === 0);
  }

  console.log("\nRESULTADO: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("ERROR en la batería:", e); process.exit(1); });
