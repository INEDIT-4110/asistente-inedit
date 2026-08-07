/* ============================================================================
   EL PRECIO QUE PUSO EL DUEÑO NO SE PISA EN SILENCIO.
   ----------------------------------------------------------------------------
   EL PROBLEMA. Hay tres maneras de que un producto tenga precio: lo calculó la
   calculadora, vino en el archivo del ERP, o lo puso el dueño a mano. Las tres
   escriben en la misma clave `precio:{negocio}:{producto}`, y hasta ahora la
   última en escribir ganaba. Eso significa que recalcular —algo que se hace
   sin pensarlo, en masa, sobre una categoría entera— podía borrar un precio
   negociado con un proveedor, o el precio que el negocio ya tiene puesto en el
   mostrador. Y borrarlo sin decir nada, que es lo peor: nadie se entera hasta
   que un cliente pregunta.

   LA REGLA. Un precio calculado se puede recalcular libremente: para eso está.
   Un precio del dueño o del archivo está PROTEGIDO: recalcular no lo escribe,
   propone. El dueño ve el de ahora, el propuesto y cuánto cambia, y decide.

   NO SE INVENTA UNA MARCA NUEVA. Los precios que ya están en producción traen
   `origen: "importado"` desde la carga del ERP. Se lee esa misma marca en vez
   de renombrarla: 490 registros escritos no se tocan para que el código quede
   más bonito.

   QUÉ PASA CON LOS QUE NO TIENEN MARCA. Son los que escribió la calculadora
   antes de que esto existiera. Se leen como calculados, que es lo que son.

   Módulo PURO: sin React, sin red. No escribe: dice qué debería escribirse.
   ============================================================================ */

export const POR_CALCULO = "calculo";
export const POR_DUENO = "dueño";
export const POR_ARCHIVO = "importado";     // la marca que ya existe en producción

/* De dónde salió el precio que hay guardado. Sin marca, es de la calculadora:
   es lo único que escribía antes de que estos orígenes existieran. */
export function origenDe(registro) {
  const o = String((registro && registro.origen) || "").trim();
  if (o === POR_ARCHIVO || o === POR_DUENO) return o;
  return POR_CALCULO;
}

/* Protegido = recalcular no lo pisa solo. */
export function esProtegido(registro) {
  return !!registro && origenDe(registro) !== POR_CALCULO;
}

/* Los pesos se comparan al peso. La calculadora devuelve decimales; dos precios
   que se muestran iguales en pantalla no pueden contar como un cambio. */
export function alPeso(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/* Un salto grande merece decirse más fuerte. El umbral es de presentación, no
   una decisión de negocio: los dos casos proponen igual, uno se ve más. */
export const SALTO_FUERTE = 20;

/* ----------------------------------------------------------------------------
   EL PRECIO QUE PONE EL DUEÑO A MANO. Nace protegido; si no, la siguiente
   recalculada lo borraría y estaríamos en el mismo problema.
---------------------------------------------------------------------------- */
export function registroDelDueno({ idProducto, precio, quien, motivo, ahora }) {
  const p = alPeso(precio);
  if (p === null || p <= 0) return { ok: false, motivo: "Ese precio no es un número mayor que cero." };
  return { ok: true, registro: {
    idProducto, precioFinal: p, decision: "PUESTO POR EL DUEÑO", origen: POR_DUENO,
    quien: String(quien || "").trim() || "equipo", motivo: String(motivo || "").trim(),
    calculadoEn: Number.isFinite(ahora) ? ahora : Date.now(),
  } };
}

/* ----------------------------------------------------------------------------
   PLANEAR UNA RECALCULADA. No escribe. Dice cuál de las tres cosas toca:
     · «igual»    — el número no cambia; no hay nada que hacer
     · «escribe»  — el actual es calculado (o no hay): se puede escribir ya
     · «confirma» — el actual está protegido y el número cambia: hay que
                    preguntar. Nunca se resuelve solo.
---------------------------------------------------------------------------- */
export function planearRecalculo(actual, precioNuevo, opciones = {}) {
  const nuevo = alPeso(precioNuevo);
  if (nuevo === null || nuevo <= 0)
    return { accion: "nada", motivo: "El cálculo no dio un precio utilizable.", actual: null, propuesto: null };

  const viejo = actual ? alPeso(actual.precioFinal) : null;
  const origen = actual ? origenDe(actual) : null;

  if (viejo !== null && viejo === nuevo)
    return { accion: "igual", actual: viejo, propuesto: nuevo, origen, diferencia: 0, pct: 0,
      motivo: "El precio calculado es el mismo que ya estaba." };

  const diferencia = viejo === null ? null : nuevo - viejo;
  const pct = viejo ? Math.round((diferencia / viejo) * 1000) / 10 : null;
  const salto = pct !== null && Math.abs(pct) >= SALTO_FUERTE ? "fuerte" : "leve";

  if (!esProtegido(actual))
    return { accion: "escribe", actual: viejo, propuesto: nuevo, origen, diferencia, pct, salto,
      motivo: viejo === null ? "El producto no tenía precio." : "El precio anterior era calculado: se puede recalcular." };

  return { accion: "confirma", actual: viejo, propuesto: nuevo, origen, diferencia, pct, salto,
    motivo: origen === POR_DUENO
      ? "Este precio lo puso el dueño. Recalcular lo cambiaría; hay que confirmarlo."
      : "Este precio vino del archivo del ERP. Recalcular lo cambiaría; hay que confirmarlo.",
    ...(opciones.quien ? { quien: opciones.quien } : {}) };
}

/* ----------------------------------------------------------------------------
   APLICAR. Se niega si el plan pedía confirmación y no la trae. El registro
   resultante recuerda a qué precio pisó y de qué origen venía: sin eso, un
   «esto antes valía otra cosa» no tiene respuesta.
---------------------------------------------------------------------------- */
export function aplicarRecalculo(plan, registroNuevo, opciones = {}) {
  const { confirmado = false, quien, motivo, ahora } = opciones;
  if (!plan || plan.accion === "nada") return { ok: false, escribir: false, motivo: (plan && plan.motivo) || "No hay plan." };
  if (plan.accion === "igual") return { ok: true, escribir: false, registro: null, motivo: plan.motivo };
  if (plan.accion === "confirma" && !confirmado)
    return { ok: false, escribir: false, motivo: plan.motivo, requiereConfirmacion: true };

  const base = { ...(registroNuevo || {}) };
  base.precioFinal = plan.propuesto;
  base.origen = POR_CALCULO;               // lo que queda es un precio calculado
  base.calculadoEn = Number.isFinite(ahora) ? ahora : Date.now();
  if (plan.accion === "confirma") {
    base.pisoA = { precio: plan.actual, origen: plan.origen, en: base.calculadoEn };
    base.quien = String(quien || "").trim() || "equipo";
    if (String(motivo || "").trim()) base.motivo = String(motivo).trim();
  }
  return { ok: true, escribir: true, registro: base, motivo: "" };
}

/* Los cambios en la forma que entiende la bitácora, para que un precio pisado
   quede en el historial del producto como cualquier otra corrección. */
export function cambiosDeBitacora(plan) {
  if (!plan || (plan.accion !== "escribe" && plan.accion !== "confirma")) return [];
  return [{ campo: "precio", de: plan.actual === null ? "" : plan.actual, a: plan.propuesto }];
}

/* ----------------------------------------------------------------------------
   LO QUE SE LE MUESTRA AL DUEÑO. En pesos y en porcentaje: el porcentaje solo
   no dice nada en el mostrador, y el número solo no dice si es mucho.
---------------------------------------------------------------------------- */
export function legible(plan) {
  if (!plan) return "";
  const $ = (n) => "$ " + Number(n || 0).toLocaleString("es-CO");
  if (plan.accion === "nada") return plan.motivo;
  if (plan.accion === "igual") return "Sin cambio: sigue en " + $(plan.actual) + ".";
  if (plan.actual === null) return "Queda en " + $(plan.propuesto) + " (no tenía precio).";
  const dir = plan.diferencia > 0 ? "sube" : "baja";
  const cuanto = dir + " " + $(Math.abs(plan.diferencia)) + " (" + Math.abs(plan.pct) + "%)";
  if (plan.accion === "escribe") return $(plan.actual) + " → " + $(plan.propuesto) + ": " + cuanto + ".";
  const de = plan.origen === POR_DUENO ? "lo puso el dueño" : "vino del archivo del ERP";
  return "Ahora vale " + $(plan.actual) + " y " + de + ". El cálculo da " + $(plan.propuesto)
    + ": " + cuanto + (plan.salto === "fuerte" ? ", que es un salto grande" : "") + ". ¿Se cambia?";
}

/* ----------------------------------------------------------------------------
   EN MASA. Recalcular una categoría entera es justo donde el pisado silencioso
   haría más daño, así que aquí se separan explícitamente los que se pueden
   escribir de los que hay que preguntar uno por uno.
---------------------------------------------------------------------------- */
export function planearTanda(items) {
  const escribibles = [], porConfirmar = [], iguales = [], sinPrecio = [];
  for (const it of (items || [])) {
    const plan = planearRecalculo(it.actual, it.precioNuevo);
    const fila = { idProducto: it.idProducto, nombre: it.nombre, plan };
    if (plan.accion === "escribe") escribibles.push(fila);
    else if (plan.accion === "confirma") porConfirmar.push(fila);
    else if (plan.accion === "igual") iguales.push(fila);
    else sinPrecio.push(fila);
  }
  return { escribibles, porConfirmar, iguales, sinPrecio,
    resumen: { total: (items || []).length, escribibles: escribibles.length,
      porConfirmar: porConfirmar.length, iguales: iguales.length, sinPrecio: sinPrecio.length } };
}

/* ----------------------------------------------------------------------------
   SUBIDA MASIVA DE PRECIO — cuando un proveedor sube costos.

   Dos modos: por PORCENTAJE («sube 8% toda la familia X») o a un VALOR fijo.
   El resultado se redondea al peso, que es la única moneda que existe aquí.

   Y EL CRUCE CON EL BLOQUE 9, que es lo que hace esto seguro: subir un 8% a 200
   productos es rutina, pero pisar 12 precios que el dueño negoció uno a uno no
   lo es. Los protegidos salen APARTE para confirmarse de uno en uno; el resto
   se aplica de una vez. No se mezclan nunca, porque mezclarlos convierte una
   rutina en una pérdida silenciosa.
---------------------------------------------------------------------------- */
export function planearSubida(items, ajuste) {
  const { modo, valor } = ajuste || {};
  const n = Number(valor);
  if (!Number.isFinite(n)) return { error: "Ese valor no es un número." };
  if (modo === "porcentaje" && n <= -100) return { error: "Un descuento del 100% o más dejaría el precio en cero o negativo." };
  if (modo === "fijo" && n <= 0) return { error: "El precio fijo tiene que ser mayor que cero." };

  const libres = [], protegidos = [], sinPrecio = [], iguales = [];
  for (const it of (items || [])) {
    const actual = it.actual || null;
    const base = actual ? alPeso(actual.precioFinal) : null;
    if (modo === "porcentaje" && (base === null || base <= 0)) { sinPrecio.push({ ...it, motivo: "no tiene precio al que aplicarle el porcentaje" }); continue; }
    const nuevo = modo === "fijo" ? Math.round(n) : Math.round(base * (1 + n / 100));
    if (nuevo <= 0) { sinPrecio.push({ ...it, motivo: "el ajuste dejaría el precio en cero o negativo" }); continue; }
    const fila = { ...it, de: base, a: nuevo };
    if (base !== null && base === nuevo) { iguales.push(fila); continue; }
    (esProtegido(actual) ? protegidos : libres).push(fila);
  }
  return {
    libres, protegidos, sinPrecio, iguales,
    resumen: { total: (items || []).length, libres: libres.length, protegidos: protegidos.length,
      sinPrecio: sinPrecio.length, iguales: iguales.length },
  };
}

export function subidaCuadra(plan) {
  if (!plan || !plan.resumen) return false;
  const r = plan.resumen;
  return r.libres + r.protegidos + r.sinPrecio + r.iguales === r.total;
}

export function tandaCuadra(t) {
  if (!t || !t.resumen) return false;
  const r = t.resumen;
  return r.escribibles + r.porConfirmar + r.iguales + r.sinPrecio === r.total;
}
