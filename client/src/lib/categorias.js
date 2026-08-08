import { claveComparacion } from "./prevuelo.js";
import { sonGemelas } from "./clasificacion.js";

/* ============================================================================
   COMPUERTA DE APROBACIÓN DE CATEGORÍAS (Sistema Maestro, Partes XVI y XVIII)
   ----------------------------------------------------------------------------
   LA REGLA: cuando no existe una categoría que sirva, el asistente PROPONE —con
   familia y atributos— y queda PENDIENTE DE APROBACIÓN. Nunca se crea sola, y
   ningún producto se guarda bajo una categoría no aprobada.

   POR QUÉ EXISTE, con evidencia: la MISMA tanda de 50 productos, corrida dos
   veces sobre el mismo archivo, produjo vocabularios DISTINTOS —«SIERRAS Y
   SIERRAS DE ARCO» una vez, «HERRAMIENTAS DE CORTE» la otra; «CEPILLOS Y
   CERDAS» una vez, «HERRAMIENTAS DE LIMPIEZA Y CEPILLADO» la otra—. Sin
   compuerta, el idioma del catálogo lo decide el azar de cada corrida. Con
   compuerta, lo decide el dueño una vez y queda fijo.

   Módulo PURO: sin React, sin red. Todo entra por parámetro.
   ============================================================================ */

/* Dónde viven las categorías ya aprobadas de un negocio. Una sola clave: la
   lista es corta y se lee entera en cada carga. */
export function claveCategorias(wsId) { return "config:categorias:" + wsId; }

export const ESTADO_PENDIENTE = "pendiente";

/* ----------------------------------------------------------------------------
   ¿Esta categoría puede usarse YA, sin preguntar?
   Sí en dos casos, y solo en esos dos:
     1. Ya hay productos guardados con ella (existe de hecho en el catálogo).
     2. El dueño la aprobó explícitamente (aunque aún no tenga productos).
   La comparación pliega acentos: «ILUMINACIÓN» aprobada admite «ILUMINACION».
---------------------------------------------------------------------------- */
export function categoriaAdmitida(catalogo, aprobadas, categoria) {
  const k = claveComparacion(categoria);
  if (!k) return false;
  for (const p of (catalogo || [])) if (claveComparacion(p && p.categoria) === k) return true;
  for (const a of (aprobadas || [])) if (claveComparacion(a) === k) return true;
  return false;
}

/* La categoría existente equivalente (misma tras plegar acentos), si la hay.
   Sirve para reutilizar la ortografía ya fijada en vez de crear una variante. */
export function categoriaEquivalente(catalogo, aprobadas, categoria) {
  const k = claveComparacion(categoria);
  if (!k) return null;
  for (const p of (catalogo || [])) if (claveComparacion(p && p.categoria) === k) return p.categoria;
  for (const a of (aprobadas || [])) if (claveComparacion(a) === k) return a;
  return null;
}

/* ----------------------------------------------------------------------------
   AGRUPAR LAS PROPUESTAS — se revisan CATEGORÍAS, no productos.
   Veinte productos que proponen la misma categoría son UNA decisión, no veinte.
   Cada grupo trae lo que hace falta para decidir sin abrir nada más:
     · cuántos productos esperan
     · con qué familia vienen
     · ejemplos de nombres
     · y la GEMELA existente, si la hay: «esto se parece a X, ¿seguro que
       quieres una nueva?» — es `sonGemelas` convertida en ayuda de decisión.
---------------------------------------------------------------------------- */
export function agruparPropuestas(pendientes, catalogo, aprobadas) {
  const mapa = new Map();
  for (const p of (pendientes || [])) {
    if (!p || p.dimensionFaltante !== "categoria_nueva_propuesta") continue;
    const nombre = String(p.categoriaPropuesta || "").trim();
    const k = claveComparacion(nombre);
    if (!k) continue;
    if (!mapa.has(k)) {
      mapa.set(k, {
        clave: k, categoria: nombre, familias: new Set(), items: [], ejemplos: [],
        gemela: gemelaDe(catalogo, aprobadas, nombre),
      });
    }
    const g = mapa.get(k);
    g.items.push(p);
    if (p.familiaPropuesta) g.familias.add(p.familiaPropuesta);
    if (g.ejemplos.length < 4 && p.linea) g.ejemplos.push(p.linea);
  }
  return [...mapa.values()]
    .map((g) => ({ ...g, familias: [...g.familias] }))
    .sort((a, b) => b.items.length - a.items.length);
}

/* La categoría EXISTENTE que se parece tanto que conviene preguntar antes de
   crear una nueva (misma palabras plegando acentos, vacías y plural). */
export function gemelaDe(catalogo, aprobadas, propuesta) {
  const vistas = new Set();
  for (const p of (catalogo || [])) {
    const c = String((p && p.categoria) || "").trim();
    if (!c || vistas.has(c)) continue;
    vistas.add(c);
    if (sonGemelas(c, propuesta)) return c;
  }
  for (const a of (aprobadas || [])) {
    if (!a || vistas.has(a)) continue;
    vistas.add(a);
    if (sonGemelas(a, propuesta)) return a;
  }
  return null;
}

/* ----------------------------------------------------------------------------
   RESOLVER UN GRUPO. Tres decisiones posibles, y ninguna guarda nada por su
   cuenta: devuelven QUÉ hay que escribir, y quien llama lo escribe.
     · aprobar         -> la categoría entra al vocabulario tal cual se propuso
     · renombrar       -> entra con el nombre que decida el dueño
     · fusionar        -> no entra ninguna: los productos van a una existente
   En los tres casos los productos que esperaban se guardan con la categoría
   RESUELTA — y sin gastar una llamada nueva a la IA, porque el producto ya
   venía construido dentro de la pendiente.
---------------------------------------------------------------------------- */
export function resolverPropuesta(grupo, decision, valor) {
  const cat = decision === "fusionar" || decision === "renombrar"
    ? String(valor || "").trim()
    : String(grupo.categoria || "").trim();
  if (!cat) return { ok: false, motivo: "Hace falta el nombre de la categoría." };

  const productos = (grupo.items || []).map((p) => {
    const prod = (p.resp && p.resp.producto) ? { ...p.resp.producto } : null;
    if (!prod) return null;
    prod.categoria = cat;
    /* Deja de ser «nueva»: la decisión ya se tomó, y arrastrar la marca haría
       que la interfaz volviera a pedir lo mismo. */
    prod.categoriaNueva = false;
    /* Las PROPUESTAS de abreviatura viajan con el producto. Sin ellas, quien
       guarde no puede aprender nada: y esta es la vía PRINCIPAL de una
       importación real —de los 187 productos de Ferretería, 178 entraron por
       aquí— así que el aprendizaje del negocio se quedaba vacío y la disciplina
       «misma palabra, misma abreviatura» (IN-05-05) perdía su memoria entre una
       importación y la siguiente. */
    return { producto: prod, linea: p.linea, i: p.i, propuestas: (p.resp && p.resp.propuestas) || [] };
  }).filter(Boolean);

  return {
    ok: true,
    categoria: cat,
    /* Solo se añade al vocabulario si es una categoría que NO existía. Al
       fusionar no se añade nada: la de destino ya estaba. */
    aprobar: decision !== "fusionar",
    productos,
  };
}

/* ----------------------------------------------------------------------------
   ABREVIATURAS YA FIJADAS, en el formato que espera el prompt (IN-05-05).
   Vive aquí y no en App.jsx para poder probarlo sin React: la regla es «misma
   palabra, misma abreviatura», y lo que se le envía al modelo son SOLO las
   palabras que hoy tienen UNA sola abreviatura en uso. Las que ya divergieron
   no se refuerzan: reforzar una de las dos sería elegir por el dueño.
---------------------------------------------------------------------------- */
export function abreviaturasFijadas(catalogo, mapaDe, tope = 200) {
  /* Se cuenta CUÁNTAS VECES se usó cada abreviatura, no solo cuáles existen.
     La diferencia importa: con 29 usos de LE y 1 de LC no hay dos criterios,
     hay uno y un desliz. */
  const m = new Map();
  for (const p of (catalogo || [])) {
    for (const { palabra, abrev } of (mapaDe(p) || [])) {
      if (!m.has(palabra)) m.set(palabra, new Map());
      const c = m.get(palabra);
      c.set(abrev, (c.get(abrev) || 0) + 1);
    }
  }

  const fijas = [];
  for (const [pal, cuentas] of m) {
    if (pal.length < 4) continue;
    const usos = [...cuentas.entries()].sort((a, b) => b[1] - a[1]);
    const total = usos.reduce((a, x) => a + x[1], 0);
    if (usos.length === 1) { fijas.push({ texto: usos[0][0] + " = " + pal, peso: total }); continue; }
    /* LA PALABRA YA DISPERSA ERA EL AGUJERO. Antes, en cuanto una palabra tenía
       dos abreviaturas se dejaba de reforzar —«elegir sería decidir por el
       dueño»—, y eso convertía un desliz en permanente: el primer producto que
       divergía apagaba la guía para todos los siguientes, así que la tanda
       entera seguía divergiendo. Medido: LECHOZA salió LE y LC, TRASPARENTE
       salió TR, TS y TP dentro de la MISMA importación.
       Con una mayoría clara (dos tercios) no se está eligiendo: se está
       diciendo cuál es el criterio que el catálogo ya tiene. Sin mayoría clara
       sí sería elegir, y entonces se calla y lo resuelve la auditoría. */
    if (usos[0][1] >= total * (2 / 3)) fijas.push({ texto: usos[0][0] + " = " + pal, peso: total });
  }
  /* Si hay que cortar, que caiga lo que menos se usa — no lo que el catálogo
     tuviera de último. El tope antiguo de 40 dejaba fuera palabras enteras por
     su posición: con 829 productos, TEJA y LECHOZA nunca llegaban al prompt. */
  return fijas.sort((a, b) => b.peso - a.peso).slice(0, tope).map((x) => x.texto);
}

/* Añade una categoría a la lista de aprobadas sin duplicar (plegando acentos). */
export function conAprobada(aprobadas, categoria) {
  const lista = Array.isArray(aprobadas) ? aprobadas.slice() : [];
  const k = claveComparacion(categoria);
  if (!k) return lista;
  if (lista.some((a) => claveComparacion(a) === k)) return lista;
  lista.push(String(categoria).trim());
  return lista;
}

/* ----------------------------------------------------------------------------
   RENOMBRAR UNA CATEGORÍA EN EL VOCABULARIO APROBADO.

   Es QUITAR y PONER, en ese orden, y por eso no basta con llamar a
   `conAprobada`. Esa función pliega acentos a propósito —evita que
   «ILUMINACION» entre al lado de «ILUMINACIÓN»—, así que con la vieja todavía
   en la lista considera la nueva equivalente y NO la añade. Medido al corregir
   la tilde de «GRIFERIA LAVAPLATOS»: la nueva se quedó fuera del vocabulario y
   solo seguía admitida porque había productos usándola; en cuanto el último se
   moviera, la categoría desaparecía del idioma del catálogo.

   La vieja solo sale si YA NO LA USA NADIE. Si algún producto se quedó con ella
   —uno que el renombrado no pudo tocar—, sacarla del vocabulario lo dejaría en
   una categoría no aprobada, que es justo lo que la compuerta existe para
   impedir.
---------------------------------------------------------------------------- */
export function renombrada(aprobadas, de, a, catalogo) {
  /* Aquí la comparación es EXACTA, no plegada, y es la única parte del módulo
     donde tiene que serlo. Cuando lo único que cambia es la tilde,
     «GRIFERIA LAVAPLATOS» y «GRIFERÍA LAVAPLATOS» pliegan a la misma clave: con
     el plegado no hay forma de saber si un producto quedó en la vieja o ya pasó
     a la nueva, ni de quitar una sin quitar la otra. Como cadenas distintas que
     son, se distinguen solas. */
  const vieja = String(de === undefined || de === null ? "" : de).trim();
  const nueva = String(a === undefined || a === null ? "" : a).trim();
  const lista = Array.isArray(aprobadas) ? aprobadas.slice() : [];
  if (!vieja || !nueva || vieja === nueva) return lista;
  const sigueEnUso = (catalogo || []).some((p) => String((p && p.categoria) || "").trim() === vieja);
  const sinLaVieja = sigueEnUso ? lista : lista.filter((x) => String(x || "").trim() !== vieja);
  /* Y aquí SÍ vuelve el plegado: es `conAprobada` quien decide si la nueva ya
     está, y su trabajo es impedir variantes gemelas. Con la vieja ya fuera, la
     nueva entra. */
  return conAprobada(sinLaVieja, nueva);
}
