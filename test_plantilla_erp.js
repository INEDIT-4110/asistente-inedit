/* ============================================================================
   BATERÍA · LA PLANTILLA ADMITE EL ARCHIVO REAL DEL ERP.
   ----------------------------------------------------------------------------
   Lo que protege: que un archivo del negocio pase por la plantilla SIN PERDER
   columnas. La plantilla estructurada nunca tuvo precio, costo, inventario ni
   unidad de medida — así que el archivo real del ERP, que sí las trae, perdía
   justo lo que el mostrador usa a diario.

   Se prueba contra el archivo REAL (737 filas) cuando está disponible, no solo
   contra un ejemplo inventado: un alias que no cubra la forma exacta del
   encabezado del ERP («COSTO UNITARIO» con espacio, no «COSTO_UNITARIO») pasa
   cualquier prueba de laboratorio y falla con el archivo de verdad.
   ============================================================================ */
const fs = require("fs");
const XLSX = require("xlsx");
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  → " + JSON.stringify(x) : "")); } };

(async () => {
  const P = await import("./client/src/lib/plantillas.js");

  console.log("— LA PLANTILLA LLEVA LAS CINCO COLUMNAS QUE FALTABAN —");
  const cols = P.columnasDe(false);
  for (const c of P.COLUMNAS_NUEVAS) ok("la plantilla incluye " + c, cols.includes(c));
  ok("y la columna ID, que es la llave del upsert", cols.includes("ID"));
  ok("el ID va primero, donde se ve", cols[0] === "ID");
  ok("la versión con precio conserva las de la calculadora",
    P.columnasDe(true).includes("COSTO_SIN_IVA") && P.columnasDe(true).includes("MARGEN_OBJETIVO_%"));
  ok("COSTO_UNITARIO y COSTO_SIN_IVA son columnas DISTINTAS (una es del ERP, otra de la calculadora)",
    cols.includes("COSTO_UNITARIO") && !cols.includes("COSTO_SIN_IVA"));

  console.log("— LOS ENCABEZADOS DEL ERP SE RECONOCEN TAL CUAL —");
  {
    /* La forma exacta del archivo real: con espacios, sin guion bajo. */
    const libro = { SheetNames: ["h"], Sheets: { h: XLSX.utils.json_to_sheet([{
      "NOMBRE": "TUBO PVC 1\"", "CATEGORIA": "TUBERÍA DE PRESIÓN", "REFERENCIA": "TB-PVC-1",
      "PRECIO_VENTA": 15000, "COSTO UNITARIO": 9000, "VENTA EN NEGATIVO": "NO",
      "UNIDAD DE MEDIDA": "UND", "CANTIDAD INICIAL": 12 }]) } };
    const r = P.leerLibro(libro, XLSX);
    ok("lee la hoja aunque la columna se llame NOMBRE y no DESCRIPCION", !r.error && r.filas.length === 1);
    const f = r.filas[0];
    ok("el nombre entra como descripción del producto", f.descripcion === "TUBO PVC 1\"");
    ok("la referencia se lee", f.referencia === "TB-PVC-1");
    ok("PRECIO_VENTA se lee", f.precioVenta === "15000");
    ok("«COSTO UNITARIO» con espacio se lee", f.costoUnitario === "9000");
    ok("«VENTA EN NEGATIVO» con espacios se lee", f.ventaEnNegativo === "NO");
    ok("«UNIDAD DE MEDIDA» con espacios se lee", f.unidadMedida === "UND");
    ok("«CANTIDAD INICIAL» con espacio se lee", f.cantidadInicial === "12");
    ok("el precio de venta NO se cuela como costo de la calculadora",
      f.precio.costoSinIva === "" , f.precio);
  }

  console.log("— EL ID VIAJA EN LA FILA —");
  {
    const ID = "IN-" + "A".repeat(22);
    const libro = { SheetNames: ["h"], Sheets: { h: XLSX.utils.json_to_sheet([
      { "ID": ID, "NOMBRE": "X", "CATEGORIA": "C" }, { "ID": "", "NOMBRE": "Y", "CATEGORIA": "C" }]) } };
    const r = P.leerLibro(libro, XLSX);
    ok("una fila con ID lo conserva", r.filas[0].idInterno === ID);
    ok("una fila sin ID lo deja vacío (es un producto nuevo)", r.filas[1].idInterno === "");
  }

  console.log("— CONTRA UN ARCHIVO CON LAS FORMAS DEL ERP —");
  {
    /* ESTE BLOQUE NO SE SALTA NUNCA.

       Antes dependía de un archivo en la carpeta Descargas de una máquina, y
       cuando ese archivo dejó de estar, la prueba siguió en VERDE sin haber
       comprobado nada: siete comprobaciones desaparecieron y el resultado no lo
       dijo. Pasar en verde sin probar es peor que fallar — falla el día que
       alguien confía en el número.

       El fixture vive en el repo, así que quien clone lo tiene. Lleva las FORMAS
       exactas del archivo del ERP —encabezados con espacio en vez de guion bajo,
       PRECIO_VENTA en cero, tildes, Ñ y un número mixto— con datos inventados:
       lo que hay que proteger es la forma, y el catálogo comercial no tiene por
       qué vivir en git. */
    const FIXTURE = "test/fixtures/erp_formas.xlsx";
    ok("el fixture del ERP está en el repo (si falta, esta prueba NO puede pasar)", fs.existsSync(FIXTURE), FIXTURE);
    if (!fs.existsSync(FIXTURE)) {
      console.log("\n  Sin el fixture no hay nada que comprobar. Regenéralo o restaura el archivo.");
      console.log("\nRESULTADO plantilla ERP: " + pass + " ✓ / " + (fail + 1) + " ✗");
      process.exit(1);
    }
    const libro = XLSX.read(fs.readFileSync(FIXTURE), { type: "buffer", codepage: 65001 });
    const r = P.leerLibro(libro, XLSX);
    ok("la plantilla lo lee sin error", !r.error, r.error);
    ok("lee las 5 filas", r.filas.length === 5, r.filas.length);
    const con = (c) => r.filas.filter((f) => String(f[c] || "").trim()).length;
    ok("«COSTO UNITARIO» con espacio se reconoce", con("costoUnitario") === 1, con("costoUnitario"));
    ok("«VENTA EN NEGATIVO» con espacios", con("ventaEnNegativo") === 5);
    ok("«UNIDAD DE MEDIDA» con espacios", con("unidadMedida") === 5);
    /* Las 5 traen cantidad, y una de ellas es CERO — que es un dato, no su
       ausencia: «confirmado en cero» no es lo mismo que «nunca se contó», y esa
       distinción es de la Fase 6. Si el lector tratara el 0 como vacío, este
       número bajaría a 4 y el producto perdería su conteo. */
    ok("«CANTIDAD INICIAL» con espacio se reconoce en las 5", con("cantidadInicial") === 5, con("cantidadInicial"));
    ok("y el CERO se conserva como dato, no se pierde como vacío",
      r.filas.some((f) => String(f.cantidadInicial) === "0"), r.filas.map((f) => f.cantidadInicial));
    ok("los 3 con precio real se leen", con("precioVenta") === 3, con("precioVenta"));
    ok("y los 2 con PRECIO_VENTA=0 quedan SIN precio, no con precio cero",
      r.filas.filter((f) => String(f.precioVenta || "").trim() === "").length === 2);
    ok("la Ñ sobrevive a la lectura", r.filas.some((f) => /UÑA/.test(f.descripcion)));
    ok("las tildes también", r.filas.some((f) => /PRESIÓN/.test(f.categoria)));
    ok("el número mixto llega entero al nombre", r.filas.some((f) => /1" 1\/2/.test(f.descripcion)));
    ok("una fila con ID lo conserva y las demás lo dejan vacío",
      r.filas.filter((f) => String(f.idInterno || "").trim()).length === 1);
  }

  console.log("— Y CONTRA EL ARCHIVO REAL, SI ESTÁ (cobertura extra) —");
  const RUTA = "C:/Users/sebas/Downloads/FERRETERIA_INEDIT_+700.xlsx";
  if (!fs.existsSync(RUTA)) {
    /* Aquí SÍ se puede omitir sin mentir: lo que este bloque añade ya está
       cubierto por el fixture. Lo que aporta es el volumen real, y se dice que
       no se comprobó en vez de contarlo como una prueba superada. */
    console.log("  · el archivo real no está en disco: no se comprueba el volumen (las formas ya se probaron arriba)");
  } else {
    const libro = XLSX.read(fs.readFileSync(RUTA), { type: "buffer" });
    const r = P.leerLibro(libro, XLSX);
    ok("la plantilla lo lee sin error", !r.error, r.error);
    ok("lee las 737 filas, ninguna se pierde", r.filas.length === 737, r.filas.length);
    const con = (c) => r.filas.filter((f) => String(f[c] || "").trim()).length;
    ok("conserva las 737 referencias", con("referencia") === 737, con("referencia"));
    ok("conserva los 490 precios REALES (un cero no es un precio)", con("precioVenta") === 490, con("precioVenta"));
    ok("los 247 con PRECIO_VENTA=0 quedan SIN precio, no con precio cero",
      r.filas.filter((f) => String(f.precioVenta || "").trim() === "").length === 247);
    ok("conserva la unidad de medida de todas", con("unidadMedida") === 737, con("unidadMedida"));
    ok("y la categoría de todas", con("categoria") === 737, con("categoria"));
    /* Ninguna referencia repetida: es la unicidad del estándar. */
    const refs = new Map();
    for (const f of r.filas) refs.set(f.referencia, (refs.get(f.referencia) || 0) + 1);
    ok("sin referencias duplicadas", [...refs.values()].filter((n) => n > 1).length === 0);
  }

  console.log("\nRESULTADO plantilla ERP: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
