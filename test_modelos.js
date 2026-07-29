/* ============================================================================
   BATERÍA DEL MODO DE TRABAJO — server/modelos.js (Fase 7B)
   ----------------------------------------------------------------------------
   Lo que protege: que el selector de modo de trabajo CAMBIE EL MODELO DE VERDAD.
   Un selector que se ve bien pero no cambia nada sería peor que no tenerlo:
   la persona creería estar pagando por precisión que nunca recibe (o ahorrando
   lo que no ahorra).

   Y la otra mitad, igual de importante: que el LOTE ignore el perfil. Quien
   procesa 600 líneas no debe poder multiplicar la factura sin enterarse.
   ============================================================================ */
const { elegirModelo, normalizarPerfil, PERFILES, PERFIL_POR_DEFECTO } = require("./server/modelos");

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  -> " + JSON.stringify(x) : "")); } };

/* Entorno de prueba: nombres distintos y reconocibles para no confundir cuál salió. */
const env = { ANTHROPIC_MODEL: "modelo-bueno", ANTHROPIC_MODEL_LOTE: "modelo-barato" };
const el = (o) => elegirModelo({ env, ...o });

console.log("— EL PERFIL CAMBIA EL MODELO EN LO INTERACTIVO —");
ok("económico -> modelo barato, esfuerzo bajo",
  el({ perfil: "economico" }).modelo === "modelo-barato" && el({ perfil: "economico" }).esfuerzo === "low", el({ perfil: "economico" }));
ok("equilibrado -> modelo bueno, esfuerzo bajo",
  el({ perfil: "equilibrado" }).modelo === "modelo-bueno" && el({ perfil: "equilibrado" }).esfuerzo === "low", el({ perfil: "equilibrado" }));
ok("máxima precisión -> modelo bueno, esfuerzo MEDIO",
  el({ perfil: "maxima" }).modelo === "modelo-bueno" && el({ perfil: "maxima" }).esfuerzo === "medium", el({ perfil: "maxima" }));
ok("los tres perfiles NO dan todos el mismo resultado (el selector sirve)",
  new Set(PERFILES.map((p) => el({ perfil: p }).modelo + "|" + el({ perfil: p }).esfuerzo)).size === 3,
  PERFILES.map((p) => el({ perfil: p })));

console.log("— EL LOTE IGNORA EL PERFIL (protección de gasto) —");
for (const p of PERFILES) {
  ok("lote con perfil «" + p + "» -> SIEMPRE modelo barato y esfuerzo bajo",
    el({ mode: "lote", perfil: p }).modelo === "modelo-barato" && el({ mode: "lote", perfil: p }).esfuerzo === "low",
    el({ mode: "lote", perfil: p }));
}
ok("lote se marca como lote", el({ mode: "lote" }).esLote === true);
ok("interactivo no se marca como lote", el({ mode: "interactivo" }).esLote === false);

console.log("— FALLO CERRADO AL PERFIL INTERMEDIO —");
ok("perfil vacío -> equilibrado", el({ perfil: "" }).perfil === "equilibrado");
ok("perfil desconocido -> equilibrado", el({ perfil: "carisimo" }).perfil === "equilibrado");
ok("perfil manipulado (objeto) -> equilibrado", el({ perfil: { a: 1 } }).perfil === "equilibrado");
ok("sin perfil -> equilibrado (ni el más caro ni el más barato por accidente)",
  el({}).perfil === PERFIL_POR_DEFECTO && el({}).modelo === "modelo-bueno" && el({}).esfuerzo === "low");
ok("normalizarPerfil respeta mayúsculas/espacios", normalizarPerfil("  MAXIMA ") === "maxima");

console.log("— ESCALADO: sube un escalón, nunca baja —");
ok("económico + escalar -> sube a medio (sin cambiar de modelo)",
  el({ perfil: "economico", escalar: true }).esfuerzo === "medium" && el({ perfil: "economico", escalar: true }).modelo === "modelo-barato");
ok("equilibrado + escalar -> medio", el({ perfil: "equilibrado", escalar: true }).esfuerzo === "medium");
ok("máxima + escalar -> sigue medio (tope, no puja infinita)", el({ perfil: "maxima", escalar: true }).esfuerzo === "medium");
ok("lote + escalar -> sube el esfuerzo pero NO cambia de modelo",
  el({ mode: "lote", escalar: true }).modelo === "modelo-barato" && el({ mode: "lote", escalar: true }).esfuerzo === "medium");

console.log("— VALORES POR DEFECTO SIN ENTORNO (no revienta) —");
const sinEnv = elegirModelo({ perfil: "equilibrado" });
ok("sin variables de entorno cae a los modelos por defecto", /sonnet/.test(sinEnv.modelo), sinEnv);
ok("sin entorno, económico cae al modelo barato por defecto", /haiku/.test(elegirModelo({ perfil: "economico" }).modelo));

console.log("\nRESULTADO modelos: " + pass + " ✓ / " + fail + " ✗");
process.exit(fail ? 1 : 0);
