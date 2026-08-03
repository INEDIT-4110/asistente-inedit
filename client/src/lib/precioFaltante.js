/* ============================================================================
   EL PRECIO ES UN DATO DEL PRODUCTO, NO UN EXTRA.
   ----------------------------------------------------------------------------
   Hasta aquí se podía guardar un producto sin precio y nadie lo notaba: al
   terminar, la app OFRECÍA calcularlo y ese ofrecimiento se podía ignorar.
   Resultado medido en el catálogo real de Ferretería: 183 de 266 productos sin
   precio. Un catálogo sin precios no sirve en un mostrador.

   POR QUÉ PREGUNTA LA APP Y NO EL MODELO. El precio no es una propiedad del
   producto que se pueda deducir de su nombre: es una decisión del negocio. El
   modelo no puede saberla, así que pedirle que la pregunte sería pedirle que
   finja saber cuándo hace falta. Además obligaría a tocar la base de reglas,
   que está congelada. Como guarda determinista de la app —igual que la
   compuerta de categorías— se comprueba con batería y no depende de que el
   modelo obedezca.

   LA SALIDA HONESTA. Si el precio no se sabe todavía, no se inventa ni se
   bloquea el producto: se guarda y queda PENDIENTE, exactamente igual que
   cualquier otro dato que falta. Lo que no puede pasar es que nadie lo pregunte.

   Módulo PURO: sin React, sin red.
   ============================================================================ */

export const DIMENSION_PRECIO = "precio_venta";

/* La respuesta con la que el dueño dice «todavía no lo sé». Es una opción
   explícita, no un campo vacío: dejar en blanco y no saber son cosas distintas,
   y solo la segunda merece quedarse pendiente sin culpa. */
export const NO_LO_SE = "no lo sé todavía";

export function esNoLoSe(texto) {
  const t = String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  if (!t) return false;
  return /^(no|no lo se|no se|todavia no|aun no|luego|despues|mas tarde|sin precio|ninguno)\b/.test(t)
    || t === "no lo se todavia";
}

/* ----------------------------------------------------------------------------
   ¿HAY QUE PREGUNTAR EL PRECIO DE ESTE PRODUCTO?
   Solo cuando se cumplen las tres:
     · el producto está completo (si aún falta el material, esa pregunta va antes)
     · no hay ya un precio guardado para él
     · la fila del archivo no traía PRECIO_VENTA — si lo traía, no falta nada
   `precios` es el mapa por id que ya mantiene la app.
---------------------------------------------------------------------------- */
export function faltaPrecio(producto, precios, filaDelArchivo) {
  if (!producto || !String(producto.nombre || "").trim() || !String(producto.referencia || "").trim()) return false;
  const reg = precios && producto.id != null ? precios[producto.id] : null;
  if (reg && reg.precioFinal != null && Number(reg.precioFinal) > 0) return false;
  const delArchivo = filaDelArchivo && String(filaDelArchivo.precioVenta || "").trim();
  if (delArchivo) return false;
  return true;
}

/* La pregunta, con sus opciones. Se redacta aquí y no en la interfaz para que
   diga lo mismo en el chat, en el lote y en el reporte. */
export function preguntaDePrecio(producto) {
  const n = String((producto && producto.nombre) || "este producto").trim();
  return {
    dimensionFaltante: DIMENSION_PRECIO,
    pregunta: "¿A qué precio vendes " + n + "? Escríbelo en pesos, sin puntos ni símbolos.",
    opciones: [NO_LO_SE],
  };
}

/* ----------------------------------------------------------------------------
   LEER LA RESPUESTA. Devuelve una de tres cosas, nunca una cuarta:
     { estado:"precio", valor }   -> un número utilizable
     { estado:"pendiente" }       -> dijo que no lo sabe: se guarda sin precio
     { estado:"nada", motivo }    -> no se entendió; se vuelve a preguntar
   `parsear` es la función de la app que ya sabe leer montos en pesos: se INYECTA
   para no duplicar aquí una segunda forma de entender un número.
---------------------------------------------------------------------------- */
export function leerRespuestaDePrecio(texto, parsear) {
  const t = String(texto || "").trim();
  if (!t) return { estado: "nada", motivo: "No escribiste nada." };
  if (esNoLoSe(t)) return { estado: "pendiente" };
  const r = typeof parsear === "function" ? parsear(t) : null;
  if (!r || !r.ok || r.vacio) return { estado: "nada", motivo: "No pude leer ese monto. Escríbelo en pesos, solo números." };
  if (!(Number(r.valor) > 0)) return { estado: "nada", motivo: "El precio tiene que ser mayor que cero." };
  return { estado: "precio", valor: Number(r.valor) };
}
