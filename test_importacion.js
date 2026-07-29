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

  console.log("\nRESULTADO importación: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
