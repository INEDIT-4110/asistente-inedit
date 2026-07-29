/* ============================================================================
   INVENTARIO — existencias por producto. Puro: sin React ni red, con batería
   committeada (test_inventario.js), como los demás lib/.
   ----------------------------------------------------------------------------
   El estándar reserva el conteo (Parte VIII, IN-08-02: "crear no es contar").
   La IA no toca el inventario; se lleva aparte. Por eso un producto puede estar
   SIN DATO de stock (nunca se contó) — distinto de CONFIRMADO EN CERO (se contó
   y no hay). No mostrar como hecho confirmado lo que es un dato ausente: el
   mismo principio que nombrar "valor actual" en vez de "promedio".

   La actualización atómica (incremento/decremento y fijar) vive en el servidor
   (db.js: ajustarInventario/fijarInventario); aquí solo el juicio de estado y
   las cuentas, que se prueban sin red.
   ============================================================================ */

export const STOCK_MIN_DEFAULT = 5;

/* ¿Hay dato de inventario? undefined/null/"" = sin registrar; 0 = confirmado. */
export function tieneDato(cantidad) {
  return cantidad !== undefined && cantidad !== null && cantidad !== "" && !Number.isNaN(Number(cantidad));
}

/* Estado del stock frente a su umbral: "sin-dato" | "sin-stock" | "bajo" | "ok". */
export function estadoStock(cantidad, umbral) {
  if (!tieneDato(cantidad)) return "sin-dato";
  const n = Number(cantidad);
  if (n <= 0) return "sin-stock";          // confirmado en cero
  const u = Number(umbral);
  if (n <= (Number.isFinite(u) && u > 0 ? u : STOCK_MIN_DEFAULT)) return "bajo";
  return "ok";
}

/* Umbral efectivo en DOS capas: override del producto, luego la categoría,
   luego el default 5. El default se aplica aquí (en el lector), sin escribir
   ninguna migración: una categoría sin `stockMinimo` vale 5 y es editable. */
export function umbralDe(config, categoria, producto) {
  if (producto && tieneDato(producto.stockMinimo)) return Number(producto.stockMinimo);
  const cat = ((config || {}).categorias || {})[String(categoria || "").toUpperCase()] || {};
  if (tieneDato(cat.stockMinimo)) return Number(cat.stockMinimo);
  return STOCK_MIN_DEFAULT;
}

/* Valor en inventario de un producto = cantidad × costo efectivo. null si no
   hay dato de stock o no hay costo — no se inventa un valor sin sus dos piezas. */
export function valorInventarioProducto(cantidad, costoEfectivo) {
  if (!tieneDato(cantidad)) return null;
  const c = Number(costoEfectivo);
  if (!Number.isFinite(c) || c <= 0) return null;
  return Number(cantidad) * c;
}

/* "Valor actual del inventario" = Σ (cantidad × costoEfectivo) del catálogo.
   El costo es el MISMO que usa la calculadora: el guardado en precio:{ws}:{id}
   por calculadora_margen.js (se pasa en `precios`).

   ⚠ EXCLUYE LA PAPELERA POR CONSTRUCCIÓN, y se dice en vez de asumirse: solo
   itera `catalogo`, del que los productos enviados a la papelera YA se quitaron
   (Fase 5). Un producto en la papelera no es inventario vivo. */
export function valorInventarioTotal(catalogo, precios) {
  let total = 0, contados = 0;
  for (const p of catalogo || []) {
    const pr = (precios || {})[p.id];
    const v = valorInventarioProducto(p.cantidad, pr && pr.costoEfectivo);
    if (v !== null) { total += v; contados++; }
  }
  return { total, contados };
}
