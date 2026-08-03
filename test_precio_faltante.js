/* ============================================================================
   BATERÍA · EL PRECIO ES UN DATO DEL PRODUCTO, NO UN EXTRA.
   ----------------------------------------------------------------------------
   Lo que protege: que no se pueda guardar un producto nuevo sin que nadie haya
   preguntado su precio. Medido en el catálogo real: 183 de 266 sin precio,
   porque el ofrecimiento de calcularlo se podía ignorar.
   Y protege lo contrario también: que «no lo sé» sea una salida legítima —se
   guarda y queda pendiente— y no un motivo para bloquear el producto.
   ============================================================================ */
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  → " + JSON.stringify(x) : "")); } };

(async () => {
  const P = await import("./client/src/lib/precioFaltante.js");
  /* El lector de montos real de la app, inyectado: una sola forma de entender
     un número en toda la aplicación. */
  const { parsearMonto } = await import("./client/src/lib/precio.js");

  const completo = { id: "p1", nombre: "TUBO PVC 1\"", referencia: "TB-PVC-1" };

  console.log("— CUÁNDO SE PREGUNTA —");
  ok("producto completo y sin precio: se pregunta", P.faltaPrecio(completo, {}, null));
  ok("si ya tiene precio guardado: NO se pregunta",
    !P.faltaPrecio(completo, { p1: { precioFinal: 15000 } }, null));
  ok("un precio guardado en cero NO cuenta como precio",
    P.faltaPrecio(completo, { p1: { precioFinal: 0 } }, null));
  ok("si la fila del archivo traía PRECIO_VENTA: NO se pregunta",
    !P.faltaPrecio(completo, {}, { precioVenta: "12900" }));
  ok("una columna de precio vacía no cuenta", P.faltaPrecio(completo, {}, { precioVenta: "   " }));

  console.log("— NO SE PREGUNTA ANTES DE TIEMPO —");
  ok("producto sin nombre todavía: no se pregunta el precio",
    !P.faltaPrecio({ id: "x", nombre: "", referencia: "R" }, {}, null));
  ok("producto sin referencia todavía: tampoco",
    !P.faltaPrecio({ id: "x", nombre: "N", referencia: "" }, {}, null));
  ok("sin producto no revienta", !P.faltaPrecio(null, {}, null) && !P.faltaPrecio(undefined, null, null));

  console.log("— LA PREGUNTA —");
  {
    const q = P.preguntaDePrecio(completo);
    ok("declara su dimensión propia", q.dimensionFaltante === P.DIMENSION_PRECIO);
    ok("nombra el producto en la pregunta", /TUBO PVC/.test(q.pregunta));
    ok("ofrece la salida «no lo sé todavía»", q.opciones.includes(P.NO_LO_SE));
    ok("sin producto, la pregunta sigue siendo legible", /este producto/.test(P.preguntaDePrecio(null).pregunta));
  }

  console.log("— LEER LA RESPUESTA: TRES SALIDAS, NUNCA UNA CUARTA —");
  const leer = (t) => P.leerRespuestaDePrecio(t, parsearMonto);
  ok("un número da precio", leer("15000").estado === "precio" && leer("15000").valor === 15000);
  ok("con puntos de miles también", leer("15.000").estado === "precio" && leer("15.000").valor === 15000);
  ok("con símbolo de peso también", leer("$ 22.700").estado === "precio" && leer("$ 22.700").valor === 22700);
  ok("«no lo sé todavía» deja el producto pendiente", leer(P.NO_LO_SE).estado === "pendiente");
  for (const t of ["no", "No sé", "todavía no", "aún no", "sin precio", "NO LO SE"]) {
    ok("«" + t + "» se entiende como pendiente", leer(t).estado === "pendiente");
  }
  ok("vacío no es «no lo sé»: se vuelve a preguntar", leer("").estado === "nada");
  ok("texto que no es monto: se vuelve a preguntar", leer("carísimo").estado === "nada");
  ok("cero no es un precio válido", leer("0").estado === "nada");
  ok("negativo tampoco", leer("-500").estado === "nada");
  ok("y el motivo se dice, no se calla", typeof leer("carísimo").motivo === "string" && leer("carísimo").motivo.length > 5);

  console.log("— «NO LO SÉ» NO SE CONFUNDE CON UN PRODUCTO —");
  ok("«nogal» NO es «no lo sé» (empieza igual)", !P.esNoLoSe("nogal"));
  ok("«nonio» tampoco", !P.esNoLoSe("nonio"));
  ok("pero «no» solo, sí", P.esNoLoSe("no"));

  console.log("\nRESULTADO precio faltante: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
