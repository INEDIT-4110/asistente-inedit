/* ============================================================================
   PRE-VUELO — revisión de la lista ANTES de gastar un solo token.
   ----------------------------------------------------------------------------
   Módulo PURO: sin React, sin red, sin estado. Todo lo que necesita entra por
   parámetro, para poder probarlo entero sin llamar a la IA.

   Lo que hace: mira la lista que el usuario va a procesar y le dice qué va a
   salir mal o caro ANTES de empezar. Nunca decide por él: unas cosas se
   excluyen (sobran) y otras solo se avisan (se corrigen, no se borran).
   ============================================================================ */

/* ---------------------------------------------------------------------------
   Clave de comparación. Solo para DETECTAR duplicados: nunca se guarda así.
   Sin esto, "brocha goya 2" y "BROCHA  GOYA 2" se pagan dos veces.
   Se quitan tildes (Tubería == Tuberia, la gente escribe de las dos formas),
   se colapsan espacios y se sube a mayúsculas.
--------------------------------------------------------------------------- */
export function claveComparacion(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

export const MAX_DESCRIPCION = 80;

/* ---------------------------------------------------------------------------
   TÉRMINOS AMBIGUOS — fuente para el CÓDIGO.
   La verdad operativa vive en la prosa de RULE_BASE (client/src/App.jsx), que
   NO se toca: está protegida por CLAUDE.md y además es el prefijo cacheado del
   proxy — cambiar sus bytes invalidaría la caché de prompts para todos.
   Por eso esta constante no se interpola allí: se mantiene aparte y una PRUEBA
   DE GUARDA comprueba que cada término sigue apareciendo literalmente en
   RULE_BASE. Si el diccionario cambia y esta lista se queda vieja, falla una
   prueba en vez de divergir en silencio.
--------------------------------------------------------------------------- */
export const TERMINOS_AMBIGUOS = ["lámpara", "enchufe", "regleta", "switch", "conductor", "luz"];

/* Familias inválidas por norma (Parte III): no agrupan nada útil. */
export const FAMILIAS_INVALIDAS = ["ELECTRICOS", "FERRETERIA", "NAVIDAD", "VARIOS", "OTROS", "GENERAL"];

/* Adjetivos que describen el producto y NO pueden estar en la categoría
   (IN-03-03: la categoría clasifica, no describe). */
export const ADJETIVOS_EN_CATEGORIA = [
  "CORRUGADA", "CORRUGADO", "UNIVERSAL", "PREMIUM", "PESADO", "PESADA",
  "SANITARIA", "FRAMELESS", "ECONOMICO", "ECONOMICA", "REFORZADO", "REFORZADA",
];

/* Cada hallazgo dice si se puede arreglar EXCLUYENDO la fila o solo AVISANDO.
   Confundirlos hace que el usuario borre productos válidos en vez de
   corregirlos, así que la distinción es parte del dato, no de la interfaz. */
export const TIPOS = {
  vacia:          { accion: "excluir", titulo: "Filas vacías" },
  duplicada:      { accion: "excluir", titulo: "Duplicadas dentro del archivo" },
  yaEnCatalogo:   { accion: "excluir", titulo: "Ya están en el catálogo" },
  ejemplo:        { accion: "excluir", titulo: "Ejemplos de la plantilla sin borrar" },
  larga:          { accion: "avisar",  titulo: "Descripción de más de " + MAX_DESCRIPCION + " caracteres" },
  ambigua:        { accion: "avisar",  titulo: "Términos ambiguos" },
  clasificacion:  { accion: "avisar",  titulo: "Clasificación que el estándar no admite" },
};

function palabraSuelta(texto, termino) {
  const t = claveComparacion(termino);
  return claveComparacion(texto).split(/[^A-ZÑ0-9]+/).includes(t);
}

/* ---------------------------------------------------------------------------
   revisar(filas, opciones) -> { hallazgos, porFila, resumen }
     filas    : [{ descripcion, categoria, familia, ... }]
     catalogo : productos ya guardados del negocio (para el escenario 6)
     ejemplos : descripciones de ejemplo de la plantilla (una sola fuente,
                compartida con el generador de la plantilla)
--------------------------------------------------------------------------- */
export function revisar(filas, { catalogo = [], ejemplos = [] } = {}) {
  const lista = Array.isArray(filas) ? filas : [];
  const hallazgos = [];
  const porFila = lista.map(() => []);

  const anotar = (i, tipo, detalle) => { hallazgos.push({ i, tipo, detalle }); porFila[i].push(tipo); };

  const enCatalogo = new Set(catalogo.map((p) => claveComparacion(p.nombre)).filter(Boolean));
  const deEjemplo = new Set(ejemplos.map(claveComparacion).filter(Boolean));
  const vistas = new Map(); // clave -> primer índice donde apareció

  lista.forEach((fila, i) => {
    const desc = String((fila && fila.descripcion) || "");
    const clave = claveComparacion(desc);

    if (!clave) { anotar(i, "vacia", "Sin descripción."); return; }

    if (deEjemplo.has(clave)) anotar(i, "ejemplo", "Viene de los ejemplos de la plantilla.");

    if (vistas.has(clave)) anotar(i, "duplicada", "Repetida (ya está en la línea " + (vistas.get(clave) + 1) + ").");
    else vistas.set(clave, i);

    if (enCatalogo.has(clave)) anotar(i, "yaEnCatalogo", "Ya existe un producto con este nombre en el catálogo.");

    if (desc.length > MAX_DESCRIPCION) {
      anotar(i, "larga", desc.length + " caracteres (máximo " + MAX_DESCRIPCION + "). Resúmela: gasta de más y se procesa peor.");
    }

    for (const t of TERMINOS_AMBIGUOS) {
      if (palabraSuelta(desc, t)) {
        anotar(i, "ambigua", "«" + t + "» es ambiguo: la IA tendrá que preguntar. Concreta el producto para ahorrar un viaje.");
        break;
      }
    }

    /* CLASIFICACIÓN — solo si el USUARIO dio las columnas, y solo comparando
       contra una lista de inválidas conocidas. El pre-vuelo NUNCA sintetiza un
       juicio de clasificación ni propone familia o categoría: eso es de la IA.
       Detecta lo prohibido; no decide lo correcto. */
    const fam = claveComparacion(fila && fila.familia);
    if (fam && FAMILIAS_INVALIDAS.includes(fam)) {
      anotar(i, "clasificacion", "«" + fila.familia + "» no agrupa nada: las familias agrupan por naturaleza, no por rubro entero.");
    }
    const cat = claveComparacion(fila && fila.categoria);
    if (cat) {
      const adj = ADJETIVOS_EN_CATEGORIA.find((a) => cat.split(/[^A-ZÑ0-9]+/).includes(a));
      if (adj) anotar(i, "clasificacion", "«" + fila.categoria + "» lleva un adjetivo que describe el producto; la categoría clasifica, no describe. Ese adjetivo va en el nombre.");
    }
  });

  const resumen = {};
  for (const h of hallazgos) {
    if (!resumen[h.tipo]) resumen[h.tipo] = { tipo: h.tipo, accion: TIPOS[h.tipo].accion, titulo: TIPOS[h.tipo].titulo, filas: [], ejemplo: h.detalle };
    resumen[h.tipo].filas.push(h.i);
  }
  return { hallazgos, porFila, resumen: Object.values(resumen), total: lista.length };
}

/* Índices que se excluirían con los tipos marcados. Solo acepta tipos cuya
   acción sea "excluir": avisar nunca borra una fila. */
export function indicesAExcluir(resultado, tiposMarcados) {
  const marcados = new Set((tiposMarcados || []).filter((t) => TIPOS[t] && TIPOS[t].accion === "excluir"));
  const fuera = new Set();
  for (const h of resultado.hallazgos) if (marcados.has(h.tipo)) fuera.add(h.i);
  return fuera;
}

/* Los tipos que vienen marcados por defecto: los que se arreglan excluyendo. */
export function tiposExcluiblesPorDefecto(resultado) {
  return resultado.resumen.filter((r) => r.accion === "excluir").map((r) => r.tipo);
}
