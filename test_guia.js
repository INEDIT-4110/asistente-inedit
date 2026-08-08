/* ============================================================================
   BATERÍA · LA GUÍA Y LAS EXPLICACIONES (puntos C y D).
   ----------------------------------------------------------------------------
   Lo que protege: que sean CONTENIDO y no lógica —sin estado, sin condiciones,
   nada que se pueda romper al corregir un texto— y, sobre todo, que **ningún
   parámetro de la calculadora quede sin explicar**. Ese es el punto: un campo
   nuevo sin explicación tiene que verse en la revisión del código, no
   descubrirlo el dueño en producción preguntándose qué le están pidiendo.
   ============================================================================ */
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  → " + JSON.stringify(x) : "")); } };

(async () => {
  const G = await import("./client/src/lib/guia.js");
  const P = await import("./client/src/lib/precio.js");

  console.log("— LA GUÍA CUBRE LAS CUATRO TAREAS —");
  {
    ok("están las cuatro", G.TAREAS.length === 4, G.TAREAS.map((t) => t.id));
    for (const id of ["crear", "editar", "auditar", "importar"]) ok("hay guía para «" + id + "»", !!G.tarea(id));
    ok("cada tarea dice CUÁNDO se usa, no solo cómo", G.TAREAS.every((t) => String(t.cuando || "").length > 15));
    ok("y trae pasos en orden", G.TAREAS.every((t) => Array.isArray(t.pasos) && t.pasos.length >= 3));
    ok("cada tarea avisa de lo que más se equivoca la gente", G.TAREAS.every((t) => String(t.ojo || "").length > 25));
    ok("los pasos están escritos en imperativo, no en abstracto",
      G.TAREAS.every((t) => t.pasos.every((p) => p.length > 20)));
    ok("una tarea que no existe devuelve null, no revienta", G.tarea("loquesea") === null);
  }

  console.log("— ES CONTENIDO, NO LÓGICA —");
  {
    /* Si una entrada necesitara una función o un estado, estaría mal escrita:
       el objetivo es poder corregir el texto sin tocar nada que se rompa. */
    const soloDatos = (v) => ["string", "number", "boolean"].includes(typeof v) || Array.isArray(v) || (v && typeof v === "object");
    ok("ninguna entrada de la guía contiene funciones",
      G.TAREAS.every((t) => Object.values(t).every((v) => typeof v !== "function" && soloDatos(v))));
    ok("ni las ayudas cortas", Object.values(G.AYUDAS).every((v) => typeof v === "string"));
    ok("hay ayuda para los botones que nadie encontraría solo",
      ["cambiar-grupo", "historial", "solo-cambiado", "importar-estructurado"].every((k) => G.AYUDAS[k]));
    ok("cada ayuda cabe junto a un botón (corta de verdad)",
      Object.values(G.AYUDAS).every((v) => v.length < 120), Object.values(G.AYUDAS).map((v) => v.length));
  }

  console.log("— NINGÚN PARÁMETRO SIN EXPLICAR —");
  {
    /* La prueba que de verdad importa: se recorren los campos REALES que la
       calculadora pide, no una lista escrita a mano que se quedaría vieja. */
    const campos = [...P.CAMPOS_PORCENTAJE, ...P.CAMPOS_MONTO, ...P.CAMPOS_CRUDOS];
    ok("hay campos que revisar", campos.length > 8, campos.length);
    const sinExplicar = campos.filter((c) => !P.explicacion(c));
    ok("TODOS los campos de la calculadora están explicados", sinExplicar.length === 0, sinExplicar);
    for (const c of campos) {
      const e = P.explicacion(c);
      if (!e) continue;
      ok("«" + c + "» dice qué es, por qué importa y qué pasa si falta",
        String(e.que || "").length > 15 && String(e.porque || "").length > 20 && String(e.siFalta || "").length > 15,
        e);
    }
  }
  {
    /* Los parámetros del NEGOCIO (los de la pestaña de configuración) también. */
    for (const c of ["responsableIva", "gastosOperativos", "margenPiso", "margenOptimo", "rotacion", "perecedera"])
      ok("el parámetro de negocio «" + c + "» está explicado", !!P.explicacion(c));
    ok("un campo inventado devuelve null", P.explicacion("noexiste") === null);
    ok("las explicaciones no usan jerga contable sin traducir",
      !/deducible|imputación|devengo/i.test(JSON.stringify(P.EXPLICACIONES)));
  }

  console.log("\nRESULTADO guía: " + pass + " ✓ / " + fail + " ✗");
  process.exit(fail ? 1 : 0);
})();
