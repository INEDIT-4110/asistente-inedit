/* ============================================================================
   BATERÍA · ESTRENO.
   ----------------------------------------------------------------------------
   Lo que protege: que la guía de los primeros pasos NO PUEDA MENTIR. El estado
   se deduce de los datos, así que si alguien borra el catálogo el paso vuelve a
   aparecer, y si nunca hubo categorías pendientes ese paso no le inventa
   trabajo a nadie.

   Y que no bloquee: se puede esconder, y desaparece solo cuando ya no hace
   falta.
   ============================================================================ */
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  → " + JSON.stringify(x) : "")); } };

(async () => {
  const E = await import("./client/src/lib/estreno.js");

  const vacio = {};
  const completo = {
    negocio: "FERRETERÍA INEDIT",
    catalogo: [{ idInterno: "IN-A", nombre: "TUBO" }],
    categoriasPendientes: [],
    configPrecio: { general: { margenObjetivo: 0.35, gastosOperativos: 0.12 }, categorias: {} },
  };
  const estadoDe = (c) => E.estadoDe(c);
  const paso = (est, id) => est.pasos.find((p) => p.id === id);

  console.log("— UN NEGOCIO RECIÉN ABIERTO —");
  {
    const e = estadoDe(vacio);
    ok("nada está hecho todavía", e.progreso.hechos === 0);
    ok("lo primero es decir de qué negocio se trata", e.siguiente.id === "negocio");
    ok("la guía se ve", e.visible);
    ok("y no está completo", !e.completo);
    ok("el texto dice qué hacer, no qué falta en abstracto", /Escribe el nombre del negocio/.test(E.legible(e)));
    ok("y numera el paso sobre los que de verdad aplican", /^Paso 1 de 3:/.test(E.legible(e)), E.legible(e));
  }

  console.log("— «NO APLICA» NO ES «PENDIENTE» —");
  {
    /* Sin categorías propuestas, ese paso no existe para este negocio. */
    const e = estadoDe(vacio);
    ok("sin categorías propuestas, el paso no aplica", paso(e, "categorias").estado === E.NO_APLICA);
    ok("y no cuenta en el total", e.progreso.total === 3, e.progreso);
    /* En cuanto hay una esperando, aparece. */
    const conPend = estadoDe({ ...completo, categoriasPendientes: ["ACCESORIOS DE CORTINA"] });
    ok("con una esperando, el paso aparece", paso(conPend, "categorias").estado === E.PENDIENTE);
    ok("y ahora sí cuenta", conPend.progreso.total === 4);
    ok("diciendo cuántas son", paso(conPend, "categorias").cuantos === 1);
    ok("y es lo siguiente que toca", conPend.siguiente.id === "categorias");
  }

  console.log("— EL ESTADO SE DEDUCE, NO SE GUARDA —");
  {
    const e = estadoDe(completo);
    ok("con todo puesto, el estreno está completo", e.completo, e.progreso);
    ok("y la guía desaparece sola, sin ir a apagarla", !e.visible);
    ok("el texto lo dice", /ya está en marcha/.test(E.legible(e)));
    /* Y aquí está lo que una bandera guardada no podría hacer: */
    const sinCatalogo = estadoDe({ ...completo, catalogo: [] });
    ok("si se borra el catálogo, el paso VUELVE a aparecer", paso(sinCatalogo, "catalogo").estado === E.PENDIENTE);
    ok("y el estreno deja de estar completo", !sinCatalogo.completo);
    ok("y la guía vuelve a verse", sinCatalogo.visible);
    const sinPrecio = estadoDe({ ...completo, configPrecio: { general: {}, categorias: {} } });
    ok("una configuración de precio vacía no cuenta como puesta", paso(sinPrecio, "precio").estado === E.PENDIENTE);
  }

  console.log("— CUENTA LO QUE HAY, NO LO QUE SUPONE —");
  {
    const e = estadoDe({ ...completo, catalogo: [{ nombre: "A" }, { nombre: "B" }, { nombre: "C" }] });
    ok("dice cuántos productos hay", paso(e, "catalogo").cuantos === 3);
    ok("un nombre de negocio en blancos no cuenta",
      paso(estadoDe({ ...completo, negocio: "   " }), "negocio").estado === E.PENDIENTE);
  }

  console.log("— LO OBSERVADO SE RECUERDA, PERO NO ESTORBA —");
  {
    const conObs = { ...completo, catalogo: [
      { nombre: "A", observaciones: [{ id: "referencia-vacia", texto: "x" }] },
      { nombre: "B" }] };
    const e = estadoDe(conObs);
    ok("aparece un paso para completar lo marcado", paso(e, "observaciones").estado === E.PENDIENTE);
    ok("contando productos, no observaciones", paso(e, "observaciones").cuantos === 1);
    ok("y se dice que no corre prisa", /No corre prisa/.test(paso(e, "observaciones").accion));
    ok("sin nada observado, el paso no aplica", paso(estadoDe(completo), "observaciones").estado === E.NO_APLICA);
  }

  console.log("— SE PUEDE ESCONDER, Y NO BLOQUEA NADA —");
  {
    const cfg = E.ocultar({});
    ok("esconderlo se guarda", cfg.oculto === true);
    ok("y entonces no se ve", !estadoDe({ ...vacio, oculto: true }).visible);
    ok("pero el estado sigue siendo el verdadero",
      estadoDe({ ...vacio, oculto: true }).progreso.hechos === 0);
    ok("y lo que falta sigue sabiéndose", estadoDe({ ...vacio, oculto: true }).siguiente.id === "negocio");
    ok("volver a mostrarlo quita la marca", E.mostrar(cfg).oculto === undefined);
    ok("la clave es por negocio", E.claveEstreno("ws1") === "config:estreno:ws1");
  }

  console.log("— CASOS BORDE —");
  {
    ok("un contexto nulo no revienta", estadoDe(null).progreso.total > 0);
    ok("sin estado no se inventa texto", E.legible(null) === "");
    ok("cada paso dice POR QUÉ, no solo qué", E.PASOS.every((p) => String(p.porque || "").length > 20));
    ok("y qué hacer", E.PASOS.every((p) => String(p.accion || "").length > 10));
    const ids = E.PASOS.map((p) => p.id);
    ok("no hay dos pasos con el mismo id", new Set(ids).size === ids.length);
  }

  console.log("\nRESULTADO estreno: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
