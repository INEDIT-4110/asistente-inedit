/* ============================================================================
   ELECCIÓN DE MODELO Y ESFUERZO — una sola fuente, pura y probable.
   ----------------------------------------------------------------------------
   Antes esto era un ternario dentro de la ruta: imposible de probar sin llamar
   a la API. Aquí es una función pura (entra el entorno por parámetro, no se lee
   `process.env` dentro), así una batería puede comprobar que el MODO DE TRABAJO
   que elige la persona cambia el modelo de verdad — no solo la interfaz.

   DOS EJES, que no se confunden:

   · El MODO (`mode`) lo decide el SISTEMA según lo que se está haciendo:
     `lote` = importar una lista (volumen, líneas simples) -> siempre el modelo
     barato. El perfil NO lo cambia: quien procesa 600 líneas no debe poder
     dispararse la factura sin enterarse.

   · El PERFIL (`perfil`) lo decide la PERSONA para el trabajo interactivo:
       economico   -> modelo barato, esfuerzo bajo   (productos simples)
       equilibrado -> modelo bueno,  esfuerzo bajo   (el de siempre, por defecto)
       maxima      -> modelo bueno,  esfuerzo medio  (lo ambiguo, cuesta más)

   · `escalar` es el reintento automático cuando la respuesta no se pudo validar:
     sube UN escalón desde donde esté, nunca baja.
   ============================================================================ */

const PERFILES = ["economico", "equilibrado", "maxima"];
const PERFIL_POR_DEFECTO = "equilibrado";

/* Cualquier valor desconocido, vacío o manipulado cae al perfil intermedio:
   ni el más caro (sorpresa en la factura) ni el más barato (peor calidad sin
   que nadie lo haya pedido). */
function normalizarPerfil(valor) {
  const p = String(valor || "").toLowerCase().trim();
  return PERFILES.includes(p) ? p : PERFIL_POR_DEFECTO;
}

/* Un escalón más de esfuerzo, con tope. No existe "alto" en este proxy: el
   escalado es una segunda oportunidad, no una puja sin techo. */
function subirEsfuerzo(nivel) {
  return nivel === "low" ? "medium" : "medium";
}

/* elegirModelo({ mode, perfil, escalar, env }) -> { modelo, esfuerzo, perfil, esLote }
   `env` entra por parámetro para poder probar sin tocar el entorno real. */
function elegirModelo({ mode, perfil, escalar, env } = {}) {
  const e = env || {};
  const barato = e.ANTHROPIC_MODEL_LOTE || "claude-haiku-4-5";
  const bueno = e.ANTHROPIC_MODEL || "claude-sonnet-5";
  const esLote = mode === "lote";
  const p = normalizarPerfil(perfil);

  let modelo, esfuerzo;
  if (esLote) {
    /* El lote ignora el perfil A PROPÓSITO: es volumen de líneas simples y su
       coste se multiplica por cientos. Que la persona elija "máxima precisión"
       para un producto difícil no debe convertir una importación de 600 líneas
       en 600 llamadas caras. */
    modelo = barato; esfuerzo = "low";
  } else if (p === "economico") {
    modelo = barato; esfuerzo = "low";
  } else if (p === "maxima") {
    modelo = bueno; esfuerzo = "medium";
  } else {
    modelo = bueno; esfuerzo = "low";
  }

  if (escalar) esfuerzo = subirEsfuerzo(esfuerzo);
  return { modelo, esfuerzo, perfil: p, esLote };
}

/* Lo que se le muestra a la persona: lenguaje de NEGOCIO, no de modelos.
   Nadie en un mostrador sabe qué es Haiku ni qué es "effort medium". */
const DESCRIPCION_PERFILES = {
  economico: { nombre: "Económico", ayuda: "Más barato y rápido. Va bien con productos simples y bien descritos." },
  equilibrado: { nombre: "Equilibrado", ayuda: "El punto medio recomendado: buena calidad a un costo razonable." },
  maxima: { nombre: "Máxima precisión", ayuda: "Para productos ambiguos o difíciles de clasificar. Cuesta más por producto." },
};

module.exports = { elegirModelo, normalizarPerfil, PERFILES, PERFIL_POR_DEFECTO, DESCRIPCION_PERFILES };
