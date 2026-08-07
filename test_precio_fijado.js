/* ============================================================================
   BATERÍA · EL PRECIO DEL DUEÑO NO SE PISA EN SILENCIO.
   ----------------------------------------------------------------------------
   Lo que protege: que recalcular —en un producto o en una categoría entera— no
   borre un precio negociado ni el que vino del ERP sin que nadie se entere.

   La prueba que más importa es la de compatibilidad: los 490 registros que ya
   están escritos en producción traen `origen: "importado"`, y los que escribió
   la calculadora no traen nada. Los dos casos tienen que leerse bien SIN
   tocarlos.
   ============================================================================ */
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  → " + JSON.stringify(x) : "")); } };

(async () => {
  const P = await import("./client/src/lib/precioFijado.js");
  const B = await import("./client/src/lib/bitacora.js");

  /* Tal como están escritos hoy en la base, sin retocarlos. */
  const DEL_ERP = { idProducto: "p1", precioFinal: 22700, decision: "IMPORTADO", origen: "importado", calculadoEn: 1 };
  const CALCULADO = { idProducto: "p2", precioFinal: 15000, decision: "PRECIO PROTEGIDO", calculadoEn: 1 };

  console.log("— SE LEE LO QUE YA ESTÁ ESCRITO, SIN RENOMBRARLO —");
  {
    ok("el precio del ERP se reconoce por la marca que ya tiene", P.origenDe(DEL_ERP) === P.POR_ARCHIVO);
    ok("y está protegido", P.esProtegido(DEL_ERP));
    ok("un registro viejo sin marca se lee como calculado", P.origenDe(CALCULADO) === P.POR_CALCULO);
    ok("y NO está protegido: recalcular es su función", !P.esProtegido(CALCULADO));
    ok("no haber precio no es estar protegido", !P.esProtegido(null));
  }

  console.log("— UN PRECIO CALCULADO SE RECALCULA SOLO —");
  {
    const plan = P.planearRecalculo(CALCULADO, 16000);
    ok("se puede escribir sin preguntar", plan.accion === "escribe");
    ok("dice cuánto sube en pesos", plan.diferencia === 1000);
    ok("y en porcentaje", plan.pct === 6.7, plan.pct);
    const r = P.aplicarRecalculo(plan, { idProducto: "p2" });
    ok("se escribe", r.ok && r.escribir && r.registro.precioFinal === 16000);
    ok("y no deja rastro de pisado, porque no pisó nada protegido", r.registro.pisoA === undefined);
  }

  console.log("— UN PRECIO PROTEGIDO NO SE PISA SOLO —");
  {
    const plan = P.planearRecalculo(DEL_ERP, 25000);
    ok("hay que confirmarlo", plan.accion === "confirma");
    ok("y se dice de dónde venía el que hay", /archivo del ERP/.test(plan.motivo));
    const sin = P.aplicarRecalculo(plan, { idProducto: "p1" });
    ok("sin confirmar NO se escribe", !sin.ok && sin.escribir === false);
    ok("y se dice que falta confirmar, no que falló", sin.requiereConfirmacion === true);

    const con = P.aplicarRecalculo(plan, { idProducto: "p1" }, { confirmado: true, quien: "sebastián", motivo: "subió el proveedor", ahora: 9000 });
    ok("confirmado sí se escribe", con.ok && con.escribir && con.registro.precioFinal === 25000);
    ok("y queda escrito a qué precio pisó", con.registro.pisoA.precio === 22700);
    ok("y de qué origen venía", con.registro.pisoA.origen === "importado");
    ok("con quién lo autorizó", con.registro.quien === "sebastián");
    ok("y por qué", con.registro.motivo === "subió el proveedor");
    ok("lo que queda ya es un precio calculado", con.registro.origen === P.POR_CALCULO);
  }
  {
    /* El precio del dueño se protege igual que el del archivo, pero se nombra
       distinto: en el mensaje importa de quién era. */
    const d = P.registroDelDueno({ idProducto: "p3", precio: 30000, quien: "sebastián" });
    ok("un precio puesto a mano nace protegido", d.ok && P.esProtegido(d.registro));
    const plan = P.planearRecalculo(d.registro, 28000);
    ok("y recalcular sobre él pide confirmación", plan.accion === "confirma");
    ok("diciendo que lo puso el dueño", /lo puso el dueño/.test(plan.motivo));
    ok("un precio en cero no se acepta", !P.registroDelDueno({ idProducto: "p", precio: 0 }).ok);
    ok("ni un texto", !P.registroDelDueno({ idProducto: "p", precio: "carísimo" }).ok);
  }

  console.log("— EL MISMO NÚMERO NO ES UN CAMBIO —");
  {
    const plan = P.planearRecalculo(DEL_ERP, 22700);
    ok("recalcular y dar lo mismo no pide nada", plan.accion === "igual");
    ok("y no escribe", P.aplicarRecalculo(plan, {}).escribir === false);
    ok("pero tampoco es un error", P.aplicarRecalculo(plan, {}).ok === true);
    /* Los decimales de la calculadora no pueden inventar un cambio. */
    ok("22700,4 es el mismo precio que 22700", P.planearRecalculo(DEL_ERP, 22700.4).accion === "igual");
    ok("22700,6 ya es otro (redondea a 22701)", P.planearRecalculo(DEL_ERP, 22700.6).accion === "confirma");
  }

  console.log("— SIN PRECIO PREVIO NO HAY NADA QUE PROTEGER —");
  {
    const plan = P.planearRecalculo(null, 12000);
    ok("se escribe directo", plan.accion === "escribe");
    ok("y se dice que no tenía precio", /no tenía precio/.test(plan.motivo));
    ok("el texto no inventa un porcentaje sobre nada", /no tenía precio/.test(P.legible(plan)));
    ok("un cálculo que no dio precio no escribe nada", P.planearRecalculo(DEL_ERP, 0).accion === "nada");
    ok("ni uno negativo", P.planearRecalculo(DEL_ERP, -5).accion === "nada");
    ok("ni un NaN", P.planearRecalculo(DEL_ERP, "abc").accion === "nada");
  }

  console.log("— EL CAMBIO QUEDA EN LA BITÁCORA —");
  {
    const plan = P.planearRecalculo(DEL_ERP, 25000);
    const cambios = P.cambiosDeBitacora(plan);
    ok("el precio cambia como cualquier otro campo", cambios[0].campo === "precio");
    ok("de cuánto a cuánto", cambios[0].de === 22700 && cambios[0].a === 25000);
    const a = B.anotar({ idInterno: "IN-" + "A".repeat(22), cambios, origen: "edicion-manual", quien: "sebastián", ahora: 1 });
    ok("la bitácora lo acepta", a.ok);
    ok("y revertirlo es leerlo al revés", B.cambiosInversos(a.entrada)[0].a === 22700);
    ok("un «igual» no ensucia la bitácora", P.cambiosDeBitacora(P.planearRecalculo(DEL_ERP, 22700)).length === 0);
  }

  console.log("— EN MASA, QUE ES DONDE MÁS DAÑO HARÍA —");
  {
    const t = P.planearTanda([
      { idProducto: "p1", nombre: "TEE DOBLE PVC 3\"", actual: DEL_ERP, precioNuevo: 25000 },
      { idProducto: "p2", nombre: "TUBO PVC 1\"", actual: CALCULADO, precioNuevo: 16000 },
      { idProducto: "p3", nombre: "CODO PVC", actual: null, precioNuevo: 5000 },
      { idProducto: "p4", nombre: "YEE PVC", actual: CALCULADO, precioNuevo: 15000 },
      { idProducto: "p5", nombre: "SIN COSTO", actual: CALCULADO, precioNuevo: 0 },
    ]);
    ok("lo protegido queda aparte, para preguntarlo", t.resumen.porConfirmar === 1);
    ok("lo calculado se puede escribir de una", t.resumen.escribibles === 2, t.resumen);
    ok("lo que no cambia no se toca", t.resumen.iguales === 1);
    ok("lo que no dio precio se reporta, no se pierde", t.resumen.sinPrecio === 1);
    ok("y todo producto cae en exactamente un montón", P.tandaCuadra(t), t.resumen);
    ok("los que hay que preguntar se nombran", t.porConfirmar[0].nombre === "TEE DOBLE PVC 3\"");
    ok("una tanda vacía cuadra", P.tandaCuadra(P.planearTanda([])));
    ok("una tanda nula no revienta", P.planearTanda(null).resumen.total === 0);
  }

  console.log("— SE ENTIENDE SIN SABER DE CÓDIGO —");
  {
    ok("un salto grande se nombra como tal", /salto grande/.test(P.legible(P.planearRecalculo(DEL_ERP, 40000))));
    ok("uno pequeño no", !/salto grande/.test(P.legible(P.planearRecalculo(DEL_ERP, 23000))));
    ok("se dice si sube o baja", /baja/.test(P.legible(P.planearRecalculo(DEL_ERP, 20000))));
    ok("en pesos colombianos", /\$ 22\.700/.test(P.legible(P.planearRecalculo(DEL_ERP, 25000))));
    ok("y termina preguntando, no afirmando", /¿Se cambia\?$/.test(P.legible(P.planearRecalculo(DEL_ERP, 25000))));
    ok("sin plan no inventa texto", P.legible(null) === "");
  }

  console.log("— SUBIDA MASIVA: LO PROTEGIDO NO SE MEZCLA CON LO RUTINARIO —");
  {
    const items = [
      { idProducto: "a", nombre: "TUBO", actual: CALCULADO },              // 15000, calculado
      { idProducto: "b", nombre: "TEE", actual: DEL_ERP },                 // 22700, del archivo
      { idProducto: "c", nombre: "CODO", actual: null },                   // sin precio
      { idProducto: "d", nombre: "YEE", actual: { precioFinal: 10000 } },  // calculado
    ];
    const p = P.planearSubida(items, { modo: "porcentaje", valor: 8 });
    ok("los calculados se pueden aplicar de una vez", p.resumen.libres === 2, p.resumen);
    ok("los protegidos salen APARTE, para confirmarlos uno a uno", p.resumen.protegidos === 1);
    ok("y el que no tiene precio se reporta, no se inventa uno", p.resumen.sinPrecio === 1);
    ok("todo producto cae en exactamente un montón", P.subidaCuadra(p), p.resumen);
    ok("el 8% se calcula al peso", p.libres.find((x) => x.idProducto === "a").a === 16200,
      p.libres.find((x) => x.idProducto === "a"));
    ok("el protegido dice de cuánto a cuánto, para poder decidir",
      p.protegidos[0].de === 22700 && p.protegidos[0].a === 24516, p.protegidos[0]);
  }
  {
    const items = [{ idProducto: "a", actual: CALCULADO }, { idProducto: "b", actual: DEL_ERP }];
    const fijo = P.planearSubida(items, { modo: "fijo", valor: 9999 });
    ok("el modo «valor fijo» no necesita precio previo", fijo.resumen.libres === 1 && fijo.resumen.protegidos === 1);
    ok("y pone exactamente ese valor", fijo.libres[0].a === 9999);
    const sinCambio = P.planearSubida([{ idProducto: "a", actual: CALCULADO }], { modo: "fijo", valor: 15000 });
    ok("poner el precio que ya tenía no cuenta como cambio", sinCambio.resumen.iguales === 1);
    ok("un porcentaje sobre un producto sin precio se reporta",
      P.planearSubida([{ idProducto: "x", actual: null }], { modo: "porcentaje", valor: 10 }).resumen.sinPrecio === 1);
    ok("una bajada normal sí se aplica", P.planearSubida([{ idProducto: "a", actual: CALCULADO }], { modo: "porcentaje", valor: -10 }).libres[0].a === 13500);
    ok("un -100% se rechaza antes de tocar nada", !!P.planearSubida([{}], { modo: "porcentaje", valor: -100 }).error);
    ok("un valor fijo en cero también", !!P.planearSubida([{}], { modo: "fijo", valor: 0 }).error);
    ok("y un valor que no es número", !!P.planearSubida([{}], { modo: "fijo", valor: "mucho" }).error);
    ok("una lista vacía cuadra", P.subidaCuadra(P.planearSubida([], { modo: "fijo", valor: 5 })));
  }

  console.log("\nRESULTADO precio fijado: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
