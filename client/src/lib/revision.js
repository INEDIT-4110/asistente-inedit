/* ============================================================================
   REVISIÓN — no todo hallazgo tiene que costar el producto.
   ----------------------------------------------------------------------------
   EL PROBLEMA. El validador devuelve una sola lista de «errores» y quien la usa
   trata todos igual: si hay uno, la fila no entra. Eso es correcto cuando el
   hallazgo es una colisión —dos productos no pueden compartir referencia— y es
   desproporcionado cuando es de forma: una referencia con un espacio de más
   costaba el producto entero. En una lista de 700 líneas eso significa perder
   decenas de productos reales por cosas que se arreglan en diez segundos.

   LA SEPARACIÓN. Los hallazgos se parten en dos:
     · BLOQUEA — el producto NO entra. Solo lo que rompe el catálogo si entra:
       nombre vacío, referencia repetida, código de barras repetido.
     · OBSERVA — el producto SÍ entra, con la observación pegada. Queda visible,
       contable y arreglable, pero el dato no se pierde.

   POR QUÉ EL NOMBRE REPETIDO YA NO BLOQUEA. Antes era la única señal de
   duplicado que teníamos. Ahora la identidad es el ID permanente: dos productos
   con el mismo nombre y distinto ID son dos productos, y muchas veces es cierto
   —el mismo artículo de dos proveedores. Sigue siendo digno de mirarse, por eso
   se observa; ya no es prueba de nada, por eso no bloquea.

   POR QUÉ LA REFERENCIA VACÍA TAMPOCO. Porque ya no es lo que identifica al
   producto: para eso está el ID. Una referencia pendiente es trabajo por hacer,
   no un producto inválido. Entra, se marca, y aparece en la lista de lo que
   falta completar.

   EL VALIDADOR NO SE TOCA. Este módulo lo LEE y clasifica lo que dice. El
   estándar sigue detectando exactamente lo mismo que detectaba; lo único que
   cambia es qué se hace con cada hallazgo.

   FALLA HACIA EL LADO SEGURO. Un mensaje que este módulo no reconozca se trata
   como BLOQUEA, no como observación. Si mañana el validador aprende una regla
   nueva y aquí no se clasifica, el peor caso es un producto retenido de más
   —revisable— y nunca uno malo colado en silencio.

   Módulo PURO: sin React, sin red.
   ============================================================================ */

/* El validador descarta del catálogo los productos cuyo `id` sea igual al
   `selfId` que se le pasa. Un producto recién armado desde una fila todavía no
   tiene `id`: con los dos en `undefined` el filtro se comía el catálogo entero
   y daba por buena una referencia repetida. Este centinela no lo puede tener
   ningún producto, así que el filtro no elimina a nadie por accidente. Vive
   aquí, que es donde se envuelve al validador, y lo usa todo el que lo llame. */
export const SIN_EXCLUIR = "__ningun-producto__";

export const BLOQUEA = "bloquea";
export const OBSERVA = "observa";

/* ----------------------------------------------------------------------------
   LA TABLA. Cada mensaje que el validador congelado sabe producir, con su
   dureza y qué hacer al respecto. Se reconoce por un trozo estable del texto
   —no por el texto completo— para que una coma que cambie no rompa el
   emparejamiento; y la batería comprueba, invocando al validador de verdad,
   que los ocho mensajes siguen cayendo donde deben.
---------------------------------------------------------------------------- */
export const REGLAS = [
  { id: "nombre-vacio", marca: /Falta el nombre/i, dureza: BLOQUEA,
    arreglo: "Escribe el nombre del producto." },
  { id: "referencia-duplicada", marca: /Referencia duplicada/i, dureza: BLOQUEA,
    arreglo: "Ya hay otro producto con esa referencia. Cambia una de las dos, o si son el mismo producto, usa su ID para actualizarlo en vez de crearlo." },
  { id: "codigo-barras-duplicado", marca: /Código de barras duplicado/i, dureza: BLOQUEA,
    arreglo: "Dos productos no pueden compartir código de barras. Revisa cuál es el correcto." },

  { id: "referencia-vacia", marca: /Falta la referencia/i, dureza: OBSERVA,
    arreglo: "Falta la referencia. El producto ya quedó guardado con su ID; complétala cuando puedas." },
  { id: "nombre-repetido", marca: /mismo nombre en el negocio/i, dureza: OBSERVA,
    arreglo: "Hay otro producto con el mismo nombre. Puede ser el mismo artículo de otro proveedor, o un duplicado: compáralos." },
  { id: "referencia-parece-ean", marca: /parece un código de barras/i, dureza: OBSERVA,
    arreglo: "Esa referencia parece un código de barras. Muévelo a su campo y deja una referencia del estándar." },
  { id: "referencia-igual-al-codigo", marca: /son el mismo número largo/i, dureza: OBSERVA,
    arreglo: "La referencia y el código de barras son el mismo número. Separa los dos campos." },
  { id: "referencia-con-espacios", marca: /no debe tener espacios/i, dureza: OBSERVA,
    arreglo: "Quita los espacios de la referencia." },
  { id: "referencia-mal-formada", marca: /guiones dobles o segmentos vacíos/i, dureza: OBSERVA,
    arreglo: "La referencia tiene guiones dobles o un segmento vacío. Revisa su forma." },
];

/* Las advertencias de formato de referencia (`advertenciasRef`) nunca fueron
   errores: ya nacieron como avisos. Entran con esta identidad. */
export const FORMATO_REFERENCIA = "formato-referencia";

/* Un mensaje sin regla conocida. No se inventa una dureza blanda: bloquea. */
export function reglaDe(texto) {
  const t = String(texto || "");
  for (const r of REGLAS) if (r.marca.test(t)) return r;
  return { id: "desconocida", dureza: BLOQUEA,
    arreglo: "Hallazgo no clasificado: se retiene por precaución. Revísalo a mano." };
}

/* ----------------------------------------------------------------------------
   CLASIFICAR. Parte una lista de mensajes del validador en los dos montones.
---------------------------------------------------------------------------- */
export function clasificar(errores) {
  const bloqueantes = [], observaciones = [];
  for (const texto of (errores || [])) {
    const r = reglaDe(texto);
    const h = { id: r.id, texto: String(texto), arreglo: r.arreglo, dureza: r.dureza };
    (r.dureza === BLOQUEA ? bloqueantes : observaciones).push(h);
  }
  return { bloqueantes, observaciones };
}

/* ----------------------------------------------------------------------------
   REVISAR. La puerta completa de un producto: lo que el validador dice, más
   las advertencias de formato, ya repartido.

   `validar` y `avisosDe` se inyectan —son el validador congelado— para que este
   módulo no lo importe ni lo duplique. Sin `validar`, no hay veredicto y se
   dice así (`ok` en falso sería mentir sobre algo que no se revisó); por eso
   `revisado` viaja en la respuesta.
---------------------------------------------------------------------------- */
export function revisar(producto, catalogo, opciones = {}) {
  const { validar, avisosDe, selfId } = opciones;
  const observaciones = [], bloqueantes = [];

  if (typeof validar === "function") {
    const v = validar(producto, catalogo || [], selfId === undefined ? SIN_EXCLUIR : selfId);
    const c = clasificar(v && v.errores);
    bloqueantes.push(...c.bloqueantes);
    observaciones.push(...c.observaciones);
  }
  if (typeof avisosDe === "function") {
    for (const a of (avisosDe(producto) || [])) {
      observaciones.push({ id: FORMATO_REFERENCIA, texto: String(a), dureza: OBSERVA,
        arreglo: "Ajuste de forma en la referencia; el producto es válido." });
    }
  }
  return {
    ok: bloqueantes.length === 0,
    revisado: typeof validar === "function",
    bloqueantes, observaciones,
    motivo: bloqueantes.length ? bloqueantes[0].texto : "",
  };
}

/* ----------------------------------------------------------------------------
   PEGARLE LAS OBSERVACIONES AL PRODUCTO. Sin observaciones, se BORRA el campo:
   un producto que se corrigió no puede quedar arrastrando la marca vieja.
---------------------------------------------------------------------------- */
export function conObservaciones(producto, observaciones) {
  const p = { ...(producto || {}) };
  const lista = (observaciones || []).map((o) => ({ id: o.id, texto: o.texto }));
  if (lista.length) p.observaciones = lista;
  else delete p.observaciones;
  return p;
}

/* Cuenta cuántos productos arrastran cada observación, de la más frecuente a la
   menos, para que el dueño ataque primero lo que más pesa. */
export function resumenObservaciones(catalogo) {
  const porId = new Map();
  for (const p of (catalogo || [])) {
    for (const o of (p && p.observaciones) || []) {
      if (!porId.has(o.id)) porId.set(o.id, { id: o.id, cuantos: 0, ejemplo: "" });
      const e = porId.get(o.id);
      e.cuantos++;
      if (!e.ejemplo) e.ejemplo = p.nombre || p.referencia || "";
    }
  }
  const lista = [...porId.values()].sort((a, b) => b.cuantos - a.cuantos || a.id.localeCompare(b.id));
  const conAlguna = (catalogo || []).filter((p) => p && p.observaciones && p.observaciones.length).length;
  return { lista, conAlguna, total: (catalogo || []).length };
}

/* Los productos que arrastran una observación dada, para poder ir a arreglarlos.
   Sin `id`, devuelve todos los que tengan alguna. */
export function productosCon(catalogo, id) {
  return (catalogo || []).filter((p) => {
    const obs = (p && p.observaciones) || [];
    return id ? obs.some((o) => o.id === id) : obs.length > 0;
  });
}

/* Una línea legible del estado de una revisión, para la vista previa. */
export function legible(revision) {
  if (!revision) return "";
  if (revision.bloqueantes.length) return "NO ENTRA: " + revision.bloqueantes.map((b) => b.texto).join(" · ");
  if (revision.observaciones.length) return "Entra con " + revision.observaciones.length
    + (revision.observaciones.length === 1 ? " observación: " : " observaciones: ")
    + revision.observaciones.map((o) => o.texto).join(" · ");
  return "Entra sin observaciones.";
}
