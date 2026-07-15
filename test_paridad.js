/* ============================================================================
   TEST DE PARIDAD — el validador inline de client/src/App.jsx vs. el estándar.
   ----------------------------------------------------------------------------
   El validador vive en DOS sitios: validador_v6.js (lo prueba test_validador.js)
   y, inline, dentro de client/src/App.jsx (lo que realmente corre la app). Si
   divergen, la app se aparta del estándar EN SILENCIO y el test de siempre
   seguiría dando 36/36 porque prueba el otro archivo.

   Este test cierra ese hueco: extrae las funciones puras de App.jsx (por balance
   de llaves) a un módulo temporal y les corre EXACTAMENTE la misma batería de 36
   de test_validador.js (redirigiendo su require a ese módulo). Cualquier
   divergencia salta aquí.

   `npm test` ejecuta test_validador.js Y este. Ambos deben dar 36/36.
   ============================================================================ */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const RAIZ = __dirname;
const APP = path.join(RAIZ, "client", "src", "App.jsx");
const TEST = path.join(RAIZ, "test_validador.js");
const TMP_MOD = path.join(RAIZ, "._paridad_app.cjs");
const TMP_TEST = path.join(RAIZ, "._paridad_test.cjs");

console.log("— PARIDAD: validador extraído de client/src/App.jsx —");

let codigoSalida = 0;
try {
  const src = fs.readFileSync(APP, "utf8");

  // Extrae una `function NOMBRE(...) { ... }` completa por balance de llaves.
  // Las llaves dentro de regex ({1,3}, {12,13}, {8,}) están balanceadas, así que
  // el conteo neto no se altera.
  function extraerFn(nombre) {
    const m = new RegExp("function\\s+" + nombre + "\\s*\\(").exec(src);
    if (!m) throw new Error("No se encontró la función '" + nombre + "' en App.jsx");
    let i = src.indexOf("{", m.index);
    if (i < 0) throw new Error("Cuerpo no encontrado para '" + nombre + "'");
    let depth = 0, j = i;
    for (; j < src.length; j++) {
      const c = src[j];
      if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) { j++; break; } }
    }
    return src.slice(m.index, j);
  }

  // Extrae `const NOMBRE = ...;` (una sentencia hasta el primer ';').
  function extraerConst(nombre) {
    const m = new RegExp("const\\s+" + nombre + "\\s*=[\\s\\S]*?;").exec(src);
    if (!m) throw new Error("No se encontró la constante '" + nombre + "' en App.jsx");
    return m[0];
  }

  const modulo = [
    "/* Generado por test_paridad.js — extracto de client/src/App.jsx. No editar. */",
    extraerConst("KELVIN4"),
    extraerFn("limpiarNombre"),
    extraerFn("advertenciasRef"),
    extraerFn("validar"),
    extraerFn("auditarCatalogo"),
    "module.exports = { limpiarNombre, advertenciasRef, validar, auditarCatalogo };",
    "",
  ].join("\n\n");
  fs.writeFileSync(TMP_MOD, modulo);

  // Reutiliza la MISMA batería: redirige el require de test_validador.js al módulo extraído.
  const testSrc = fs.readFileSync(TEST, "utf8");
  const redirigido = testSrc.replace(
    /require\(\s*["']\.\/validador_v6\.js["']\s*\)/,
    'require("./._paridad_app.cjs")'
  );
  if (redirigido === testSrc) {
    throw new Error("No se pudo redirigir el require de test_validador.js (¿cambió su formato?).");
  }
  fs.writeFileSync(TMP_TEST, redirigido);

  // Ejecuta la batería en un proceso hijo (hereda la salida; su código refleja pass/fail).
  execFileSync(process.execPath, [TMP_TEST], { stdio: "inherit" });
} catch (e) {
  codigoSalida = (e && typeof e.status === "number") ? e.status : 1;
  if (e && e.message && codigoSalida === 1 && !/RESULTADO/.test(String(e.message))) {
    console.error("  ✗ Error de paridad: " + e.message);
  }
} finally {
  for (const f of [TMP_MOD, TMP_TEST]) {
    try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch (e) {}
  }
}

process.exit(codigoSalida);
