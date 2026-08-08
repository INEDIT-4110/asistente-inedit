/* ============================================================================
   BATERÍA · EDICIÓN, DE A UNO Y DE A MUCHOS.
   ----------------------------------------------------------------------------
   Lo que protege: que se pueda corregir lo guardado —hasta cien productos de
   una— sin que un clic destroce el catálogo.

   Las reglas que aquí no se negocian:
     · el ID nunca se edita, por ninguna vía
     · planear NO escribe
     · se aplica lo que se vio: si el catálogo cambió, se niega
     · una casilla vacía no borra; borrar se pide con `null`
     · sin filtro no se selecciona TODO
     · todo cambio deja entrada de bitácora, y la tanda se deshace junta
   ============================================================================ */
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  → " + JSON.stringify(x) : "")); } };

(async () => {
  const E = await import("./client/src/lib/edicion.js");
  const B = await import("./client/src/lib/bitacora.js");
  const { validar, advertenciasRef } = await import("./validador_v6.js");

  const ID = (c) => "IN-" + c.repeat(22);
  const catalogo = () => [
    { idInterno: ID("A"), nombre: 'TUBO PVC 1"', referencia: "TB-PVC-1", categoria: "TUBERÍA DE PRESIÓN", familia: "PLOMERÍA", marca: "PAVCO", unidadMedida: "UND" },
    { idInterno: ID("B"), nombre: 'TUBO PVC 2"', referencia: "TB-PVC-2", categoria: "TUBERÍA DE PRESIÓN", familia: "PLOMERIA", marca: "Pavco" },
    { idInterno: ID("C"), nombre: 'CODO PVC 1"', referencia: "CD-PVC-1", categoria: "ACCESORIOS PVC", familia: "PLOMERÍA", marca: "", unidadMedida: "UND" },
  ];

  console.log("— EL ID NO SE EDITA, POR NINGUNA VÍA —");
  {
    const p = catalogo()[0];
    const r = E.aplicarCambios(p, { idInterno: ID("Z"), id: "otro", nombre: "NUEVO" });
    ok("un cambio de ID se ignora en silencio", r.producto.idInterno === ID("A"));
    ok("y no se anota como cambio", r.cambios.map((c) => c.campo).join() === "nombre");
    const e = E.editar(p, { idInterno: ID("Z") }, { catalogo: catalogo(), validar });
    ok("editar solo el ID no hace nada", !e.ok && e.sinCambio === true);
    const sinId = E.editar({ nombre: "X" }, { nombre: "Y" }, { validar });
    ok("un producto sin ID permanente no se puede editar", !sinId.ok && /ID permanente/.test(sinId.motivo));
  }

  console.log("— VACÍO NO BORRA; BORRAR SE PIDE CON null —");
  {
    const p = catalogo()[0];
    const nada = E.aplicarCambios(p, { marca: "", modelo: "   ", nombre: undefined });
    ok("las casillas vacías no tocan nada", nada.cambios.length === 0);
    ok("la marca sigue ahí", nada.producto.marca === "PAVCO");
    const borra = E.aplicarCambios(p, { marca: null });
    ok("null sí borra", borra.producto.marca === undefined);
    ok("y queda anotado de qué a qué", borra.cambios[0].de === "PAVCO" && borra.cambios[0].a === "");
    ok("borrar lo que ya estaba vacío no es un cambio", E.aplicarCambios(catalogo()[2], { marca: null }).cambios.length === 0);
  }

  console.log("— BLOQUE 5 · EDITAR UNO —");
  {
    const cat = catalogo();
    const r = E.editar(cat[0], { nombre: 'TUBO PVC PRESIÓN 1"', marca: "PAVCO" },
      { catalogo: cat, validar, avisosDe: advertenciasRef, quien: "sebastián", motivo: "nombre incompleto" });
    ok("el cambio se aplica", r.ok && r.producto.nombre === 'TUBO PVC PRESIÓN 1"');
    ok("solo se anota lo que de verdad cambió", r.cambios.length === 1);
    ok("deja entrada de bitácora", r.entrada && r.entrada.idInterno === ID("A"));
    ok("con quién y por qué", r.entrada.quien === "sebastián" && r.entrada.motivo === "nombre incompleto");
    ok("y con el origen correcto", r.entrada.origen === "edicion-manual");
    ok("la entrada guarda los dos valores, así se puede revertir",
      B.cambiosInversos(r.entrada)[0].a === 'TUBO PVC 1"');
    ok("editar por el asistente se distingue del manual",
      E.editar(cat[0], { nombre: "OTRO" }, { catalogo: cat, validar, origen: "asistente" }).entrada.origen === "asistente");
  }
  {
    const cat = catalogo();
    /* Ponerle a A la referencia de B es una colisión real: no se aplica. */
    const choque = E.editar(cat[0], { referencia: "TB-PVC-2" }, { catalogo: cat, validar });
    ok("no se puede pisar la referencia de otro producto", !choque.ok && /duplicad/i.test(choque.motivo));
    /* Pero su PROPIA referencia no puede bloquearlo a él mismo. */
    const mismo = E.editar(cat[0], { nombre: "OTRO NOMBRE", referencia: "TB-PVC-1" }, { catalogo: cat, validar });
    ok("y su propia referencia no lo bloquea a él mismo", mismo.ok, mismo.motivo);
  }
  {
    const cat = catalogo();
    const r = E.editar(cat[0], { referencia: "TB PVC 1" }, { catalogo: cat, validar });
    ok("un problema de forma no impide guardar la corrección", r.ok);
    ok("pero queda observado", (r.producto.observaciones || [])[0].id === "referencia-con-espacios");
  }

  console.log("— BLOQUE 6 · SELECCIONAR —");
  {
    const cat = catalogo();
    ok("por categoría", E.seleccionar(cat, { categoria: "TUBERÍA DE PRESIÓN" }).length === 2);
    ok("plegando acentos: PLOMERIA encuentra PLOMERÍA", E.seleccionar(cat, { familia: "PLOMERIA" }).length === 3);
    ok("por marca, sin importar mayúsculas", E.seleccionar(cat, { marca: "PAVCO" }).length === 2);
    ok("los filtros se combinan con Y",
      E.seleccionar(cat, { categoria: "TUBERÍA DE PRESIÓN", marca: "PAVCO" }).length === 2);
    ok("por lista de IDs", E.seleccionar(cat, { ids: [ID("C")] })[0].nombre === 'CODO PVC 1"');
    ok("SIN FILTRO NO SE SELECCIONA NADA (no todo el catálogo)", E.seleccionar(cat, {}).length === 0);
    ok("y tocar todo hay que pedirlo a propósito", E.seleccionar(cat, { todos: true }).length === 3);
    const conObs = [{ idInterno: ID("D"), nombre: "X", observaciones: [{ id: "referencia-vacia", texto: "x" }] }, ...cat];
    ok("se puede seleccionar justo lo que quedó observado",
      E.seleccionar(conObs, { observacion: "referencia-vacia" }).length === 1);
  }

  console.log("— BLOQUE 6 · PLANEAR NO ESCRIBE —");
  {
    const cat = catalogo();
    const antes = JSON.stringify(cat);
    const plan = E.planearMasiva(cat, { familia: "PLOMERIA" }, { familia: "PLOMERÍA Y TUBERÍA" }, { validar });
    ok("el catálogo que recibe queda intacto", JSON.stringify(cat) === antes);
    ok("los tres cambian de familia", plan.resumen.aplicables === 3);
    ok("y el plan cuadra", E.planMasivaCuadra(plan), plan.resumen);
    ok("la vista previa nombra los productos, no solo cuenta", /TUBO PVC 1"/.test(E.vistaPreviaMasiva(plan)));
    ok("y dice de qué a qué", /familia «PLOMERÍA» → «PLOMERÍA Y TUBERÍA»/.test(E.vistaPreviaMasiva(plan)));
  }
  {
    const cat = catalogo();
    /* Uno ya está así: no cambia, y no por eso es un error. */
    const plan = E.planearMasiva(cat, { categoria: "TUBERÍA DE PRESIÓN" }, { marca: "PAVCO" }, { validar });
    ok("el que ya estaba así va a «sin cambio»", plan.resumen.sinCambio === 1 && plan.resumen.aplicables === 1);
    ok("y el plan sigue cuadrando", E.planMasivaCuadra(plan));
  }
  {
    const cat = catalogo();
    /* Poner la misma referencia a los tres: el primero pasa, los otros chocan
       contra él DENTRO de la misma tanda, antes de escribir nada. */
    const plan = E.planearMasiva(cat, { todos: true }, { referencia: "TB-PVC-1" }, { validar });
    ok("el choque dentro de la misma tanda se detecta antes de escribir", plan.resumen.bloqueados === 2, plan.resumen);
    ok("y se dice de cuáles se trata", /NO CAMBIA TUBO PVC 2"/.test(E.vistaPreviaMasiva(plan)));
  }

  console.log("— SE APLICA LO QUE SE VIO —");
  {
    const cat = catalogo();
    const plan = E.planearMasiva(cat, { familia: "PLOMERIA" }, { familia: "PLOMERÍA Y TUBERÍA" }, { validar });
    ok("sin firma no se aplica", !E.aplicar(plan).ok);
    ok("y se dice cuántos productos toca", /toca 3 productos/.test(E.aplicar(plan).motivo));
    ok("con una firma que no es la del plan, tampoco", !E.aplicar(plan, { firma: "3-xxxx" }).ok);
    ok("y se explica por qué", /Vuelve a revisarla/.test(E.aplicar(plan, { firma: "3-xxxx" }).motivo));

    const r = E.aplicar(plan, { firma: plan.firma, quien: "sebastián", motivo: "unificar familia", ahora: 1000 });
    ok("con la firma correcta sí se aplica", r.ok);
    ok("devuelve los productos finales", r.productos.length === 3 && r.productos[0].familia === "PLOMERÍA Y TUBERÍA");
    ok("y una entrada de bitácora por producto", r.entradas.length === 3);
    ok("todas con el mismo instante: es UN movimiento", new Set(r.entradas.map((e) => e.en)).size === 1);
    ok("marcadas como edición masiva", r.entradas.every((e) => e.origen === "edicion-masiva"));
    ok("con el motivo que dio el dueño", r.entradas.every((e) => e.motivo === "unificar familia"));
    /* Y la bitácora las reconoce como una sola tanda deshacible. */
    let bit = [];
    for (const e of r.entradas) bit = B.conEntrada(bit, e);
    ok("la bitácora las agrupa como un solo lote",
      B.lotesDe(bit).length === 1 && B.lotesDe(bit)[0].entradas.length === 3, B.lotesDe(bit));
  }
  {
    /* El caso que la firma existe para atrapar: entre mirar y confirmar,
       alguien tocó el catálogo. La firma vieja ya no vale. */
    const plan1 = E.planearMasiva(catalogo(), { familia: "PLOMERIA" }, { familia: "PLOMERÍA Y TUBERÍA" }, { validar });
    const otroCatalogo = catalogo().slice(0, 1);
    const plan2 = E.planearMasiva(otroCatalogo, { familia: "PLOMERIA" }, { familia: "PLOMERÍA Y TUBERÍA" }, { validar });
    ok("un catálogo distinto da una firma distinta", plan1.firma !== plan2.firma);
    ok("y la firma vieja no aplica sobre el plan nuevo", !E.aplicar(plan2, { firma: plan1.firma }).ok);
    ok("un plan sin nada aplicable no se aplica ni con firma",
      !E.aplicar(E.planearMasiva(catalogo(), { categoria: "NO EXISTE" }, { marca: "X" }, { validar }), { firma: "0-x" }).ok);
    ok("un plan nulo no se aplica", !E.aplicar(null, { firma: "x" }).ok);
  }

  console.log("— AUDITAR ANTES DE TOCAR —");
  {
    const a = E.auditarGrupo(catalogo(), { familia: "PLOMERIA" }, ["familia", "marca", "unidadMedida"]);
    ok("mira solo el grupo pedido", a.productos === 3);
    const fam = a.informe.find((x) => x.campo === "familia");
    ok("delata la misma familia escrita de dos formas", fam.disperso && fam.distintos === 2, fam.valores);
    ok("con cuántos hay de cada una", fam.valores[0].cuantos === 2);
    const um = a.informe.find((x) => x.campo === "unidadMedida");
    ok("y cuántos no tienen el dato", um.sinDato === 1);
    ok("un grupo uniforme no se reporta como disperso",
      E.auditarGrupo(catalogo(), { categoria: "ACCESORIOS PVC" }, ["familia"]).informe[0].disperso === false);
  }

  console.log("— EDITAR CON EL ASISTENTE: LOS TRES CUIDADOS —");
  {
    const cat = catalogo();
    const actual = cat[0];
    /* 1 · Se carga por ID: el asistente reescribe la referencia, que es para lo
       que sirve, así que emparejar por ella perdería el vínculo. */
    const r = E.planearEdicionAsistida(actual,
      { idInterno: actual.idInterno, nombre: 'TUBO PVC PRESIÓN 1"', referencia: "TB-PVC-PR-1" },
      { catalogo: cat, validar, avisosDe: advertenciasRef });
    ok("la propuesta se aplica aunque cambie la referencia", r.ok, r.motivo);
    ok("el ID sigue siendo el mismo", r.producto.idInterno === actual.idInterno);
    ok("y queda como cambio del asistente en la bitácora", r.entrada.origen === "asistente");
    ok("con el antes y el después de cada campo", r.cambios.length === 2 && r.cambios.every((c) => c.de !== undefined));
  }
  {
    /* 2 · La firma: si el producto cambió mientras el chat pensaba, la propuesta
       está construida sobre algo que ya no existe. */
    const cat = catalogo();
    const firma = E.firmaDeProducto(cat[0]);
    ok("la firma de un producto es estable", firma === E.firmaDeProducto({ ...cat[0] }));
    ok("y cambia si cambia un campo editable", firma !== E.firmaDeProducto({ ...cat[0], marca: "OTRA" }));
    const movido = { ...cat[0], nombre: "OTRO NOMBRE YA GUARDADO" };
    const r = E.planearEdicionAsistida(movido, { nombre: "LO QUE PROPUSO" }, { catalogo: cat, validar, firma });
    ok("con el producto ya cambiado, la propuesta NO se aplica", !r.ok);
    ok("y se pide rehacerla, no se descarta el trabajo", r.rehacer === true);
    ok("la firma correcta sí deja pasar",
      E.planearEdicionAsistida(cat[0], { marca: "PAVCO NUEVA" }, { catalogo: cat, validar, firma }).ok);
  }
  {
    /* 3 · Una propuesta que toca la identidad se descarta ENTERA. */
    const cat = catalogo();
    const r = E.planearEdicionAsistida(cat[0],
      { idInterno: ID("Z"), nombre: "NOMBRE BUENÍSIMO", marca: "PAVCO" }, { catalogo: cat, validar });
    ok("una propuesta con otro ID se rechaza", !r.ok);
    ok("y se dice por qué: no es de fiar en NINGUNA de sus partes", /no es de fiar en ninguna/.test(r.motivo));
    ok("sin ID en la propuesta se acepta (no todas lo devuelven)",
      E.planearEdicionAsistida(cat[0], { marca: "TRUPER" }, { catalogo: cat, validar }).ok);
  }
  {
    const cat = catalogo();
    ok("un campo vacío en la propuesta NO borra el que había",
      E.planearEdicionAsistida(cat[0], { marca: "", nombre: "NUEVO" }, { catalogo: cat, validar }).producto.marca === "PAVCO");
    ok("un campo que no es editable se ignora",
      E.planearEdicionAsistida(cat[0], { nombre: "X", guardadoEn: 999 }, { catalogo: cat, validar }).producto.guardadoEn === undefined);
    ok("una referencia que choca con otro producto se bloquea igual",
      !E.planearEdicionAsistida(cat[0], { referencia: "TB-PVC-2" }, { catalogo: cat, validar }).ok);
    ok("sin producto no revienta", !E.planearEdicionAsistida(null, { nombre: "X" }, {}).ok);
    ok("sin propuesta tampoco", !E.planearEdicionAsistida(cat[0], null, {}).ok);
  }

  console.log("\nRESULTADO edición: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
