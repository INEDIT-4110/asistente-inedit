/* ============================================================================
   BATERÍA DE IDENTIDAD — Fase 7
   ----------------------------------------------------------------------------
   Dos cosas que se rompen EN SILENCIO si nadie las vigila:

   1) TOKEN INEXISTENTE. `style={{ background: C.cyanbg }}` con `cyanbg` sin
      definir no lanza ningún error: React escribe `undefined` y el fondo
      simplemente no aparece. Pasó de verdad (9 usos de `C.cyanbg` sin
      definición, encontrados en la Fase 7). Esta guarda compara lo USADO
      contra lo DEFINIDO y falla si algo no existe.

   2) CONTRASTE. La paleta tiene números medidos (WCAG 2.1) y deben SEGUIR
      cumpliéndose si alguien retoca un color. Se recalculan aquí, no se
      confían a un comentario.

   Sin red, determinista.
   ============================================================================ */
const fs = require("fs");

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (x !== undefined ? "  -> " + JSON.stringify(x) : "")); } };

const app = fs.readFileSync(__dirname + "/client/src/App.jsx", "utf8");
/* Los comentarios se quitan ANTES de buscar tokens: si no, una frase como
   «el mismo C.x de siempre» se leería como un token fantasma y la guarda
   daría un falso positivo permanente (que es como mueren las guardas). */
const codigo = app.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/[^\n]*/g, "$1 ");

/* ---------- 1 · Guarda de tokens ---------- */
const bloque = codigo.match(/const C = \{[\s\S]*?\n\};/);
const definidas = new Set();
if (bloque) for (const m of bloque[0].matchAll(/(?:^|[{,]\s*|\n\s*)([a-zA-Z][a-zA-Z0-9]*)\s*:/g)) definidas.add(m[1]);
const usadas = new Set();
for (const m of codigo.matchAll(/\bC\.([a-zA-Z][a-zA-Z0-9]*)/g)) usadas.add(m[1]);

const huerfanas = [...usadas].filter((k) => !definidas.has(k));
ok("todo C.x usado está definido en el objeto C (sin tokens fantasma)", huerfanas.length === 0, huerfanas);
ok("el objeto C se pudo leer", !!bloque && definidas.size > 5, definidas.size);

/* Los colores de marca son CONSTANTES: no pueden volverse variables de tema. */
ok("C.marca es negro literal (barra de marca igual en los dos modos)", /marca:\s*"#000000"/.test(app));
ok("C.sobreMarca es blanco literal", /sobreMarca:\s*"#FFFFFF"/.test(app));
ok("C.sobreCian es negro literal (blanco sobre cian daría 2.03:1)", /sobreCian:\s*"#000000"/.test(app));

/* Ningún hex de la paleta VIEJA puede volver (navy y compañía). */
const viejos = ["#1B2A4A", "#131F38", "#0A9FBA", "#E6F8FC", "#EFF4F7", "#CFDCE4", "#F2F7FA", "#22343A", "#5C6B70", "#B23A48"];
const revividos = viejos.filter((h) => app.includes('"' + h + '"'));
ok("no reaparecen colores de la paleta vieja (navy/papel frío)", revividos.length === 0, revividos);

/* Los dos modos deben declarar el MISMO juego de variables. */
const claro = (app.match(/:root \{([\s\S]*?)\}/) || [])[1] || "";
const bodega = (app.match(/:root\[data-tema="bodega"\] \{([\s\S]*?)\}/) || [])[1] || "";
const varsDe = (s) => new Set([...s.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
const vc = varsDe(claro), vb = varsDe(bodega);
ok("el modo bodega define TODAS las variables del modo mostrador",
  vc.size > 10 && [...vc].every((v) => vb.has(v)), [...vc].filter((v) => !vb.has(v)));

/* Toda var(--x) usada en el código debe existir en :root. */
const usadasVar = new Set([...app.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]));
const varsHuerfanas = [...usadasVar].filter((v) => !vc.has(v));
ok("toda var(--x) usada está declarada en :root", varsHuerfanas.length === 0, varsHuerfanas);

/* ---------- 2 · Contraste medido (WCAG 2.1) ---------- */
function lin(c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function lum(hex) {
  const h = hex.replace("#", "");
  return 0.2126 * lin(parseInt(h.slice(0, 2), 16)) + 0.7152 * lin(parseInt(h.slice(2, 4), 16)) + 0.0722 * lin(parseInt(h.slice(4, 6), 16));
}
const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
const r2 = (a, b) => Math.round(ratio(a, b) * 100) / 100;

/* Se leen los valores REALES del <style>, no una copia: si alguien cambia un
   color y rompe el contraste, esta batería lo dice. */
function valor(bloqueTexto, nombre) {
  const m = bloqueTexto.match(new RegExp(nombre + ":\\s*(#[0-9A-Fa-f]{6})"));
  return m ? m[1].toUpperCase() : null;
}
const AA = 4.5;
const casos = [
  ["mostrador: texto sobre superficie", valor(claro, "--texto"), valor(claro, "--sup"), AA],
  ["mostrador: texto-2 (secundario) sobre superficie", valor(claro, "--texto-2"), valor(claro, "--sup"), AA],
  ["mostrador: cian-txt sobre superficie", valor(claro, "--cian-txt"), valor(claro, "--sup"), AA],
  ["mostrador: ámbar sobre su fondo de badge", valor(claro, "--ambar"), valor(claro, "--ambar-bg"), AA],
  ["mostrador: rojo sobre su fondo de badge", valor(claro, "--rojo"), valor(claro, "--rojo-bg"), AA],
  ["mostrador: verde sobre su fondo de badge", valor(claro, "--verde"), valor(claro, "--verde-bg"), AA],
  ["mostrador: cian-txt sobre cian-suave", valor(claro, "--cian-txt"), valor(claro, "--cian-suave"), AA],
  ["bodega: texto sobre superficie", valor(bodega, "--texto"), valor(bodega, "--sup"), AA],
  ["bodega: texto-2 (secundario) sobre superficie", valor(bodega, "--texto-2"), valor(bodega, "--sup"), AA],
  ["bodega: cian-txt sobre superficie", valor(bodega, "--cian-txt"), valor(bodega, "--sup"), AA],
  ["bodega: ámbar sobre su fondo de badge", valor(bodega, "--ambar"), valor(bodega, "--ambar-bg"), AA],
  ["bodega: rojo sobre su fondo de badge", valor(bodega, "--rojo"), valor(bodega, "--rojo-bg"), AA],
  ["bodega: verde sobre su fondo de badge", valor(bodega, "--verde"), valor(bodega, "--verde-bg"), AA],
  ["bodega: cian-txt sobre cian-suave", valor(bodega, "--cian-txt"), valor(bodega, "--cian-suave"), AA],
];
for (const [nombre, fg, bg, min] of casos) {
  if (!fg || !bg) { ok(nombre + " (colores legibles del <style>)", false, { fg, bg }); continue; }
  const m = r2(fg, bg);
  ok(nombre + ": " + m + ":1 (mín " + min + ")", m >= min, { fg, bg, medido: m });
}

/* ----------------------------------------------------------------------------
   EL NEGOCIO QUE SE MUESTRA ES EL NEGOCIO QUE SE ESCRIBE.
   `wsId` arranca en DEFAULT_WS[0], que puede no estar en `config:workspaces`
   (renombrado o borrado). La cabecera usa `workspaces.find(...) || workspaces[0]`
   y NO se cae; `wsId` sí queda apuntando a un negocio fantasma. Resultado: se ve
   «Ferretería INEDIT» con catálogo en blanco, y lo que se cree ahí se guarda
   bajo otro negocio, invisible. Medido con dato real: config:workspaces tenía
   [inedit-ferreteria, prueba-desechable] y wsId valía inedit-electricos.
---------------------------------------------------------------------------- */
const cargaWs = (app.match(/async function cargarWorkspaces\(\)[\s\S]*?\n  \}/) || [""])[0];
ok("cargarWorkspaces realinea wsId si no está en la lista guardada",
  /setWsId\(/.test(cargaWs) && /some\(\s*\(?\w+\)?\s*=>\s*\w+\.id\s*===/.test(cargaWs),
  { encontrado: /setWsId\(/.test(cargaWs) });
ok("el realineo cae al PRIMER negocio de la lista guardada, no a DEFAULT_WS",
  /migrado\[0\]\.id/.test(cargaWs));
/* El saludo se arma una sola vez con DEFAULT_WS[0]: si no se rehace, la
   conversación da la bienvenida a un negocio distinto del que se está usando. */
ok("al realinear también se rehace el saludo del negocio activo",
  /nuevaConversacion\(realinear\)/.test(cargaWs));

/* ----------------------------------------------------------------------------
   LA RED DE SEGURIDAD NO PUEDE CAERSE EN SILENCIO.
   `guardarProgreso` aísla su fallo a propósito (que no se guarde el progreso no
   debe tumbar la escritura de productos). Pero si además no avisa, el dueño ve
   la barra avanzar creyendo que puede cerrar la pestaña. Medido con las 728: la
   base se quedó en 55 mientras la barra marcaba 177.
---------------------------------------------------------------------------- */
const guardaProg = (app.match(/async function guardarProgreso\([\s\S]*?\n  \}/) || [""])[0];
ok("guardarProgreso avisa al dueño cuando falla varias veces seguidas",
  /setAviso\(/.test(guardaProg) && /fallosProgresoRef/.test(guardaProg));
ok("el contador de fallos se reinicia cuando vuelve a guardar",
  /fallosProgresoRef\.current = 0/.test(guardaProg));
ok("avisa UNA vez (=== 3), no en cada línea del lote",
  /fallosProgresoRef\.current === 3/.test(guardaProg));

/* ----------------------------------------------------------------------------
   DOS CARGAS DE NEGOCIO A LA VEZ: gana la que llega, no la que vale.
   Al arrancar se disparan la del montaje y la del realineo. Sin guarda, la
   respuesta vieja pisa a la buena y se ve «Ferretería INEDIT · Catálogo (0)»
   con 35 productos en la base — que se lee como pérdida de datos y es falso.
---------------------------------------------------------------------------- */
const cargaNeg = (app.match(/async function cargarNegocio\(id\) \{[\s\S]*?\n  \}/) || [""])[0];
ok("cargarNegocio marca cuál es la carga vigente", /cargaRef\.current = id/.test(cargaNeg));
ok("descarta la respuesta que llega tarde en vez de pintarla",
  (cargaNeg.match(/if \(!vigente\(\)\) return/g) || []).length >= 3);
ok("el catálogo solo se vacía si esa carga sigue siendo la vigente",
  /catch \(e\) \{ if \(vigente\(\)\) setCatalogo\(\[\]\); \}/.test(cargaNeg));

/* ----------------------------------------------------------------------------
   LAS DOS VÍAS POR LAS QUE ENTRA UN PRODUCTO TIENEN QUE HACER LO MISMO.
   Un producto llega al catálogo por el bucle del lote o por aprobar una
   categoría que la compuerta retenía. La segunda es la PRINCIPAL en una
   importación real (178 de 235 en Ferretería), y se había quedado atrás tres
   veces seguidas —sin aprendizaje, sin precio, sin cantidad inicial—, cada una
   encontrada por separado. Estas guardas comprueban que los efectos viven en
   UNA sola implementación y que las dos vías la llaman.
---------------------------------------------------------------------------- */
const resolverGrupo = (app.match(/async function resolverGrupoCategoria[\s\S]*?\n  \}/) || [""])[0];
ok("el precio de la fila tiene UNA sola implementación",
  (app.match(/async function aplicarPrecioDeFila/g) || []).length === 1);
ok("las dos vías la llaman (lote y compuerta)",
  (app.match(/aplicarPrecioDeFila\(/g) || []).length >= 3);
ok("la compuerta aplica el precio", /aplicarPrecioDeFila\(/.test(resolverGrupo));
ok("la compuerta inyecta la cantidad inicial", /inyectarCantidadInicial\(/.test(resolverGrupo));
ok("la compuerta aprende", /registrarAprendizaje\(/.test(resolverGrupo));
ok("la compuerta registra el producto para el reporte (o el CUADRE no cierra)",
  /est\.guardados\.push\(reg\)/.test(resolverGrupo));
ok("y anota la reclasificación igual que el lote", /reclasificada/.test(resolverGrupo));
ok("la cantidad inicial también tiene una sola implementación",
  (app.match(/function inyectarCantidadInicial/g) || []).length === 1);

/* Un 500 del servidor tiene que dejar rastro de su causa. */
const kv = fs.readFileSync(__dirname + "/server/routes/kv.js", "utf8");
ok("ningún 500 de kv responde sin registrar el error real",
  !/return res\.status\(500\)\.json/.test(kv.replace(/function fallo[\s\S]*?\n\}/, "")));
ok("el registro del 500 lleva el código de Postgres y NUNCA el valor guardado",
  /e\.code/.test(kv) && !/console\.error\([^)]*jsonText/.test(kv));

/* ----------------------------------------------------------------------------
   LOS CAMPOS DE FORMULARIO TAMBIÉN CAMBIAN CON EL MODO.
   El modo oscuro se quedaba a medias en ellos: 33 de los 41 input/select/
   textarea no fijaban color ni fondo, así que el navegador los pintaba con sus
   valores por defecto — campo blanco con letra clara, invisible. Se vio al
   editar un producto en la lista y en el buscador del catálogo.
   La cura es UNA regla global, no 33 estilos sueltos: un parche por campo se
   desincroniza, y el campo que se añada mañana nacería roto otra vez.
---------------------------------------------------------------------------- */
ok("hay una regla global que da color y fondo a los campos",
  /\n\s*input, select, textarea \{[^}]*background: var\(--sup\)[^}]*color: var\(--texto\)/.test(app));
ok("las opciones del desplegable nativo también (se pintan fuera de la página)",
  /select option \{[^}]*background: var\(--sup\)[^}]*color: var\(--texto\)/.test(app));
ok("el navegador sabe de qué color pintar flechas, cursor y scroll",
  /:root \{ color-scheme: light; \}/.test(app) && /data-tema="bodega"\] \{ color-scheme: dark; \}/.test(app));
ok("las casillas no heredan fondo de campo (quedarían como un rectángulo)",
  /input\[type="checkbox"\], input\[type="radio"\] \{ background: none/.test(app));
ok("el texto de sugerencia usa el color secundario del tema",
  /::placeholder \{ color: var\(--texto-2\)/.test(app));
/* Y que no vuelva el apaño: un color fijo dentro de un campo es el bug otra vez. */
ok("ningún campo lleva un color fijo en su estilo (era el apaño del mismo bug)",
  !/style=\{\{ color: "#000" \}\}/.test(app));

/* Un backtick dentro del bloque <style>{` … `} CIERRA la cadena y el build
   revienta con un error de sintaxis que no menciona el backtick por ninguna
   parte. Me pasó escribiendo estos mismos comentarios: puse `color-scheme`
   entre comillas invertidas por costumbre de markdown. La batería lo caza en
   un segundo; el build tarda ocho y el mensaje no ayuda. */
{
  const ini = app.indexOf("<style>{`");
  const fin = app.indexOf("`}</style>", ini);
  const bloque = ini >= 0 && fin > ini ? app.slice(ini + 9, fin) : "";
  ok("el bloque <style> no contiene backticks (cerrarían la cadena)",
    ini >= 0 && fin > ini && !bloque.includes("`"));
}

/* La regla que motivó separar los dos cianes. */
ok("negro sobre cian puro pasa AA (" + r2("#000000", "#07C7E7") + ":1)", r2("#000000", "#07C7E7") >= AA);
ok("blanco sobre cian puro NO pasa (" + r2("#FFFFFF", "#07C7E7") + ":1) — por eso el texto encima del cian es negro",
  r2("#FFFFFF", "#07C7E7") < AA);
ok("texto sobre la barra de marca (blanco/negro) = 21:1", r2("#FFFFFF", "#000000") === 21);

console.log("\nRESULTADO identidad: " + pass + " ✓ / " + fail + " ✗");
process.exit(fail ? 1 : 0);
