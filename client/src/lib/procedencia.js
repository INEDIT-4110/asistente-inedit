/* ============================================================================
   DE DÓNDE SALIÓ CADA DATO.
   ----------------------------------------------------------------------------
   Un producto del catálogo puede tener un atributo que NO vino del archivo del
   proveedor ni lo dijo el dueño: lo completó alguien buscándolo fuera. Eso es
   legítimo y ahorra trabajo, pero mezclarlo con lo demás no lo es: dentro de un
   año nadie podrá distinguir «PVC porque lo dice la factura» de «PVC porque lo
   decía una tienda en internet», y la segunda se equivoca de vez en cuando.

   Este módulo no busca nada ni decide nada. Solo deja escrito, junto al dato,
   CÓMO se supo — para poder revisarlo, auditarlo o retirarlo después.

   Vocabulario CERRADO de fuentes, de más firme a menos:
     archivo    · venía en una columna del archivo importado
     linea      · estaba escrito en la propia descripción del producto
     categoria  · lo implica la categoría a la que pertenece
     dueño      · lo respondió el dueño del negocio
     web        · se buscó fuera; EXIGE una URL identificable
     inferido   · conocimiento general del tipo de producto, sin fuente concreta

   `web` sin URL no se acepta: una fuente que no se puede abrir no es una fuente.
   Módulo PURO: sin React, sin red.
   ============================================================================ */

export const FUENTES = ["archivo", "linea", "categoria", "dueño", "web", "inferido"];

/* Las que un humano tendría que volver a mirar antes de darlas por buenas. */
export const FUENTES_A_REVISAR = ["web", "inferido"];

export function fuenteValida(fuente) {
  return FUENTES.includes(String(fuente || "").trim().toLowerCase());
}

/* Una URL que se pueda abrir. No vale «lo vi en internet». */
export function urlValida(u) {
  const s = String(u || "").trim();
  if (!/^https?:\/\//i.test(s)) return false;
  try { const x = new URL(s); return !!x.hostname && x.hostname.includes("."); } catch (e) { return false; }
}

/* ----------------------------------------------------------------------------
   ANOTAR. Devuelve una COPIA del producto: nunca muta el que le pasan, porque
   estos objetos viajan por el estado del lote y mutarlos de refilón es la clase
   de fallo que aparece tres pantallas más allá.
   `dimension` es la del vocabulario cerrado del lote (material, medida, uso…):
   así la procedencia se cruza con la pregunta que la motivó.
---------------------------------------------------------------------------- */
export function anotarProcedencia(producto, dimension, fuente, detalle, ahora) {
  const p = { ...(producto || {}) };
  const dim = String(dimension || "").trim().toLowerCase();
  const f = String(fuente || "").trim().toLowerCase();
  if (!dim) return { ok: false, motivo: "Falta la dimensión que se completó.", producto: p };
  if (!fuenteValida(f)) return { ok: false, motivo: "Fuente desconocida: «" + fuente + "».", producto: p };
  if (f === "web" && !urlValida(detalle)) {
    return { ok: false, motivo: "Una fuente «web» necesita una URL que se pueda abrir.", producto: p };
  }
  p.procedencia = { ...(p.procedencia || {}) };
  p.procedencia[dim] = {
    fuente: f,
    detalle: String(detalle || "").trim(),
    en: Number.isFinite(ahora) ? ahora : Date.now(),
  };
  return { ok: true, producto: p };
}

/* ¿Este producto tiene algún dato que convenga revisar? */
export function datosPorRevisar(producto) {
  const pr = (producto && producto.procedencia) || {};
  return Object.entries(pr)
    .filter(([, v]) => v && FUENTES_A_REVISAR.includes(v.fuente))
    .map(([dim, v]) => ({ dimension: dim, fuente: v.fuente, detalle: v.detalle }));
}

/* Resumen para auditar el catálogo entero: cuántos datos por fuente, y qué
   productos tienen alguno que convenga verificar. */
export function resumenProcedencia(catalogo) {
  const porFuente = {};
  const aRevisar = [];
  for (const p of (catalogo || [])) {
    const pr = (p && p.procedencia) || {};
    for (const [, v] of Object.entries(pr)) {
      if (!v || !v.fuente) continue;
      porFuente[v.fuente] = (porFuente[v.fuente] || 0) + 1;
    }
    const pend = datosPorRevisar(p);
    if (pend.length) aRevisar.push({ nombre: p.nombre, referencia: p.referencia, datos: pend });
  }
  return { porFuente, aRevisar, totalAnotados: Object.values(porFuente).reduce((a, b) => a + b, 0) };
}

/* Texto corto para el reporte descargable, una celda por producto. */
export function procedenciaLegible(producto) {
  const pr = (producto && producto.procedencia) || {};
  const partes = Object.entries(pr).map(([dim, v]) => {
    const d = v && v.detalle ? " (" + v.detalle + ")" : "";
    return dim + ": " + ((v && v.fuente) || "?") + d;
  });
  return partes.join(" · ");
}
