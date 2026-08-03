/* ============================================================================
   BATERÍA · EL ID PERMANENTE.
   ----------------------------------------------------------------------------
   Lo que protege, en una frase: que la identidad de un producto NO dependa de
   algo que cambia. La referencia cambia —el dueño la corrige, el asistente
   reescribe el nombre, una abreviatura se unifica— y cada cambio rompía el
   vínculo en una de dos direcciones: duplicar lo que existe, o sobrescribir
   otro producto. Medido: 152 de 728 líneas no se pudieron ligar con su producto
   porque el nombre ya no era el del archivo.

   Las tres reglas que aquí no se negocian:
     · un ID existente NUNCA se regenera
     · una celda vacía en la plantilla significa «no tocar», no «borrar»
     · un ID que no existe en esta base NO crea un producto con ese ID
   ============================================================================ */
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  → " + JSON.stringify(x) : "")); } };

(async () => {
  const I = await import("./client/src/lib/identidad.js");

  /* Azar determinista para poder afirmar cosas exactas sobre el resultado. */
  const azarFijo = (secuencia) => { let i = 0; return (n) => { const b = new Uint8Array(n); for (let k = 0; k < n; k++) b[k] = secuencia[i++ % secuencia.length]; return b; }; };

  console.log("— FORMA DEL ID —");
  {
    const id = I.nuevoId(azarFijo([0, 1, 2, 3, 4, 5, 6, 7]));
    ok("empieza con el prefijo del sistema", id.startsWith(I.PREFIJO));
    ok("tiene el largo declarado", id.length === I.PREFIJO.length + I.LARGO, id.length);
    ok("se valida a sí mismo", I.idValido(id));
    ok("el alfabeto no trae I, L, O, U, 0 ni 1 (se confunden al leerlos en voz alta o teclearlos)",
      !/[ILOU01]/.test(I.ALFABETO));
    ok("y por tanto ningún ID generado los contiene", !/[ILOU01]/.test(id.slice(I.PREFIJO.length)));
  }

  console.log("— QUÉ NO ES UN ID —");
  for (const malo of ["", "IN-", "abc", "IN-123", "SM-PVC-PR-1", "IN-" + "A".repeat(21), "IN-" + "A".repeat(23), null, undefined, 42]) {
    ok("«" + String(malo) + "» no es un ID válido", !I.idValido(malo));
  }
  ok("un ID con minúsculas no vale", !I.idValido("IN-" + "a".repeat(22)));
  ok("un ID con una letra excluida no vale", !I.idValido("IN-" + "O".repeat(22)));

  console.log("— EL AZAR NO SE SESGA —");
  {
    /* Los bytes >= 240 caerían fuera del último múltiplo de 30 y deben
       descartarse; si se aceptaran, los primeros símbolos saldrían más veces. */
    const soloAltos = azarFijo([250, 251, 252, 253, 254, 255, 5]);
    const id = I.nuevoId(soloAltos);
    ok("los bytes que sesgarían el reparto se descartan, no se doblan", I.idValido(id));
    ok("y el resultado sale del símbolo no descartado", id.slice(I.PREFIJO.length)[0] === I.ALFABETO[5]);
  }
  {
    let n = 0;
    ok("si el azar nunca sirve, se falla con mensaje, no en bucle infinito",
      (() => { try { I.nuevoId(() => { n++; return new Uint8Array([255]); }); return false; } catch (e) { return /azar/i.test(e.message); } })());
  }

  console.log("— UN ID EXISTENTE NUNCA SE REGENERA —");
  {
    const original = I.conId({ nombre: "TUBO" }, azarFijo([1, 2, 3]));
    const otra = I.conId(original, azarFijo([9, 9, 9]));
    ok("conserva el ID que ya tenía", otra.idInterno === original.idInterno);
    ok("aunque el azar sea distinto", otra.idInterno === original.idInterno);
    ok("no muta el producto original", original !== otra);
    ok("un producto sin ID sí recibe uno", I.idValido(I.conId({ nombre: "X" }, azarFijo([4, 5, 6])).idInterno));
    /* Un ID inválido guardado por error SÍ se reemplaza: no vale como identidad. */
    ok("un idInterno malformado se reemplaza por uno válido",
      I.idValido(I.conId({ idInterno: "roto" }, azarFijo([7, 8])).idInterno));
    ok("conserva el resto del producto", I.conId({ nombre: "TUBO", referencia: "TB-1" }, azarFijo([1])).referencia === "TB-1");
  }

  console.log("— GUARDA CONTRA MOVER EL ID —");
  {
    const a = { idInterno: "IN-" + "A".repeat(22) }, b = { idInterno: "IN-" + "B".repeat(22) };
    ok("cambiar el ID se detecta", I.intentaCambiarId(a, b));
    ok("dejarlo igual no es un cambio", !I.intentaCambiarId(a, { ...a }));
    ok("asignarlo a quien no lo tenía no es cambiarlo", !I.intentaCambiarId({}, b));
    ok("quitarlo tampoco cuenta como cambio de valor", !I.intentaCambiarId(a, {}));
  }

  console.log("— LA DECISIÓN DEL UPSERT —");
  {
    const ID_A = "IN-" + "A".repeat(22), ID_B = "IN-" + "B".repeat(22);
    const existen = new Map([[ID_A, { nombre: "TUBO PVC" }]]);
    ok("sin ID -> es nuevo", I.decidirUpsert({ NOMBRE: "X" }, existen).accion === "nuevo");
    ok("celda de ID vacía -> es nuevo", I.decidirUpsert({ ID: "   " }, existen).accion === "nuevo");
    const act = I.decidirUpsert({ ID: ID_A }, existen);
    ok("ID conocido -> actualizar ESE producto", act.accion === "actualizar" && act.actual.nombre === "TUBO PVC");
    const des = I.decidirUpsert({ ID: ID_B }, existen);
    ok("ID desconocido -> NO se crea con ese ID", des.accion === "desconocido");
    ok("y se explica qué hacer, no se calla", /deja la columna ID vacía/.test(des.motivo));
    const mal = I.decidirUpsert({ ID: "XYZ" }, existen);
    ok("ID malformado -> se rechaza con su motivo", mal.accion === "malformado" && mal.motivo.length > 10);
    ok("acepta el mapa como objeto plano también",
      I.decidirUpsert({ ID: ID_A }, { [ID_A]: { nombre: "TUBO PVC" } }).accion === "actualizar");
  }

  console.log("— FUSIONAR: VACÍO SIGNIFICA «NO TOCAR» —");
  {
    const actual = { nombre: "TUBO PVC 1\"", categoria: "TUBERÍA DE PRESIÓN", marca: "PAVCO", precio: 5000 };
    const r = I.fusionar(actual, { nombre: "TUBO PVC 1\" NUEVO", marca: "", categoria: "   " });
    ok("el campo con valor se actualiza", r.producto.nombre === "TUBO PVC 1\" NUEVO");
    ok("la celda VACÍA no borra la marca", r.producto.marca === "PAVCO");
    ok("ni la de solo espacios borra la categoría", r.producto.categoria === "TUBERÍA DE PRESIÓN");
    ok("lo que no venía en la fila se conserva", r.producto.precio === 5000);
    ok("informa exactamente qué cambió", r.cambios.length === 1 && r.cambios[0].campo === "nombre");
    ok("y con el valor anterior, que es lo que permite revertir", r.cambios[0].de === "TUBO PVC 1\"");
    const igual = I.fusionar(actual, { nombre: "TUBO PVC 1\"" });
    ok("un valor idéntico no cuenta como cambio", igual.cambios.length === 0);
    const conId = I.fusionar({ idInterno: "IN-" + "A".repeat(22) }, { idInterno: "IN-" + "B".repeat(22) });
    ok("el ID NUNCA se fusiona, ni aunque venga en la fila", conId.producto.idInterno === "IN-" + "A".repeat(22));
    ok("y ese intento no se cuenta como cambio", conId.cambios.length === 0);
    ok("el cero SÍ es un valor, no un vacío", I.fusionar({ cantidad: 5 }, { cantidad: 0 }).producto.cantidad === 0);
    ok("no muta el producto que llega", actual.nombre === "TUBO PVC 1\"");
  }

  console.log("— DOS IDs SEGUIDOS NO SE REPITEN —");
  {
    const vistos = new Set();
    for (let i = 0; i < 200; i++) vistos.add(I.nuevoId());
    ok("200 IDs generados con el azar real son 200 distintos", vistos.size === 200, vistos.size);
  }

  console.log("— BACKFILL DE LO QUE YA ESTABA GUARDADO —");
  {
    const ID_OK = "IN-" + "A".repeat(22);
    const cat = [
      { id: "id_1", nombre: "YA TENÍA", idInterno: ID_OK },
      { id: "id_2", nombre: "SIN ID" },
      { id: "id_3", nombre: "ID MALFORMADO", idInterno: "no-sirve" },
      { id: "id_4", nombre: "ID REPETIDO", idInterno: ID_OK },
    ];
    const b = I.planearBackfill(cat);
    ok("el que ya tenía ID no se toca", b.resumen.yaTenian === 1);
    ok("se asignan solo los tres que faltan", b.resumen.asignados === 3, b.resumen);
    ok("el que ya tenía conserva EXACTAMENTE el suyo", b.yaTenian[0].idInterno === ID_OK);
    ok("todos los nuevos son válidos", b.porAsignar.every((p) => I.idValido(p.idInterno)));
    ok("y ninguno repite al que ya existía", b.porAsignar.every((p) => p.idInterno !== ID_OK));
    const todos = [...b.yaTenian, ...b.porAsignar].map((p) => p.idInterno);
    ok("no quedan dos productos con el mismo ID", new Set(todos).size === todos.length);
    ok("un ID malformado se reemplaza, y se dice", b.resumen.reemplazados === 2, b.resumen);
    ok("diciendo qué tenía antes", b.reemplazados.some((r) => r.tenia === "no-sirve"));
    ok("el resto del producto sobrevive intacto", b.porAsignar[0].nombre === "SIN ID" && b.porAsignar[0].id === "id_2");
    ok("un catálogo ya migrado no propone escribir nada",
      I.planearBackfill([{ idInterno: ID_OK }]).resumen.asignados === 0);
    ok("un catálogo vacío no revienta", I.planearBackfill([]).resumen.total === 0);
    ok("y uno nulo tampoco", I.planearBackfill(null).resumen.total === 0);
    /* Un azar constante repetiría el mismo ID para siempre: tiene que fallar
       diciéndolo, no girar en un bucle que nadie ve. */
    ok("un azar que siempre da lo mismo falla con mensaje, no en bucle infinito",
      (() => { try { I.planearBackfill([{}, {}], azarFijo([7])); return false; }
               catch (e) { return /repitiendo el mismo ID/.test(e.message); } })());
  }

  console.log("\nRESULTADO ID permanente: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
