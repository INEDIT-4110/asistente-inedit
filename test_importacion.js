/* ============================================================================
   BATERÍA DE IMPORTACIÓN — Fase 6.5
   ----------------------------------------------------------------------------
   Cubre las correcciones puras de la robustez del lote:
     · prevuelo.faltaDiferenciador — "mismo nombre, precio distinto" NO es un
       duplicado a fusionar; se conserva. Mismo nombre + mismo precio SÍ se
       excluye. (Los dos casos dorados que pidió el usuario.)
     · Lote.proximaTanda — el tope del plan es POR TANDA; el excedente no se
       pierde, se retoma. Probado con volumen real (650 líneas).
   Determinista, sin red. ESM importado con import() dinámico, como las demás.
   ============================================================================ */
(async () => {
  const V = await import("./client/src/lib/prevuelo.js");
  const L = await import("./client/src/lib/lote.js");
  let pass = 0, fail = 0;
  const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  -> " + JSON.stringify(x) : "")); } };
  const fila = (descripcion, precioVenta, costoSinIva) => ({ descripcion, precioVenta: precioVenta || "", precio: { costoSinIva: costoSinIva || "" } });
  const tiposDe = (res, i) => res.porFila[i];

  console.log("— CASO DORADO 1: mismo nombre + PRECIO DISTINTO se conserva —");
  {
    // El ejemplo real: BUJE 2\"x1\"1/2 a $2.000 y a $16.800 son DOS productos.
    const res = V.revisar([fila('BUJE 2"x1"1/2', "2000"), fila('BUJE 2"x1"1/2', "16800")]);
    ok("la 2ª se marca faltaDiferenciador", tiposDe(res, 1).includes("faltaDiferenciador"), tiposDe(res, 1));
    ok("la 2ª NO se marca duplicada", !tiposDe(res, 1).includes("duplicada"), tiposDe(res, 1));
    ok("faltaDiferenciador es de AVISO, no de exclusión", V.TIPOS.faltaDiferenciador.accion === "avisar");
    const excluibles = V.tiposExcluiblesPorDefecto(res);
    ok("faltaDiferenciador NO está entre los excluibles por defecto", !excluibles.includes("faltaDiferenciador"), excluibles);
    const fuera = V.indicesAExcluir(res, excluibles);
    ok("la 2ª (precio distinto) NO se excluye: se conserva", !fuera.has(1), [...fuera]);
  }

  console.log("— CASO DORADO 2: mismo nombre + MISMO precio sigue excluible —");
  {
    const res = V.revisar([fila('CODO 4"', "3000"), fila('CODO 4"', "3000")]);
    ok("la 2ª se marca duplicada", tiposDe(res, 1).includes("duplicada"), tiposDe(res, 1));
    ok("la 2ª NO se marca faltaDiferenciador", !tiposDe(res, 1).includes("faltaDiferenciador"), tiposDe(res, 1));
    const fuera = V.indicesAExcluir(res, V.tiposExcluiblesPorDefecto(res));
    ok("la 2ª (duplicado real) SÍ se excluye", fuera.has(1), [...fuera]);
  }

  console.log("— DÍGITOS DEL PRECIO: '16.800' == '16800' (mismo precio) —");
  {
    const res = V.revisar([fila("TEE 1/2", "16.800"), fila("TEE 1/2", "16800")]);
    ok("separadores de miles no cuentan como precio distinto -> duplicada", tiposDe(res, 1).includes("duplicada"), tiposDe(res, 1));
  }

  console.log("— SIN PRECIO EN AMBAS: no hay señal, es duplicado normal —");
  {
    const res = V.revisar([fila("ARANDELA 1/4"), fila("ARANDELA 1/4")]);
    ok("mismo nombre y ninguna con precio -> duplicada (excluible)", tiposDe(res, 1).includes("duplicada"), tiposDe(res, 1));
  }

  console.log("— HUECO REAL DEL EXAMEN 728: precio NO COMPARABLE (una sí, otra no) —");
  {
    /* Caso real: «copa cerda metal truper 1/4 x 3/4», $10.900 frente a sin
       precio. Antes se excluía como duplicada: se perdía un producto real.
       La ausencia de un dato NO es prueba de igualdad. */
    const res = V.revisar([fila("COPA CERDA METAL 1/4", "10900"), fila("COPA CERDA METAL 1/4", "")]);
    ok("una con precio y la otra sin -> faltaDiferenciador (se CONSERVA)", tiposDe(res, 1).includes("faltaDiferenciador"), tiposDe(res, 1));
    ok("y NO se marca duplicada", !tiposDe(res, 1).includes("duplicada"), tiposDe(res, 1));
    const fuera = V.indicesAExcluir(res, V.tiposExcluiblesPorDefecto(res));
    ok("no se excluye", !fuera.has(1), [...fuera]);
    ok("el motivo dice que la falta de dato no prueba igualdad",
      /una trae precio y la otra no/.test((res.hallazgos.find((h) => h.i === 1 && h.tipo === "faltaDiferenciador") || {}).detalle || ""));
  }

  console.log("— SEÑAL POR SKU DE PROVEEDOR (caso observado en el archivo real) —");
  {
    const conSku = (d, p, sku) => ({ ...fila(d, p), sku });
    const res = V.revisar([conSku("BROCA 5/16", "6000", "11591"), conSku("BROCA 5/16", "6000", "")]);
    ok("una con SKU y la otra sin -> faltaDiferenciador", tiposDe(res, 1).includes("faltaDiferenciador"), tiposDe(res, 1));
    const res2 = V.revisar([conSku("BROCA 1/2", "6000", "A1"), conSku("BROCA 1/2", "6000", "B2")]);
    ok("SKU distintos -> faltaDiferenciador", tiposDe(res2, 1).includes("faltaDiferenciador"), tiposDe(res2, 1));
    const res3 = V.revisar([conSku("BROCA 3/8", "6000", "A1"), conSku("BROCA 3/8", "6000", "A1")]);
    ok("mismo SKU y mismo precio -> sigue siendo duplicada", tiposDe(res3, 1).includes("duplicada"), tiposDe(res3, 1));
  }

  console.log("— SEÑAL POR CATEGORÍA: la más DÉBIL, y el motivo PREGUNTA (no afirma) —");
  {
    const conCat = (d, p, cat) => ({ ...fila(d, p), categoria: cat });
    const res = V.revisar([conCat("TAPON PVC 1", "700", "TUBERIA PVC"), conCat("TAPON PVC 1", "700", "ACCESORIOS CORTINAS")]);
    ok("mismo nombre y precio pero categorías distintas -> faltaDiferenciador (se conserva)", tiposDe(res, 1).includes("faltaDiferenciador"), tiposDe(res, 1));
    const det = (res.hallazgos.find((h) => h.i === 1 && h.tipo === "faltaDiferenciador") || {}).detalle || "";
    ok("el motivo PREGUNTA si es error de clasificación, no afirma una intención del negocio",
      /confirma si es un error de clasificación/.test(det) && !/archiv/.test(det), det.slice(0, 90));
    ok("la categoría es la señal más débil (fuerza 1 < precio 3)",
      (res.hallazgos.find((h) => h.i === 1 && h.tipo === "faltaDiferenciador") || {}).fuerza === 1);
    const resPrecio = V.revisar([fila("X", "100"), fila("X", "200")]);
    ok("el precio es la señal más fuerte (fuerza 3)",
      (resPrecio.hallazgos.find((h) => h.i === 1 && h.tipo === "faltaDiferenciador") || {}).fuerza === 3);
  }

  console.log("— EL REPORTE CONTABILIZA LAS EXCLUIDAS (nada fuera del reporte) —");
  {
    const estado = L.estadoNuevo(["linea A", "linea B"], [{ linea: "linea C", motivo: "Repetida" }]);
    ok("estadoNuevo guarda las excluidas sin meterlas en lineas",
      estado.excluidas.length === 1 && estado.lineas.length === 2, { exc: estado.excluidas.length, lin: estado.lineas.length });
    const hojas = L.hojasDelReporte(estado);
    const nombres = hojas.map((h) => h.nombre);
    ok("el reporte trae hoja EXCLUIDAS", nombres.includes("EXCLUIDAS"), nombres);
    ok("y hoja CUADRE", nombres.includes("CUADRE"), nombres);
    const hojaExc = hojas.find((h) => h.nombre === "EXCLUIDAS");
    ok("la excluida aparece con su motivo", hojaExc.filas[0].LINEA === "linea C" && /Repetida/.test(hojaExc.filas[0].MOTIVO), hojaExc.filas[0]);
    const c = L.cuadreDelReporte(estado);
    ok("el cuadre cuenta la excluida dentro del total", c.total === 3 && c.excluidas === 1, c);
    ok("con 2 por procesar y 1 excluida, el cuadre CUADRA", c.porProcesar === 2 && c.cuadra === true, c);
    estado.hechas = [0]; estado.guardados = [{ i: 0, linea: "linea A" }];
    const c2 = L.cuadreDelReporte(estado);
    ok("tras guardar una, sigue cuadrando (1 guardada + 1 por procesar + 1 excluida = 3)",
      c2.guardados === 1 && c2.porProcesar === 1 && c2.contabilizadas === 3 && c2.cuadra === true, c2);
  }

  console.log("— SEÑAL POR COSTO cuando no hay PRECIO_VENTA —");
  {
    const res = V.revisar([fila("NIPLE 1", "", "1000"), fila("NIPLE 1", "", "5000")]);
    ok("costo distinto (sin precioVenta) también dispara faltaDiferenciador", tiposDe(res, 1).includes("faltaDiferenciador"), tiposDe(res, 1));
  }

  console.log("— CONTRA EL CATÁLOGO: mismo nombre, precio distinto -> faltaDiferenciador —");
  {
    const catalogo = [{ id: "p1", nombre: 'BUJE 2"x1"1/2' }];
    const precios = { p1: { precioFinal: 2000 } };
    const resDist = V.revisar([fila('BUJE 2"x1"1/2', "16800")], { catalogo, precios });
    ok("precio distinto al del catálogo -> faltaDiferenciador (no yaEnCatalogo)", tiposDe(resDist, 0).includes("faltaDiferenciador") && !tiposDe(resDist, 0).includes("yaEnCatalogo"), tiposDe(resDist, 0));
    const resIgual = V.revisar([fila('BUJE 2"x1"1/2', "2000")], { catalogo, precios });
    ok("mismo precio que el catálogo -> yaEnCatalogo (excluible)", tiposDe(resIgual, 0).includes("yaEnCatalogo"), tiposDe(resIgual, 0));
  }

  console.log("— PLEGADO DE ACENTOS robusto (regex por fromCharCode) —");
  ok("TUBERÍA == TUBERIA", V.claveComparacion("TUBERÍA") === V.claveComparacion("TUBERIA"));
  ok("ILUMINACIÓN == ILUMINACION", V.claveComparacion("ILUMINACIÓN") === V.claveComparacion("ILUMINACION"));

  console.log("— TOPE POR TANDA (Lote.proximaTanda) con VOLUMEN REAL (650) —");
  {
    const idx = Array.from({ length: 650 }, (_, k) => k);
    const t = L.proximaTanda(idx, 300);
    ok("650 con tope 300 -> tanda de 300", t.length === 300, t.length);
    ok("la tanda son los primeros 300 en orden", t[0] === 0 && t[299] === 299, [t[0], t[299]]);

    // Simula el flujo real: cada corrida toma los primeros LIM de lo que falta.
    let restantes = idx.slice(); const procesados = []; let tandas = 0;
    while (restantes.length && tandas < 100) {
      const paso = L.proximaTanda(restantes, 300);
      procesados.push(...paso);
      restantes = restantes.slice(paso.length);
      tandas++;
    }
    ok("650 en tandas de 300 = 3 tandas (300+300+50)", tandas === 3, tandas);
    ok("procesa las 650 SIN perder ni duplicar", procesados.length === 650 && new Set(procesados).size === 650, procesados.length);
    ok("el orden global se conserva", procesados.every((v, k) => v === k));
  }

  console.log("— proximaTanda: casos borde —");
  {
    const idx = Array.from({ length: 650 }, (_, k) => k);
    ok("tope >= total -> toda la lista", L.proximaTanda(idx, 1000).length === 650);
    ok("tope 0 -> no capa (toda la lista)", L.proximaTanda(idx, 0).length === 650);
    ok("tope NaN -> no capa (toda la lista)", L.proximaTanda(idx, NaN).length === 650);
    ok("tope negativo -> no capa", L.proximaTanda(idx, -5).length === 650);
    ok("lista vacía -> vacía", L.proximaTanda([], 300).length === 0);
    ok("no muta la lista de entrada", (() => { const a = [1, 2, 3, 4, 5]; L.proximaTanda(a, 2); return a.length === 5; })());
  }

  console.log("— EL REPORTE MUESTRA LAS RECLASIFICACIONES, no solo lo nuevo —");
  {
    const estado = L.estadoNuevo(["a", "b", "c"]);
    estado.guardados = [
      { linea: "a", nombre: "BROCA X", referencia: "BR-X", categoriaPropuesta: "FIJACION VARIOS", categoriaFinal: "BROCAS", reclasificada: "a una que ya existía" },
      { linea: "b", nombre: "COSA Y", referencia: "CO-Y", categoriaNueva: true },
      { linea: "c", nombre: "TAL Z", referencia: "TA-Z" },
    ];
    const gu = L.hojasDelReporte(estado).find((h) => h.nombre === "GUARDADOS");
    ok("el encabezado trae las columnas de reclasificación",
      ["CATEGORIA_DEL_ARCHIVO", "RECLASIFICADO_A", "RECLASIFICACION"].every((c) => gu.header.includes(c)), gu.header);
    ok("se ve qué proponía el archivo y dónde acabó",
      gu.filas[0].CATEGORIA_DEL_ARCHIVO === "FIJACION VARIOS" && gu.filas[0].RECLASIFICADO_A === "BROCAS", gu.filas[0]);
    ok("se distingue reutilizar una existente de crear una nueva",
      /ya existía/.test(gu.filas[0].RECLASIFICACION), gu.filas[0].RECLASIFICACION);
    ok("un producto NO reclasificado deja esas columnas vacías",
      gu.filas[2].CATEGORIA_DEL_ARCHIVO === "" && gu.filas[2].RECLASIFICACION === "", gu.filas[2]);
    ok("categoría nueva sigue marcándose aparte", gu.filas[1].CATEGORIA_NUEVA === "sí", gu.filas[1]);
  }

  console.log("— AGRUPAR PENDIENTES por señal estructurada (el bug del examen 728) —");
  {
    /* Caso REAL del examen: seis lijas, seis preguntas redactadas distinto y seis
       juegos de opciones distintos, pero la MISMA duda. Antes: 6 grupos. */
    const lijas = [
      { linea: "LIJA #100", pregunta: "Veo que es lija #100. ¿Es de papel o de tela?", opciones: ["Papel", "Tela"], dimensionFaltante: "material", categoria: "ABRASIVOS Y DISCOS" },
      { linea: "LIJA #120", pregunta: "Tengo casi todo para tu lija #120. Solo confirma el tipo.", opciones: ["Lija de papel", "Lija de tela", "No sé"], dimensionFaltante: "material", categoria: "ABRASIVOS Y DISCOS" },
      { linea: "LIJA #150", pregunta: "Entendido: LIJA #150. Necesito el tipo.", opciones: ["Papel (hoja)", "Malla abrasiva"], dimensionFaltante: "material", categoria: "ABRASIVOS Y DISCOS" },
    ];
    const g1 = L.agruparPendientes(lijas);
    ok("tres preguntas redactadas distinto con la misma dimensión -> UN grupo", g1.length === 1, g1.map((x) => x.items.length));
    ok("el grupo conserva la dimensión y la categoría", g1[0].dimension === "material" && /ABRASIVOS/.test(g1[0].categoria), g1[0]);

    /* La CATEGORÍA no se puede omitir: "falta material" de una lija no es la
       misma pregunta que "falta material" de una tubería. */
    const mezcla = [...lijas, { linea: "TUBO 1/2", pregunta: "¿De qué material es el tubo?", opciones: ["PVC", "Galvanizado"], dimensionFaltante: "material", categoria: "TUBERIA PVC PRESION" }];
    const g2 = L.agruparPendientes(mezcla);
    ok("misma dimensión pero categoría distinta -> grupos SEPARADOS", g2.length === 2, g2.map((x) => x.categoria + ":" + x.items.length));

    /* Dimensiones distintas dentro de la misma categoría tampoco se mezclan. */
    const dims = [
      { linea: "A", pregunta: "p1", dimensionFaltante: "material", categoria: "BROCAS" },
      { linea: "B", pregunta: "p2", dimensionFaltante: "medida", categoria: "BROCAS" },
    ];
    ok("misma categoría con dimensiones distintas -> grupos separados", L.agruparPendientes(dims).length === 2);

    /* Sin la señal se cae al texto: peor agrupación, pero nada se pierde. */
    const viejas = [
      { linea: "X", pregunta: "misma pregunta exacta" },
      { linea: "Y", pregunta: "misma pregunta exacta" },
      { linea: "Z", pregunta: "otra pregunta" },
    ];
    const g3 = L.agruparPendientes(viejas);
    ok("sin dimensionFaltante cae al texto y NO pierde pendientes", g3.length === 2 && g3[0].items.length === 2, g3.map((x) => x.items.length));
    ok("ninguna pendiente se pierde al agrupar",
      L.agruparPendientes(mezcla).reduce((a, x) => a + x.items.length, 0) === mezcla.length);
    ok("los grupos vienen ordenados de mayor a menor", g2[0].items.length >= g2[1].items.length);
  }

  /* --------------------------------------------------------------------------
     ARRASTRE DE PENDIENTES AL EMPEZAR OTRA TANDA.
     La resolución masiva reenvía UN grupo y arranca un lote nuevo. Si el estado
     nuevo nace vacío, las pendientes de los demás grupos —y las categorías que
     la compuerta retiene— desaparecen. Con 320 grupos reales, resolver el
     primero borraba los otros 319 y las 45 categorías por aprobar pasaban a
     «ninguna»: trabajo ya pagado, perdido por pulsar un botón.
  -------------------------------------------------------------------------- */
  {
    const previo = { pendientes: [
      { i: 1, linea: "LIJA #100", dimensionFaltante: "material" },
      { i: 2, linea: "TUBO PVC 1\"", dimensionFaltante: "medida" },
      { i: 3, linea: "CLAVO 2\"", dimensionFaltante: "categoria_nueva_propuesta", categoriaPropuesta: "CLAVOS" },
    ] };
    const vivas = L.pendientesQueSiguenVivas(previo, ["TUBO PVC 1\" — medida 1\""]);
    ok("la pendiente cuya línea NO va en esta tanda se conserva", vivas.length === 2);
    ok("la categoría retenida por la compuerta sobrevive al lote nuevo",
      vivas.some((p) => p.dimensionFaltante === "categoria_nueva_propuesta"));
    ok("la que SÍ se reenvía no se arrastra (volvería duplicada)",
      !vivas.some((p) => /TUBO PVC/.test(p.linea)));
    ok("lo arrastrado queda marcado como de otra tanda", vivas.every((p) => p.deOtraTanda === true));
    ok("sin estado previo no arrastra nada y no revienta",
      L.pendientesQueSiguenVivas(null, ["X"]).length === 0 && L.pendientesQueSiguenVivas({}, ["X"]).length === 0);
    /* La comparación pliega acentos y espacios, igual que el resto del módulo:
       si no, la misma línea reenviada se arrastraría además de reprocesarse. */
    ok("reconoce la línea reenviada aunque cambien acentos o espacios",
      L.pendientesQueSiguenVivas({ pendientes: [{ linea: "TUBÓN  PVC" }] }, ["TUBON PVC"]).length === 0);

    /* Y lo que arrastra NO puede contaminar el conteo de la tanda nueva: las
       arrastradas conservan el índice de la lista anterior, que aquí no
       significa nada. Contarlo dejaba líneas nuevas sin procesar y en silencio:
       101 líneas con 458 arrastradas se quedaron en 40. */
    const conArrastre = {
      lineas: ["A", "B", "C"], hechas: [], errores: [],
      pendientes: [
        { i: 0, linea: "de otra lista", deOtraTanda: true },
        { i: 1, linea: "de otra lista tambien", deOtraTanda: true },
        { i: 2, linea: "B", },                       // esta SÍ es de esta tanda
      ],
    };
    const porHacer = L.indicesPorProcesar(conArrastre);
    ok("las arrastradas no bloquean índices de la tanda nueva",
      porHacer.length === 2 && porHacer.includes(0) && porHacer.includes(1), porHacer);
    ok("la pendiente de ESTA tanda sí bloquea el suyo", !porHacer.includes(2));
    ok("sin arrastre el conteo no cambia",
      L.indicesPorProcesar({ lineas: ["A", "B"], hechas: [0], pendientes: [], errores: [] }).length === 1);

    /* Una línea puede llevar YA una respuesta de una ronda anterior. Cortando
       solo en el primer guion, la pendiente vieja se arrastraba además de
       reprocesarse: el mismo producto, dos veces en la cola. 38 de 102 reales. */
    const variasRondas = { pendientes: [
      { linea: "ACOPLE LARGO — material PVC" },
      { linea: "ACOPLE LARGO" },
      { linea: "OTRA COSA" },
    ] };
    const vivas2 = L.pendientesQueSiguenVivas(variasRondas, ['ACOPLE LARGO — material PVC — medida 1/2"']);
    ok("la pendiente con una respuesta ya pegada NO se arrastra al reenviarla",
      !vivas2.some((p) => /material PVC/.test(p.linea)), vivas2.map((p) => p.linea));
    ok("tampoco su forma original, más corta",
      !vivas2.some((p) => p.linea === "ACOPLE LARGO"));
    ok("y lo que no viaja sigue conservándose", vivas2.length === 1 && vivas2[0].linea === "OTRA COSA");
  }

  /* --------------------------------------------------------------------------
     VOCABULARIO CERRADO DE `dimensionFaltante`.
     RULE_BASE se lo exige al modelo; el cliente no lo comprobaba. En las 728 de
     Ferretería llegaron 1 `diferenciador` (a medias) y 10 sin declarar, y las 11
     cayeron al agrupamiento por texto — el que no agrupa.
  -------------------------------------------------------------------------- */
  {
    const n = L.dimensionNormalizada;
    ok("deja pasar las del vocabulario", n("material") === "material" && n("uso") === "uso");
    ok("tolera mayúsculas, espacios y acentos", n("  MEDIDA ") === "medida" && n("categoría gemela") === "categoria_gemela");
    ok("completa la etiqueta a medias cuando NO hay ambigüedad",
      n("diferenciador") === "diferenciador_nombre_repetido");
    ok("NO adivina cuando el prefijo encaja en dos (categoria_*)", n("categoria") === "");
    ok("una etiqueta inventada no entra al vocabulario", n("color") === "" && n("precio") === "");
    ok("vacío o ausente sigue siendo vacío", n("") === "" && n(null) === "" && n(undefined) === "");
    ok("todas las del vocabulario se normalizan a sí mismas",
      L.DIMENSIONES.every((d) => n(d) === d), L.DIMENSIONES.length);

    /* El efecto real: dos pendientes de la misma categoría, una con la etiqueta
       completa y otra a medias, tienen que caer en UN grupo, no en dos. */
    const mixto = [
      { linea: "A", pregunta: "distinta prosa 1", dimensionFaltante: "diferenciador_nombre_repetido", categoria: "BROCAS" },
      { linea: "B", pregunta: "distinta prosa 2", dimensionFaltante: "diferenciador", categoria: "BROCAS" },
    ];
    ok("la etiqueta a medias agrupa con la completa (antes: dos grupos)",
      L.agruparPendientes(mixto).length === 1);
  }

  /* --------------------------------------------------------------------------
     LA PROCEDENCIA LLEGA AL REPORTE.
     De nada sirve anotar de dónde salió un dato si el archivo que el dueño
     descarga no lo dice: ahí es donde lo va a revisar.
  -------------------------------------------------------------------------- */
  {
    const est = {
      lineas: ["A"], hechas: [0], pendientes: [], errores: [], excluidas: [],
      guardados: [{ i: 0, linea: 'TUBO 1"', nombre: 'TUBO PVC 1"', referencia: "TB-PVC-1",
        procedencia: "material: web (https://pavco.com.co/x)" }],
    };
    const g = L.hojasDelReporte(est).find((h) => h.nombre === "GUARDADOS");
    ok("GUARDADOS lleva la columna PROCEDENCIA_DE_DATOS", g.header.includes("PROCEDENCIA_DE_DATOS"));
    ok("y trae el valor del producto", /pavco/.test(g.filas[0].PROCEDENCIA_DE_DATOS));
    const sinProc = L.hojasDelReporte({ ...est, guardados: [{ nombre: "X" }] })
      .find((h) => h.nombre === "GUARDADOS");
    ok("un producto sin procedencia deja la celda vacía, no undefined",
      sinProc.filas[0].PROCEDENCIA_DE_DATOS === "");
  }

  console.log("— EL CUADRE DE LA TANDA NO MEZCLA LO HEREDADO —");
  {
    /* El bug medido: se suben 26 líneas y el reporte dice 36, porque contaba
       las pendientes heredadas de tandas anteriores contra un total que solo
       cuenta las líneas de ESTA. En producción: 6 líneas, 25 pendientes. */
    const estado = {
      lineas: ["a", "b", "c", "d", "e", "f"],
      guardados: [{ linea: "a" }, { linea: "b" }],
      pendientes: [
        { linea: "c", i: 2 }, { linea: "d", i: 3 },
        { linea: "vieja1", deOtraTanda: true }, { linea: "vieja2", deOtraTanda: true },
        { linea: "vieja3", deOtraTanda: true },
      ],
      errores: [{ linea: "e" }], excluidas: [{ linea: "f" }], hechas: [0, 1],
    };
    const p = L.pendientesPartidas(estado);
    ok("las pendientes se parten en dos clases", p.deEstaTanda.length === 2 && p.deOtrasTandas.length === 3);
    const r = L.resumenParaRetomar(estado);
    ok("el resumen cuenta solo las pendientes de ESTA tanda", r.pendientes === 2, r.pendientes);
    ok("y reporta las heredadas aparte, no las esconde", r.heredadas === 3);
    ok("el total sigue siendo lo que se subió", r.total === 6);
  }
  {
    /* Sin heredadas, todo sigue igual que antes: el arreglo no cambia el caso
       normal, que es donde una corrección así suele romper algo. */
    const simple = { lineas: ["a", "b"], guardados: [{ linea: "a" }], pendientes: [{ linea: "b", i: 1 }], errores: [], excluidas: [], hechas: [0] };
    ok("una tanda sin heredadas informa cero", L.resumenParaRetomar(simple).heredadas === 0);
    ok("y sus pendientes siguen contándose igual que antes", L.resumenParaRetomar(simple).pendientes === 1);
    ok("un estado vacío no revienta", L.resumenParaRetomar({}).total === 0);
    ok("partir pendientes de un estado nulo devuelve dos listas vacías",
      L.pendientesPartidas(null).deEstaTanda.length === 0 && L.pendientesPartidas(null).deOtrasTandas.length === 0);
    /* El cuadre sigue siendo el que ya existía: `cuadreDelReporte`. No se creó
       uno nuevo — sería la segunda fuente que este mismo ciclo enseñó a evitar. */
    ok("el cuadre del reporte sigue funcionando y es el único",
      typeof L.cuadreDelReporte === "function" && L.cuadreDeTanda === undefined);
  }

  console.log("— EL PRECIO DEL ARCHIVO SOBREVIVE A LA RONDA DE PREGUNTAS —");
  {
    /* El bug medido: el dueño pone el precio en su Excel, el asistente pregunta
       el material, y al responder el precio ya no está — porque la línea se
       reenvía como TEXTO y `datosFila` se reconstruye por posición. */
    const datosPrevios = [
      { precioVenta: "12400", cantidadInicial: "20", categoria: "LIJAS" },
      { precioVenta: "8900", cantidadInicial: "5", categoria: "LIJAS" },
    ];
    const grupo = { items: [{ i: 0, linea: "LIJA 100" }, { i: 1, linea: "LIJA 150" }] };
    const heredados = L.datosPorLineaReenviada(grupo, datosPrevios, "tela");
    ok("se guarda un dato por cada línea reenviada", Object.keys(heredados).length === 2);

    /* La ronda siguiente: solo esas dos líneas, sin columnas. */
    const lineasNuevas = ["LIJA 100 — tela", "LIJA 150 — tela"];
    const r = L.datosFilaConHerencia(lineasNuevas, [], heredados);
    ok("el precio del archivo sigue ahí tras responder", r[0].precioVenta === "12400", r[0]);
    ok("y la cantidad también", r[0].cantidadInicial === "20");
    ok("y la categoría que traía el archivo", r[0].categoria === "LIJAS");
    ok("cada línea recupera LO SUYO, no la de al lado", r[1].precioVenta === "8900", r[1]);
  }
  {
    /* La posición cambia entre rondas —solo se reenvía un grupo—, y emparejar
       por posición fue justo el error. Se comprueba con el orden invertido. */
    const datos = [{ precioVenta: "100" }, { precioVenta: "200" }];
    const grupo = { items: [{ i: 1, linea: "B" }, { i: 0, linea: "A" }] };
    const h = L.datosPorLineaReenviada(grupo, datos, "x");
    const r = L.datosFilaConHerencia(["A — x", "B — x"], [], h);
    ok("empareja por LÍNEA, no por posición", r[0].precioVenta === "100" && r[1].precioVenta === "200", r);
  }
  {
    /* Un dato nuevo del archivo manda sobre el heredado; una celda vacía no
       borra lo que ya había — la misma regla que el upsert. */
    const h = { [L.claveComparacionExportada ? "" : ""]: null };
    const heredados = L.datosPorLineaReenviada({ items: [{ i: 0, linea: "X" }] }, [{ precioVenta: "100", cantidadInicial: "9" }], "y");
    const conNuevo = L.datosFilaConHerencia(["X — y"], [{ precioVenta: "555", cantidadInicial: "" }], heredados);
    ok("un precio nuevo del archivo pisa al heredado", conNuevo[0].precioVenta === "555");
    ok("pero una celda vacía NO borra lo heredado", conNuevo[0].cantidadInicial === "9", conNuevo[0]);
    ok("sin herencia devuelve lo del archivo tal cual",
      L.datosFilaConHerencia(["Z"], [{ precioVenta: "7" }], {})[0].precioVenta === "7");
    ok("sin nada, no inventa datos", L.datosFilaConHerencia(["Z"], [], {})[0] === null);
    ok("listas vacías no revientan", L.datosFilaConHerencia(null, null, null).length === 0);
    ok("un grupo sin datos previos no hereda nada", Object.keys(L.datosPorLineaReenviada({ items: [{ i: 0, linea: "A" }] }, [], "x")).length === 0);
  }

  console.log("\nRESULTADO importación: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
