/* ============================================================================
   ESTRENO — los primeros pasos de un negocio que acaba de entrar.
   ----------------------------------------------------------------------------
   EL PROBLEMA. Quien abre el asistente por primera vez ve una pantalla vacía y
   un chat. No sabe si primero carga su lista, si primero define categorías, ni
   qué le falta para que el precio funcione. INEDIT lo aprendió a los golpes en
   seis fases; el siguiente negocio no tiene por qué repetirlas.

   LA DECISIÓN QUE SOSTIENE TODO ESTE MÓDULO: EL ESTADO SE DEDUCE DE LOS DATOS,
   NO SE GUARDA. Un «paso 3 completado» guardado en una bandera miente en cuanto
   alguien borra los productos, restaura una copia o entra desde otra máquina.
   Aquí cada paso se comprueba mirando el catálogo, las categorías pendientes y
   la configuración de precio de verdad. Si el dato está, el paso está hecho; si
   se deshace, el paso vuelve a aparecer. No hay forma de que la guía diga algo
   que no sea cierto.

   TRES ESTADOS, NO DOS. «No aplica» no es lo mismo que «pendiente»: un negocio
   que nunca propuso una categoría nueva no tiene nada que aprobar, y hacerle
   contar ese paso como pendiente sería inventarle trabajo. Lo que no aplica
   sale del denominador.

   NO BLOQUEA NADA. Es una guía, no una puerta. Se puede usar el asistente
   entero con el estreno a medias, y se puede esconder — lo único que sí se
   guarda es esa preferencia, porque no se deduce de ningún dato.

   Módulo PURO: sin React, sin red.
   ============================================================================ */

export function claveEstreno(wsId) { return "config:estreno:" + wsId; }

export const HECHO = "hecho";
export const PENDIENTE = "pendiente";
export const NO_APLICA = "no-aplica";

/* ----------------------------------------------------------------------------
   LOS PASOS. Cada uno dice cómo se comprueba —sobre datos, nunca sobre una
   bandera— y qué hacer si falta, en las palabras del mostrador.

   `aplica` decide si el paso tiene sentido para este negocio. Cuando devuelve
   falso, el paso no cuenta ni a favor ni en contra.
---------------------------------------------------------------------------- */
export const PASOS = [
  {
    id: "negocio",
    titulo: "Dile al asistente de qué negocio es este catálogo",
    porque: "El aprendizaje, las categorías y los precios son de cada negocio por separado. Sin eso, todo se mezcla.",
    accion: "Escribe el nombre del negocio arriba.",
    aplica: () => true,
    hecho: (c) => !!String(c.negocio || "").trim(),
  },
  {
    id: "catalogo",
    titulo: "Trae tus productos",
    porque: "El asistente aprende de lo que ya tienes: mientras más productos conoce, mejor estandariza los que siguen.",
    accion: "Descarga la plantilla, pégale tu lista y súbela. O escribe un producto en el chat y empieza por uno.",
    aplica: () => true,
    hecho: (c) => (c.catalogo || []).length > 0,
    cuantos: (c) => (c.catalogo || []).length,
  },
  {
    id: "categorias",
    titulo: "Aprueba las categorías que el asistente propuso",
    porque: "Ninguna categoría entra sola. Mientras estén sin aprobar, esos productos quedan esperando y no se guardan.",
    accion: "Revísalas una por una: apruébala, renómbrala o fúndela con una que ya tengas.",
    /* Solo aplica si de verdad hay algo esperando: a un negocio cuyas
       categorías ya existían no se le inventa trabajo. */
    aplica: (c) => (c.categoriasPendientes || []).length > 0,
    hecho: (c) => (c.categoriasPendientes || []).length === 0,
    cuantos: (c) => (c.categoriasPendientes || []).length,
  },
  {
    id: "precio",
    titulo: "Pon los números de tu negocio para el precio",
    porque: "El asistente no inventa márgenes ajenos. Sin tus gastos y tu margen, la calculadora no puede darte un precio.",
    accion: "Llena los datos generales en la pestaña Calculadora: margen objetivo, gastos operativos y si eres responsable de IVA.",
    aplica: () => true,
    hecho: (c) => Object.keys((c.configPrecio || {}).general || {}).length > 0,
  },
  {
    id: "observaciones",
    titulo: "Completa lo que quedó marcado",
    porque: "Son productos que sí entraron, pero con algo por revisar: una referencia sin poner, un nombre repetido.",
    accion: "Ábrelos desde la lista de observaciones y arréglalos cuando puedas. No corre prisa: ya están guardados.",
    aplica: (c) => (c.catalogo || []).some((p) => p && (p.observaciones || []).length),
    hecho: (c) => !(c.catalogo || []).some((p) => p && (p.observaciones || []).length),
    cuantos: (c) => (c.catalogo || []).filter((p) => p && (p.observaciones || []).length).length,
  },
];

/* ----------------------------------------------------------------------------
   EL ESTADO. Se le pasa el contexto real; devuelve qué está hecho, qué falta y
   cuál es el siguiente. No guarda nada.
---------------------------------------------------------------------------- */
export function estadoDe(contexto = {}) {
  const c = contexto || {};
  const pasos = PASOS.map((p) => {
    const aplica = p.aplica(c);
    const estado = !aplica ? NO_APLICA : (p.hecho(c) ? HECHO : PENDIENTE);
    const paso = { id: p.id, titulo: p.titulo, porque: p.porque, accion: p.accion, estado };
    if (aplica && typeof p.cuantos === "function") paso.cuantos = p.cuantos(c);
    return paso;
  });

  const cuentan = pasos.filter((p) => p.estado !== NO_APLICA);
  const hechos = cuentan.filter((p) => p.estado === HECHO).length;
  const siguiente = pasos.find((p) => p.estado === PENDIENTE) || null;
  const completo = cuentan.length > 0 && hechos === cuentan.length;

  return {
    pasos, siguiente, completo,
    progreso: { hechos, total: cuentan.length,
      pct: cuentan.length ? Math.round((hechos / cuentan.length) * 100) : 100 },
    /* Se muestra si falta algo Y el dueño no lo escondió. Un estreno terminado
       desaparece solo: no hay que ir a apagarlo. */
    visible: !completo && !(c.oculto === true),
  };
}

/* La preferencia de esconderlo es lo ÚNICO que se guarda, porque es lo único
   que no se puede deducir de ningún dato. */
export function ocultar(config) { return { ...(config || {}), oculto: true }; }
export function mostrar(config) { const c = { ...(config || {}) }; delete c.oculto; return c; }

/* ----------------------------------------------------------------------------
   EL TEXTO. Una sola frase con lo que toca ahora, para no obligar a leer una
   lista entera antes de hacer lo primero.
---------------------------------------------------------------------------- */
export function legible(estado) {
  if (!estado) return "";
  if (estado.completo) return "Listo: el negocio ya está en marcha.";
  const s = estado.siguiente;
  if (!s) return "";
  const cuantos = s.cuantos ? " (" + s.cuantos + ")" : "";
  return "Paso " + (estado.progreso.hechos + 1) + " de " + estado.progreso.total + ": "
    + s.titulo + cuantos + ". " + s.accion;
}
