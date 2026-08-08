/* ============================================================================
   BATERÍA · UPSERT.
   ----------------------------------------------------------------------------
   Lo que protege: que reimportar la misma plantilla con una corrección no
   duplique el catálogo ni borre lo que no venía en el archivo. Y que nada se
   aplique sin poder verlo antes.

   Las reglas que aquí no se negocian:
     · la llave es el ID permanente, nunca el nombre ni la referencia
     · una celda vacía es «no tocar», jamás «borrar»
     · `planear` NO escribe: dice qué pasaría
     · toda fila cae en exactamente un cubo del plan (el cuadre)
   ============================================================================ */
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  → " + JSON.stringify(x) : "")); } };

(async () => {
  const U = await import("./client/src/lib/upsert.js");
  const { validar } = await import("./validador_v6.js");
  const azar = (() => { let i = 0; return (n) => { const b = new Uint8Array(n); for (let k = 0; k < n; k++) b[k] = (i++) % 30; return b; }; })();

  const ID_A = "IN-" + "A".repeat(22);
  const catalogo = [{ idInterno: ID_A, nombre: 'TUBO PVC 1"', referencia: "TB-PVC-1",
    categoria: "TUBERÍA DE PRESIÓN", familia: "PLOMERÍA Y TUBERÍA", marca: "PAVCO", cantidad: 10 }];

  console.log("— LA LLAVE ES EL ID, NO EL NOMBRE NI LA REFERENCIA —");
  {
    /* Misma fila con nombre Y referencia distintos: si el ID coincide, es EL
       MISMO producto. Esto es exactamente lo que el nombre no podía hacer. */
    const plan = U.planear([{ idInterno: ID_A, descripcion: 'TUBO PVC 1" NUEVO NOMBRE', referencia: "OTRA-REF" }], catalogo, { azar });
    ok("reconoce el producto aunque cambien nombre y referencia", plan.resumen.actualizados === 1);
    ok("y no lo duplica", plan.resumen.nuevos === 0);
    const c = plan.actualizados[0].cambios.map((x) => x.campo).sort();
    ok("actualiza los dos campos", c.join(",") === "nombre,referencia", c);
  }
  {
    /* Sin ID, aunque el nombre coincida exacto, es un producto NUEVO — y el
       validador lo rechaza por referencia repetida, que es lo correcto. */
    const plan = U.planear([{ descripcion: 'TUBO PVC 1"', referencia: "TB-PVC-1", categoria: "TUBERÍA DE PRESIÓN" }],
      catalogo, { azar, validarDuro: validar });
    ok("sin ID no se empareja por nombre", plan.resumen.actualizados === 0);
    ok("y la referencia repetida lo bloquea", plan.resumen.rechazados === 1);
    ok("con el motivo del validador, no uno inventado", /duplicad/i.test(plan.rechazados[0].motivo));
  }

  console.log("— UNA CELDA VACÍA NO BORRA —");
  {
    const plan = U.planear([{ idInterno: ID_A, descripcion: "", marca: "", categoria: "TUBERÍA SANITARIA" }], catalogo, { azar });
    const p = plan.actualizados[0].producto;
    ok("la categoría con valor sí cambia", p.categoria === "TUBERÍA SANITARIA");
    ok("el nombre vacío NO borra el nombre", p.nombre === 'TUBO PVC 1"');
    ok("la marca vacía NO borra la marca", p.marca === "PAVCO");
    ok("lo que no venía en la fila se conserva", p.cantidad === 10);
    ok("solo se anota el cambio real", plan.actualizados[0].cambios.length === 1);
  }

  console.log("— SIN CAMBIOS NO SE TOCA —");
  {
    const plan = U.planear([{ idInterno: ID_A, descripcion: 'TUBO PVC 1"', marca: "PAVCO" }], catalogo, { azar });
    ok("una fila idéntica va a «sin cambio»", plan.resumen.sinCambio === 1 && plan.resumen.actualizados === 0);
  }

  console.log("— UN ID DESCONOCIDO NO CREA NADA —");
  {
    const plan = U.planear([{ idInterno: "IN-" + "Z".repeat(22), descripcion: "X", categoria: "C" }], catalogo, { azar });
    ok("se rechaza, no se crea con ese ID", plan.resumen.rechazados === 1 && plan.resumen.nuevos === 0);
    ok("y explica qué hacer", /columna ID vacía/.test(plan.rechazados[0].motivo));
    const mal = U.planear([{ idInterno: "no-es-un-id", descripcion: "X" }], catalogo, { azar });
    ok("un ID malformado también se rechaza", mal.resumen.rechazados === 1);
  }

  console.log("— PRODUCTOS NUEVOS —");
  {
    const plan = U.planear([{ descripcion: 'CODO PVC 2"', referencia: "CD-PVC-2", categoria: "ACCESORIOS TUBERÍA PVC PRESIÓN" }],
      catalogo, { azar, validarDuro: validar });
    ok("entra como nuevo", plan.resumen.nuevos === 1);
    ok("y nace con su ID permanente", /^IN-/.test(plan.nuevos[0].idInterno));
    const sinNombre = U.planear([{ descripcion: "   ", referencia: "X-1" }], catalogo, { azar, validarDuro: validar });
    ok("una fila sin nombre se bloquea", sinNombre.resumen.rechazados === 1);
    ok("con ese motivo exacto", /no tiene nombre/i.test(sinNombre.rechazados[0].motivo));
  }

  console.log("— EL CHOQUE ENTRE DOS FILAS DE LA MISMA IMPORTACIÓN —");
  {
    /* Dos filas nuevas con la MISMA referencia: la segunda debe chocar. Si la
       base no creciera dentro del bucle, las dos pasarían y el catálogo
       quedaría con una referencia repetida. */
    const plan = U.planear([
      { descripcion: "YEE PVC 2\"", referencia: "YE-PVC-2", categoria: "C" },
      { descripcion: "YEE PVC DOS", referencia: "YE-PVC-2", categoria: "C" },
    ], [], { azar, validarDuro: validar });
    ok("la primera entra", plan.resumen.nuevos === 1);
    ok("la segunda choca contra la primera de la MISMA tanda", plan.resumen.rechazados === 1);
  }

  console.log("— EL PLAN CUADRA Y NO ESCRIBE —");
  {
    const antes = JSON.stringify(catalogo);
    const plan = U.planear([
      { idInterno: ID_A, descripcion: "OTRO NOMBRE" },
      { descripcion: "NUEVO", referencia: "NV-1", categoria: "C" },
      { idInterno: "IN-" + "Q".repeat(22), descripcion: "X" },
      { idInterno: ID_A, descripcion: "OTRO NOMBRE" },
    ], catalogo, { azar, validarDuro: validar });
    ok("toda fila cae en exactamente un cubo", U.planCuadra(plan), plan.resumen);
    ok("planear NO muta el catálogo que recibe", JSON.stringify(catalogo) === antes);
    const t = U.vistaPrevia(plan);
    ok("la vista previa dice cuántas de cada cosa", /4 filas:/.test(t));
    ok("y muestra de qué a qué cambia cada campo", /«.*» → «.*»/.test(t));
    ok("y nombra las rechazadas con su línea", /RECHAZADA línea 3/.test(t));
  }

  console.log("— LO DE FORMA NO CUESTA EL PRODUCTO —");
  {
    /* Una referencia con un espacio de más: antes costaba la fila entera. */
    const plan = U.planear([{ descripcion: "GRIFO LAVAMANOS", referencia: "GR LV-1", categoria: "GRIFERÍA" }],
      [], { azar, validarDuro: validar });
    ok("la fila entra igual", plan.resumen.nuevos === 1 && plan.resumen.rechazados === 0);
    ok("con la observación pegada al producto", (plan.nuevos[0].producto.observaciones || [])[0].id === "referencia-con-espacios");
    ok("y el plan dice cuántas entran con algo que revisar", plan.resumen.observados === 1);
    ok("la vista previa lo dice sin llamarlo error", /entran con algo que revisar/.test(U.vistaPrevia(plan)));
    /* Pero una colisión de verdad sigue costándola. */
    const choque = U.planear([{ descripcion: "GRIFO", referencia: "TB-PVC-1", categoria: "C" }],
      catalogo, { azar, validarDuro: validar });
    ok("una referencia repetida sí sigue bloqueando", choque.resumen.rechazados === 1);
  }
  {
    /* Reimportar el producto ya corregido tiene que DESPEGAR la observación. */
    const conObs = [{ idInterno: ID_A, nombre: "TUBO PVC", referencia: "TB PVC 1",
      categoria: "C", observaciones: [{ id: "referencia-con-espacios", texto: "x" }] }];
    const plan = U.planear([{ idInterno: ID_A, referencia: "TB-PVC-1" }], conObs, { azar, validarDuro: validar });
    ok("corregida la referencia, la marca vieja no se queda pegada",
      plan.actualizados[0].producto.observaciones === undefined, plan.actualizados[0].producto.observaciones);
  }

  console.log("— LA COMPUERTA DE CATEGORÍAS TAMBIÉN AQUÍ —");
  {
    /* Sin esto, quien quiera saltarse la aprobación solo tiene que subir un
       archivo en vez de escribir en el chat. */
    const admitida = (c) => ["TUBERÍA DE PRESIÓN", "ACCESORIOS PVC"].includes(c);
    const plan = U.planear([
      { descripcion: "TUBO PVC 3\"", referencia: "TB-PVC-3", categoria: "TUBERÍA DE PRESIÓN" },
      { descripcion: "GRIFO LAVAMANOS", referencia: "GR-LV-1", categoria: "GRIFERÍA" },
      { descripcion: "DUCHA TELÉFONO", referencia: "DC-TL-1", categoria: "GRIFERÍA" },
      { descripcion: "SIFÓN LAVAPLATOS", referencia: "SF-LP-1", categoria: "ACCESORIOS BAÑO" },
    ], [], { azar, validarDuro: validar, admitida });
    ok("lo que tiene categoría conocida entra", plan.resumen.nuevos === 1);
    ok("lo que trae categoría nueva NO se guarda: espera", plan.resumen.pendientes === 3, plan.resumen);
    ok("y no se cuenta como rechazado: la fila no se pierde", plan.resumen.rechazados === 0);
    ok("el plan sigue cuadrando con el cubo nuevo", U.planCuadra(plan), plan.resumen);
    const props = U.categoriasPropuestas(plan);
    ok("las categorías nuevas se agrupan para decidirlas de una vez", props.length === 2);
    ok("la más pedida va primero", props[0].categoria === "GRIFERÍA" && props[0].cuantos === 2, props);
    ok("con un ejemplo para reconocerla", props[0].ejemplo === "GRIFO LAVAMANOS");
    ok("y el motivo dice qué hacer", /Apruébala, renómbrala o fúndela/.test(plan.pendientes[0].motivo));
    ok("la vista previa lo dice", /3 esperando aprobación de categoría/.test(U.vistaPrevia(plan)));
  }
  {
    const admitida = () => true;
    const sinCat = U.planear([{ descripcion: "X", referencia: "X-1", categoria: "" }], [], { azar, validarDuro: validar, admitida });
    ok("sin categoría NO es lo mismo que categoría nueva: se rechaza", sinCat.resumen.rechazados === 1);
    ok("porque no hay nada que aprobar, falta un dato", /no tiene categoría/.test(sinCat.rechazados[0].motivo));
    ok("y no queda esperando a nadie", sinCat.resumen.pendientes === 0);
  }
  {
    /* Actualizar un producto para meterle una categoría nueva es la misma
       puerta de atrás: también se retiene. */
    const cat = [{ idInterno: ID_A, nombre: "TUBO", referencia: "TB-1", categoria: "TUBERÍA DE PRESIÓN" }];
    const admitida = (c) => c === "TUBERÍA DE PRESIÓN";
    const plan = U.planear([{ idInterno: ID_A, categoria: "TUBERÍA SANITARIA" }], cat, { azar, validarDuro: validar, admitida });
    ok("cambiar a una categoría nueva por reimportación también espera", plan.resumen.pendientes === 1);
    ok("y el producto NO se actualiza mientras tanto", plan.resumen.actualizados === 0);
    /* Pero una fila que no toca la categoría no despierta la compuerta. */
    const otro = U.planear([{ idInterno: ID_A, marca: "PAVCO" }], cat, { azar, validarDuro: validar, admitida });
    ok("una fila que no toca la categoría pasa como siempre", otro.resumen.actualizados === 1);
  }
  {
    ok("sin compuerta inyectada, todo pasa (es opcional, no un olvido)",
      U.planear([{ descripcion: "X", referencia: "X-1", categoria: "LO QUE SEA" }], [], { azar, validarDuro: validar }).resumen.nuevos === 1);
    ok("un plan sin pendientes no propone categorías", U.categoriasPropuestas({ pendientes: [] }).length === 0);
    ok("y uno nulo no revienta", U.categoriasPropuestas(null).length === 0);
  }

  console.log("— LA ORTOGRAFÍA FIJADA MANDA SOBRE LA DEL ARCHIVO —");
  {
    /* El caso medido: el archivo del ERP trae la categoría sin tilde y el
       catálogo ya la tiene con tilde. Es la MISMA categoría escrita peor; sin
       esto, reimportar deshacía el renombre en silencio (22 productos). */
    const cat = [{ idInterno: ID_A, nombre: "ACOPLE 60CM", referencia: "AC-60",
      categoria: "GRIFERÍA LAVAMANOS", familia: "PLOMERÍA Y TUBERÍA" }];
    const fijada = (campo, v) => {
      const pliega = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
      const ya = cat.map((p) => p[campo]).find((x) => x && pliega(x) === pliega(v));
      return ya || v;
    };
    const opts = { azar, validarDuro: validar, fijada };
    const plan = U.planear([{ idInterno: ID_A, categoria: "GRIFERIA LAVAMANOS" }], cat, opts);
    ok("reimportar sin tilde NO cuenta como cambio", plan.resumen.sinCambio === 1, plan.resumen);
    ok("y no reescribe la categoría", plan.resumen.actualizados === 0);
    /* Pero un cambio REAL de categoría sigue pasando: no es una variante. */
    const real = U.planear([{ idInterno: ID_A, categoria: "GRIFERÍA LAVAPLATOS" }], cat, opts);
    ok("cambiar de verdad de categoría sí se aplica", real.resumen.actualizados === 1, real.resumen);
    ok("la familia se protege igual", U.planear([{ idInterno: ID_A, familia: "PLOMERIA Y TUBERIA" }], cat, opts).resumen.sinCambio === 1);
    ok("sin `fijada` inyectada, se comporta como antes",
      U.planear([{ idInterno: ID_A, categoria: "GRIFERIA LAVAMANOS" }], cat, { azar, validarDuro: validar }).resumen.actualizados === 1);
    ok("un producto nuevo también nace con la ortografía fijada",
      U.planear([{ descripcion: "OTRO ACOPLE", referencia: "AC-61", categoria: "GRIFERIA LAVAMANOS" }], cat, opts)
        .nuevos[0].producto.categoria === "GRIFERÍA LAVAMANOS");
  }

  console.log("— EL COSTO UNITARIO DEL ERP NO SE TIRA —");
  {
    /* La plantilla lo leía desde el bloque 1 pero no llegaba al producto: se
       leía y se descartaba. Hoy el archivo real lo trae vacío en las 737 filas,
       así que no se perdió nada — pero el primer archivo con costos lo habría
       estrenado, y en silencio. */
    ok("filaAProducto lo conserva", U.filaAProducto({ descripcion: "X", costoUnitario: "9000" }).costoUnitario === "9000");
    ok("está entre los campos que se fusionan", U.CAMPOS.includes("costoUnitario"));
    const plan = U.planear([{ descripcion: "TUBO", referencia: "TB-9", categoria: "C", costoUnitario: "9000" }],
      [], { azar, validarDuro: validar });
    ok("un producto nuevo lo guarda", plan.nuevos[0].producto.costoUnitario === "9000");
    const conCosto = [{ idInterno: ID_A, nombre: "TUBO", referencia: "TB-1", categoria: "C", costoUnitario: "9000" }];
    ok("reimportar el mismo costo no cuenta como cambio",
      U.planear([{ idInterno: ID_A, costoUnitario: "9000" }], conCosto, { azar, validarDuro: validar }).resumen.sinCambio === 1);
    ok("un costo distinto sí actualiza",
      U.planear([{ idInterno: ID_A, costoUnitario: "9500" }], conCosto, { azar, validarDuro: validar }).resumen.actualizados === 1);
    ok("y una celda vacía NO borra el costo que ya había",
      U.planear([{ idInterno: ID_A, costoUnitario: "" }], conCosto, { azar, validarDuro: validar }).resumen.sinCambio === 1);
  }

  console.log("— APROBAR LA CATEGORÍA EN EL PLAN LO REHACE, NO DEJA COLA —");
  {
    /* El bug real: el resumen decía «33 esperando aprobación» y el panel salía
       vacío, porque el contador y el panel leían fuentes distintas. La cura no
       es sincronizar dos colas: es que la decisión rehaga ESTE plan y no exista
       una segunda cola que pueda desincronizarse. */
    const filas = [
      { descripcion: "GRIFO LAVAMANOS", referencia: "GR-1", categoria: "GRIFERÍA" },
      { descripcion: "DUCHA TELÉFONO", referencia: "DC-1", categoria: "GRIFERÍA" },
      { descripcion: "TUBO PVC", referencia: "TB-9", categoria: "TUBERÍA DE PRESIÓN" },
    ];
    let aprobadas = ["TUBERÍA DE PRESIÓN"];
    const planear = (fs, ap) => U.planear(fs, [], { azar, validarDuro: validar,
      admitida: (c) => ap.some((a) => a === c) });

    const antes = planear(filas, aprobadas);
    ok("de entrada, 2 quedan retenidas y 1 entra", antes.resumen.pendientes === 2 && antes.resumen.nuevos === 1, antes.resumen);
    ok("el contador del resumen y la lista de propuestas dicen LO MISMO",
      antes.resumen.pendientes === U.categoriasPropuestas(antes).reduce((a, c) => a + c.cuantos, 0),
      { contador: antes.resumen.pendientes, enLaLista: U.categoriasPropuestas(antes).reduce((a, c) => a + c.cuantos, 0) });

    /* El dueño aprueba: se rehace el plan con el vocabulario nuevo. */
    aprobadas = [...aprobadas, "GRIFERÍA"];
    const despues = planear(filas, aprobadas);
    ok("aprobada la categoría, las retenidas pasan a entrar", despues.resumen.nuevos === 3, despues.resumen);
    ok("y ya no queda ninguna esperando", despues.resumen.pendientes === 0);
    ok("no se perdió ninguna fila por el camino", U.planCuadra(despues) && despues.resumen.filas === 3);
    ok("y ninguna se duplicó al rehacer el plan",
      new Set(despues.nuevos.map((n) => n.producto.referencia)).size === 3);
  }
  {
    /* Fundir con una existente: la fila tiene que llevar la categoría DESTINO,
       no la que traía el archivo. Si no, se aprueba una cosa y entra otra. */
    const filas = [{ descripcion: "GRIFO", referencia: "GR-2", categoria: "GRIFERIA LAVAMANOS" }];
    const destino = "GRIFERÍA LAVAMANOS";
    const fundidas = filas.map((f) => ({ ...f, categoria: destino }));
    const plan = U.planear(fundidas, [], { azar, validarDuro: validar, admitida: (c) => c === destino });
    ok("fundida, la fila entra con la categoría de destino", plan.resumen.nuevos === 1);
    ok("y con la ortografía de destino, no la del archivo", plan.nuevos[0].producto.categoria === destino);
  }

  console.log("— CASOS BORDE —");
  {
    ok("lista vacía da un plan que cuadra", U.planCuadra(U.planear([], catalogo, { azar })));
    ok("catálogo vacío no revienta", U.planear([{ descripcion: "X", referencia: "X-1", categoria: "C" }], [], { azar }).resumen.nuevos === 1);
    ok("sin validador inyectado sigue funcionando", U.planear([{ descripcion: "X" }], [], { azar }).resumen.nuevos === 1);
    ok("un plan nulo no cuadra", !U.planCuadra(null));
    const f = U.filaAProducto({ descripcion: "X", cantidadInicial: "-5" });
    ok("una cantidad negativa se corta en cero", f.cantidad === 0);
    ok("una cantidad no numérica no entra", U.filaAProducto({ descripcion: "X", cantidadInicial: "muchos" }).cantidad === undefined);
  }

  console.log("\nRESULTADO upsert: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
