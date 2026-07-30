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
/* Diacríticos combinantes U+0300–U+036F. Se construye el rango con
   String.fromCharCode y NO con caracteres combinantes literales: así el
   plegado de acentos sobrevive intacto a cualquier cambio de codificación o
   movimiento de archivo (era una fragilidad latente: si esos bytes literales
   se corrompían, el plegado se rompía EN SILENCIO). Fuente 100% ASCII. */
export const RE_DIACRITICOS = new RegExp("[" + String.fromCharCode(0x300) + "-" + String.fromCharCode(0x36f) + "]", "g");

export function claveComparacion(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(RE_DIACRITICOS, "")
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
  /* NUNCA excluir: mismo nombre + precio distinto NO es un duplicado a fusionar,
     es un producto sin profundizar (le falta la cédula/material/marca que lo
     diferencia). Se conserva y se avisa; fusionarlo a la ligera perdería un
     producto real (BUJE 2"x1"1/2 a $2.000 y a $16.800 son DOS productos). */
  faltaDiferenciador: { accion: "avisar", titulo: "Mismo nombre, precio distinto — falta el dato que los diferencia" },
};

function palabraSuelta(texto, termino) {
  const t = claveComparacion(termino);
  return claveComparacion(texto).split(/[^A-ZÑ0-9]+/).includes(t);
}

/* Señal de precio de una fila, SOLO para comparar igualdad — nunca se interpreta
   su significado, así da igual que la columna sea venta o costo. Se prefiere
   PRECIO_VENTA (Fase 6.5); si no hay, el costo. Se comparan solo los dígitos,
   de modo que "16.800" y "16800" cuentan como el mismo precio. */
function precioDigitos(fila) {
  const raw = (fila && (fila.precioVenta || (fila.precio && fila.precio.costoSinIva))) || "";
  return String(raw).replace(/\D/g, "");
}

/* ---------------------------------------------------------------------------
   ¿DOS LÍNEAS CON EL MISMO NOMBRE SON EL MISMO PRODUCTO?
   ---------------------------------------------------------------------------
   Solo se responde "sí" cuando NO hay NINGUNA señal de que difieran. Cualquier
   señal de diferencia —o la simple FALTA de información para compararlas— manda
   conservar las dos: excluir de más destruye un producto real, y eso no se
   deshace desde un reporte.

   Las señales, ORDENADAS POR FUERZA (la fuerza decide qué revisar primero, no
   si se conserva o no: con cualquiera de ellas se conserva):

   3 · PRECIO — la más fuerte. Dos precios distintos son dos productos: el caso
       BUJE ($2.000 vs $16.800) no es la misma pieza cargada dos veces. Y un
       precio presente frente a uno ausente NO es prueba de igualdad: la
       ausencia de un dato nunca lo es. Este segundo caso era un HUECO REAL —
       se excluía en silencio un producto diferenciado— y lo encontró el examen
       del catálogo real de Ferretería («copa cerda metal truper 1/4 x 3/4»,
       $10.900 frente a sin precio).

   2 · SKU DEL PROVEEDOR — identidad de origen. Si una línea trae el código del
       proveedor y la otra no, o traen códigos distintos, hay algo que las
       separa. Caso observado en el mismo archivo (SKU 11591 frente a vacío).

   1 · CATEGORÍA — la más DÉBIL, y con cuidado: en las listas reales la columna
       suele venir de una clasificación automática por palabra clave, no de una
       decisión deliberada del negocio. Que dos líneas figuren en categorías
       distintas puede ser un error de esa clasificación tanto como dos
       productos reales. Por eso el motivo PREGUNTA en vez de afirmar una
       intención que nadie verificó.

   NO es señal (todavía) la MARCA: en el examen de las 728 no apareció ningún
   par repetido que difiriera en marca (0 casos), así que no se añade una regla
   que ningún dato respalda. Queda anotado para vigilarlo en listas futuras: el
   día que aparezca, es una línea más aquí con la misma lógica del SKU.

   Sin ninguna señal (mismo nombre, misma categoría, mismo SKU o ninguno, mismo
   precio o ninguno) sí se trata como repetición y se OFRECE excluirla — siempre
   de forma visible y desmarcable, nunca a espaldas de nadie.
--------------------------------------------------------------------------- */
function porQueDifieren(fila, previa) {
  const pa = precioDigitos(fila), pb = previa.precio;
  if (pa && pb && pa !== pb) return { motivo: "traen PRECIOS DISTINTOS", fuerza: 3 };
  if ((pa && !pb) || (!pa && pb)) return { motivo: "una trae precio y la otra no (la falta de un dato no prueba que sean iguales)", fuerza: 3 };

  const sa = String((fila && fila.sku) || "").trim(), sb = previa.sku;
  if (sa && sb && sa !== sb) return { motivo: "traen SKU de proveedor DISTINTO", fuerza: 2 };
  if ((sa && !sb) || (!sa && sb)) return { motivo: "una trae SKU de proveedor y la otra no", fuerza: 2 };

  const ca = claveComparacion(fila && fila.categoria), cb = previa.categoria;
  if (ca && cb && ca !== cb) return { motivo: "figuran hoy en categorías distintas: confirma si es un error de clasificación o si son dos productos reales", fuerza: 1 };

  return null;
}

/* ---------------------------------------------------------------------------
   revisar(filas, opciones) -> { hallazgos, porFila, resumen }
     filas    : [{ descripcion, categoria, familia, ... }]
     catalogo : productos ya guardados del negocio (para el escenario 6)
     ejemplos : descripciones de ejemplo de la plantilla (una sola fuente,
                compartida con el generador de la plantilla)
--------------------------------------------------------------------------- */
export function revisar(filas, { catalogo = [], ejemplos = [], precios = {} } = {}) {
  const lista = Array.isArray(filas) ? filas : [];
  const hallazgos = [];
  const porFila = lista.map(() => []);

  /* `fuerza` (opcional) ordena qué revisar primero dentro de un mismo tipo: el
     precio pesa más que el SKU, y el SKU más que la categoría. No decide si se
     conserva —eso ya lo decidió el tipo—, solo la prioridad de revisión. */
  const anotar = (i, tipo, detalle, fuerza) => { hallazgos.push({ i, tipo, detalle, fuerza: fuerza || 0 }); porFila[i].push(tipo); };

  /* Catálogo: clave de nombre -> los mismos campos comparables que se usan
     entre líneas del archivo, para que "ya existe" y "existe pero distinto" se
     decidan con el MISMO criterio dentro y fuera del archivo. */
  const enCatalogo = new Map();
  for (const p of catalogo) {
    const k = claveComparacion(p.nombre);
    if (!k || enCatalogo.has(k)) continue;
    const reg = precios && precios[p.id];
    enCatalogo.set(k, {
      i: -1,
      precio: reg && reg.precioFinal != null ? String(reg.precioFinal).replace(/\D/g, "") : "",
      sku: String(p.sku || "").trim(),
      categoria: claveComparacion(p.categoria),
    });
  }
  const deEjemplo = new Set(ejemplos.map(claveComparacion).filter(Boolean));
  const vistas = new Map(); // clave -> { i: primer índice, precio: dígitos }

  lista.forEach((fila, i) => {
    const desc = String((fila && fila.descripcion) || "");
    const clave = claveComparacion(desc);

    if (!clave) { anotar(i, "vacia", "Sin descripción."); return; }

    if (deEjemplo.has(clave)) anotar(i, "ejemplo", "Viene de los ejemplos de la plantilla.");

    const precioAqui = precioDigitos(fila);
    if (vistas.has(clave)) {
      const prev = vistas.get(clave);
      const dif = porQueDifieren(fila, prev);
      if (dif) {
        /* NO se fusionan y NO se excluyen: es un producto sin profundizar, al
           que le falta la cédula / el material / la marca que lo diferencia.
           El motivo concreto viaja en el detalle, y `fuerza` permite ordenar
           qué revisar primero (el precio pesa más que la categoría). */
        anotar(i, "faltaDiferenciador", "Mismo nombre que la línea " + (prev.i + 1) + " pero " + dif.motivo
          + ". No se fusionan: se conservan las dos y conviene precisar qué las diferencia.", dif.fuerza);
      } else {
        anotar(i, "duplicada", "Repetida (ya está en la línea " + (prev.i + 1) + "): mismo nombre, misma categoría y sin ninguna diferencia de precio ni de SKU.");
      }
    } else {
      vistas.set(clave, { i, precio: precioAqui, sku: String(fila.sku || "").trim(), categoria: claveComparacion(fila && fila.categoria) });
    }

    if (enCatalogo.has(clave)) {
      /* MISMO criterio que entre líneas del archivo: solo se da por repetido
         cuando no hay ninguna señal de diferencia. Antes aquí solo se miraba el
         precio, así que un producto con SKU distinto —o archivado en otra
         categoría— se marcaba como "ya existe" y se excluía. */
      const difCat = porQueDifieren(fila, enCatalogo.get(clave));
      if (difCat) {
        anotar(i, "faltaDiferenciador", "Ya hay un producto con este nombre en el catálogo, pero " + difCat.motivo
          + ". No se fusiona: revísalo antes de crearlo.", difCat.fuerza);
      } else {
        anotar(i, "yaEnCatalogo", "Ya existe un producto con este nombre en el catálogo.");
      }
    }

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
