/* ============================================================================
   BATERÍA · PRODUCTOS PARECIDOS.
   ----------------------------------------------------------------------------
   Lo que protege: que el gemelo se avise ANTES de crearlo, en los dos caminos
   —uno a uno y en masa—, sin convertirse en un aviso que se aprende a ignorar.

   Los casos dorados salen del catálogo REAL de Ferretería, no de nombres
   inventados: el que lo destapó («UNIÓN 3/4 PRESIÓN» frente a «UNIÓN PRESIÓN
   PAVCO 3/4») y los pares con marca / sin marca que la calibración encontró.
   ============================================================================ */
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  → " + JSON.stringify(x) : "")); } };

(async () => {
  const P = await import("./client/src/lib/parecidos.js");
  const prod = (nombre, idInterno) => ({ nombre, idInterno: idInterno || nombre });

  console.log("— EL CASO QUE LO DESTAPÓ —");
  {
    const cat = [prod("UNIÓN 3/4 PRESIÓN")];
    const h = P.parecidosDe(prod("UNIÓN PRESIÓN PAVCO 3/4"), cat);
    ok("avisa del gemelo aunque cambie el orden de las palabras", h.length === 1, h);
    ok("y dice cuánto se parecen", h[0].parecido >= P.UMBRAL, h[0].parecido);
    ok("el orden no importa: la medida es de conjuntos",
      P.parecido("UNIÓN 3/4 PRESIÓN", "UNIÓN PRESIÓN 3/4") === 1);
  }

  console.log("— UNA MEDIDA DISTINTA SON DOS PRODUCTOS —");
  {
    /* El aviso más molesto posible sería este, y por eso se ataja aparte:
       comparten casi todas las señas y no son el mismo producto ni de lejos. */
    const cat = [prod('TUBO PVC PRESIÓN 1/2"')];
    ok("1/2 y 3/4 NO se avisan", P.parecidosDe(prod('TUBO PVC PRESIÓN 3/4"'), cat).length === 0);
    ok("pero la MISMA medida sí", P.parecidosDe(prod('TUBO PVC PRESIÓN 1/2" PAVCO'), cat).length === 1);
    ok("un número mixto cuenta como medida", P.medidas('CODO 1_1/2" PVC').includes("1_1/2"));
    ok("y una medida con unidad también", P.medidas("PANEL LED 18W").includes("18W"));
    ok("si uno no declara medida, no se descarta por eso",
      !P.medidasIncompatibles("LLANA LISA ALUMINIO", 'LLANA LISA 11" ALUMINIO'));
  }

  console.log("— LOS PARES CON MARCA / SIN MARCA (lo que encontró la calibración) —");
  {
    for (const [a, b] of [
      ['LLANA LISA 11" ALUMINIO', 'LLANA LISA TRUPER 11" ALUMINIO'],
      ['TUBO VENTILACIÓN 4" 1M', 'TUBO VENTILACIÓN PVC 4" 1M'],
      ["INTERRUPTOR DOBLE BLANCO", "INTERRUPTOR DOBLE MERCURY BLANCO"],
    ]) ok("avisa: «" + a.slice(0, 26) + "» ~ «" + b.slice(0, 30) + "»", P.parecidosDe(prod(b), [prod(a)]).length === 1,
      P.parecido(a, b));
  }

  console.log("— NUNCA SE COMPARA CONSIGO MISMO —");
  {
    const yo = prod("TUBO PVC 1/2", "IN-YO");
    ok("un producto no es su propio parecido", P.parecidosDe(yo, [yo]).length === 0);
    ok("se excluye por ID, no por nombre (el nombre es lo que cambia)",
      P.parecidosDe({ nombre: "TUBO PVC 1/2 NUEVO NOMBRE", idInterno: "IN-YO" }, [yo]).length === 0);
    ok("otro producto con el MISMO nombre y distinto ID sí se avisa",
      P.parecidosDe({ nombre: "TUBO PVC 1/2", idInterno: "IN-OTRO" }, [yo])[0].identico === true);
  }

  console.log("— EN MASA, QUE ES DONDE ENTRAN CIENTOS DE GOLPE —");
  {
    const cat = [prod("UNIÓN 3/4 PRESIÓN", "IN-A")];
    const entrantes = [
      prod("UNIÓN PRESIÓN PAVCO 3/4", "IN-B"),
      prod("CODO PVC 2 PRESIÓN", "IN-C"),
      prod("CODO PRESIÓN PVC 2", "IN-D"),        // gemelo del anterior, en la MISMA tanda
    ];
    const r = P.parecidosEnTanda(entrantes, cat);
    ok("avisa del que choca con el catálogo", r.avisos.some((a) => a.linea === 1));
    ok("y del que choca con OTRA FILA de la misma tanda", r.avisos.some((a) => a.linea === 3), r.avisos.map((a) => a.linea));
    ok("cuenta cuántas se revisaron y cuántas avisan", r.revisados === 3 && r.conAviso === 2, r);
    ok("cada aviso dice de qué línea es", r.avisos.every((a) => a.linea > 0));
  }

  console.log("— NO MOLESTA MÁS DE LA CUENTA —");
  {
    const cat = [prod("MARTILLO UÑA 16OZ MADERA")];
    ok("dos productos distintos no se avisan", P.parecidosDe(prod("DESTORNILLADOR PALA 1/4"), cat).length === 0);
    ok("compartir una palabra común no basta", P.parecidosDe(prod("MARTILLO BOLA 32OZ ACERO"), cat).length === 0);
    ok("las palabras vacías no cuentan como parecido",
      P.señas("TUBO DE PVC PARA LA CASA").join() === "TUBO,PVC,CASA");
    ok("el umbral está medido contra el catálogo real, no elegido a ojo", P.UMBRAL === 0.75);
  }

  console.log("— CASOS BORDE —");
  {
    ok("sin nombre no avisa nada", P.parecidosDe({ nombre: "" }, [prod("X")]).length === 0);
    ok("catálogo vacío no revienta", P.parecidosDe(prod("X"), []).length === 0);
    ok("y uno nulo tampoco", P.parecidosDe(prod("X"), null).length === 0);
    ok("una tanda vacía cuadra", P.parecidosEnTanda([], []).revisados === 0);
    ok("un producto sin nombre en el catálogo se ignora", P.parecidosDe(prod("TUBO PVC"), [{ idInterno: "z" }]).length === 0);
    ok("el tope limita cuántos se muestran",
      P.parecidosDe(prod("TUBO PVC 1"), Array.from({ length: 9 }, (_, i) => prod("TUBO PVC 1", "id" + i)), { tope: 3 }).length === 3);
    ok("sin parecidos no inventa texto", P.legible([], "X") === "");
    ok("con parecidos el texto deja decidir, no recomienda",
      /decide si es el mismo o uno distinto/.test(P.legible([{}], "TUBO")));
  }

  console.log("\nRESULTADO parecidos: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
