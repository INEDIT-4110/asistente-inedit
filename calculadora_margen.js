/* ============================================================================
   SISTEMA INEDIT — Motor de Precio y Rentabilidad  ·  calculadora_margen.js
   ----------------------------------------------------------------------------
   Módulo PURO (sin estado, sin datos de negocio, sin React). Es a la
   calculadora lo que validador_v6.js es al estándar: la única fuente de la
   matemática. Lo usan las TRES vías del asistente:
     1) la pestaña Calculadora (panel independiente),
     2) el ofrecimiento al terminar un producto (con categoría precargada),
     3) el cálculo dentro del chat (la IA conversa, este módulo calcula).
   Toda cifra de negocio (margen, gastos, umbrales, merma, rotación) ENTRA por
   parámetro: el módulo no conoce ninguna industria. INEDIT trae los suyos; una
   panadería, los suyos.
   Verificado contra los 11 casos del Excel v3 (ver test_calculadora.js).
   Método base (pricing profesional): todo lo que es % DEL PRECIO de venta
   —margen, retenciones, gastos— va JUNTO en el denominador. Se DIVIDE por
   (1 − suma), nunca se multiplica: así el porcentaje se cumple de verdad.
   ============================================================================ */

/* ---------------------------------------------------------------------------
   1) COSTO EFECTIVO — lo que de verdad cuesta tener una unidad para vender.
      - Si la empresa es responsable de IVA, el IVA del proveedor NO es costo
        (es descontable). Si no lo es, el IVA sí entra.
      - El flete directo de ESE pedido es costo del producto (landed cost).
      - La merma (rotura/vencimiento/obsolescencia) sube el costo por unidad
        VENDIDA: si compras 100 y vendes 95, cada una carga las 5 perdidas.
        Por eso se DIVIDE por (1 − merma), no se suma.
--------------------------------------------------------------------------- */
function costoEfectivo({ costoSinIva, ivaProveedor = 0, responsableIva = true, fleteUnitario = 0, merma = 0 }) {
  const c = num(costoSinIva);
  if (c <= 0) return { ok: false, error: "El costo del proveedor debe ser mayor que 0." };
  if (merma >= 1) return { ok: false, error: "La merma no puede ser 100% o más: no se puede costear algo que se pierde entero." };
  const costoProveedor = responsableIva ? c : c * (1 + num(ivaProveedor));
  const puestoEnBodega = costoProveedor + num(fleteUnitario);
  const efectivo = puestoEnBodega / (1 - num(merma));
  return { ok: true, costoProveedor, puestoEnBodega, costoEfectivo: efectivo };
}

/* ---------------------------------------------------------------------------
   2) PRECIO DESDE EL MARGEN — el corazón. Divide por (1 − margen − retenciones).
      `margenBruto` es el margen con el que se construye el precio. Si el
      usuario razona en UTILIDAD NETA, primero conviértelo con margenBrutoDesdeNeto().
--------------------------------------------------------------------------- */
function precioDesdeMargen({ costoEfectivo, margenBruto, ivaVenta = 0, retefuente = 0, reteica = 0 }) {
  const den = 1 - num(margenBruto) - num(retefuente) - num(reteica);
  if (den <= 0) return { ok: false, error: "El margen y las retenciones suman 100% o más: no hay precio posible. Baja el margen objetivo." };
  const baseSinIva = num(costoEfectivo) / den;
  const ivaVentaMonto = baseSinIva * num(ivaVenta);
  const retencionesMonto = baseSinIva * (num(retefuente) + num(reteica));
  const precioConIva = baseSinIva * (1 + num(ivaVenta));
  return { ok: true, baseSinIva, ivaVentaMonto, retencionesMonto, precioConIva };
}

/* El margen bruto necesario para que quede una utilidad neta dada, tras gastos. */
function margenBrutoDesdeNeto(utilidadNeta, gastosOperativos = 0) {
  return num(utilidadNeta) + num(gastosOperativos);
}

/* ---------------------------------------------------------------------------
   3) ESCALERA DE CIERRE — el precio final SIEMPRE cierra en centena exacta,
      nunca en 750 ni en 15.172,50. Sube al siguiente escalón; nunca baja, así
      el margen real nunca cae por debajo del objetivo. Tramos configurables.
--------------------------------------------------------------------------- */
function cerrarPrecio(precio, { limiteBajo = 2000, limiteMedio = 20000 } = {}) {
  const P = num(precio);
  if (P <= 0) return 0;
  if (P < limiteBajo) return Math.ceil(P / 100) * 100;
  const base = Math.trunc(P / 1000) * 1000;
  const r = P - base;
  const escalones = P < limiteMedio ? [100, 300, 500, 700, 900] : [300, 500, 700, 900];
  for (const e of escalones) if (r <= e) return base + e;
  return base + (P < limiteMedio ? 1100 : 1300);
}

/* ---------------------------------------------------------------------------
   4) RESULTADO REAL — recalcula sobre el precio YA cerrado (no sobre el teórico).
      Devuelve margen bruto real y, si hay % de gastos, la UTILIDAD NETA real:
      la que de verdad queda tras pagar arriendo, nómina y servicios.
--------------------------------------------------------------------------- */
function resultadoReal({ precioCerrado, costoEfectivo, ivaVenta = 0, retefuente = 0, reteica = 0, gastosOperativos = null }) {
  const P = num(precioCerrado);
  const baseReal = P / (1 + num(ivaVenta));
  const retenciones = baseReal * (num(retefuente) + num(reteica));
  const utilidadBruta = baseReal - retenciones - num(costoEfectivo);
  const margenBrutoReal = baseReal > 0 ? utilidadBruta / baseReal : 0;
  const rentabilidadSobreCosto = num(costoEfectivo) > 0 ? utilidadBruta / num(costoEfectivo) : 0;
  const out = { baseReal, retenciones, utilidadBruta, margenBrutoReal, rentabilidadSobreCosto };
  if (gastosOperativos !== null && gastosOperativos !== "" && !isNaN(gastosOperativos)) {
    const gastos = baseReal * num(gastosOperativos);
    const utilidadNeta = utilidadBruta - gastos;
    out.gastos = gastos;
    out.utilidadNeta = utilidadNeta;
    out.margenNetoReal = baseReal > 0 ? utilidadNeta / baseReal : 0;
  }
  return out;
}

/* ---------------------------------------------------------------------------
   5) DESCUENTOS — máximo antes de romper el piso de margen, mínimo sugerido,
      y rango. El máximo se TRUNCA hacia abajo al mostrarlo (mostrar 8% cuando
      el tope real es 7,6% rompería el piso).
--------------------------------------------------------------------------- */
function descuentoMaximo({ costoEfectivo, precioCerrado, margenPiso, ivaVenta = 0, retefuente = 0, reteica = 0 }) {
  const den = 1 - num(margenPiso) - num(retefuente) - num(reteica);
  if (den <= 0 || num(precioCerrado) <= 0) return 0;
  return Math.max(0, 1 - (num(costoEfectivo) * (1 + num(ivaVenta))) / (num(precioCerrado) * den));
}

function rangoDescuento({ descuentoMax, minBase = 0.03, minAmpliado = 0.05, umbralAmpliar = 0.10 }) {
  if (descuentoMax <= 0) return { ok: false, mensaje: "NO DESCONTAR — el precio ya está en el piso de margen." };
  const min = descuentoMax >= umbralAmpliar ? minAmpliado : (descuentoMax >= minBase ? minBase : 0);
  const sugerido = (descuentoMax + min) / 2;
  return { ok: true, min, max: Math.floor(descuentoMax * 100) / 100, sugerido: Math.floor(sugerido * 100) / 100 };
}

/* Precio mínimo de venta y punto de equilibrio (los números para el mostrador). */
function precioMinimo({ costoEfectivo, margenPiso, ivaVenta = 0, retefuente = 0, reteica = 0 }) {
  const den = 1 - num(margenPiso) - num(retefuente) - num(reteica);
  if (den <= 0) return null;
  return (num(costoEfectivo) * (1 + num(ivaVenta))) / den;
}
function puntoEquilibrio({ costoEfectivo, gastosOperativos, ivaVenta = 0, retefuente = 0, reteica = 0 }) {
  if (gastosOperativos === null || gastosOperativos === "" || isNaN(gastosOperativos)) return null;
  const den = 1 - num(gastosOperativos) - num(retefuente) - num(reteica);
  if (den <= 0) return null;
  return (num(costoEfectivo) / den) * (1 + num(ivaVenta));
}

/* ---------------------------------------------------------------------------
   6) GMROI — margen × rotación: lo que de verdad paga el arriendo. Un producto
      de 20% que rota 12 veces rinde más que uno de 50% que rota 1,5.
--------------------------------------------------------------------------- */
function gmroi(margenBruto, rotacionAnual) {
  const m = num(margenBruto);
  if (m >= 1) return 0;
  return num(rotacionAnual) * (m / (1 - m));
}
function veredictoGmroi(g) {
  if (g <= 0) return "—";
  if (g < 1) return "Bajo — cada peso invertido devuelve menos de 1 al año. Sube el margen o mejora la rotación.";
  if (g < 2) return "Aceptable — cumple, sin brillar.";
  if (g < 3) return "Bueno.";
  return "Excelente — este producto trabaja duro por su espacio.";
}

/* ---------------------------------------------------------------------------
   7) ESTUDIO DE MERCADO — el mercado pone el precio, tú averiguas si te sirve.
      Si el precio de mercado cae bajo tu piso, el problema es de COSTO, no de
      precio: negociar con el proveedor o descartar, no rematar.
--------------------------------------------------------------------------- */
function estudioMercado({ precioMercado, costoEfectivo, margenObjetivo, margenPiso, ivaVenta = 0, retefuente = 0, reteica = 0, gastosOperativos = null }) {
  const base = num(precioMercado) / (1 + num(ivaVenta));
  const utilBruta = base * (1 - num(retefuente) - num(reteica)) - num(costoEfectivo);
  const margen = base > 0 ? utilBruta / base : 0;
  let veredicto, puedeIgualar;
  if (margen < num(margenPiso)) {
    puedeIgualar = false;
    veredicto = "NO IGUALES: a ese precio quedas bajo tu piso. Esto NO es problema de precio, es de COSTO. Negocia con el proveedor, compra más volumen o descarta el producto; bajar el precio solo traslada la pérdida.";
  } else if (margen >= num(margenObjetivo)) {
    puedeIgualar = true;
    veredicto = "PUEDES IGUALAR: sigues cumpliendo tu objetivo. Eres competitivo sin sacrificar nada.";
  } else {
    puedeIgualar = true;
    veredicto = "PUEDES IGUALAR sacrificando margen: quedarías en " + pct(margen) + " bruto. Mira la rotación antes de decidir: si rota mucho, puede valer la pena.";
  }
  const out = { base, margenBrutoSiIgualas: margen, utilidadBrutaSiIgualas: utilBruta, puedeIgualar, veredicto };
  if (gastosOperativos !== null && gastosOperativos !== "" && !isNaN(gastosOperativos)) out.utilidadNetaSiIgualas = margen - num(gastosOperativos);
  return out;
}

/* ---------------------------------------------------------------------------
   8) COTIZAR — la función de alto nivel que orquesta todo. Es la que llaman las
      tres vías: recibe el producto + los parámetros del negocio y devuelve la
      ficha de precio completa, con decisión. Un solo punto de entrada.
--------------------------------------------------------------------------- */
function cotizar(entrada, negocio) {
  const N = negocio || {};
  const resp = N.responsableIva !== undefined ? N.responsableIva : true;
  const ivaVenta = def(entrada.ivaVenta, N.ivaVenta, 0.19);
  const retefuente = def(entrada.retefuente, N.retefuente, 0);
  const reteica = def(entrada.reteica, N.reteica, 0);
  const gastos = (N.gastosOperativos === undefined ? null : N.gastosOperativos);
  const piso = def(N.margenPiso, undefined, 0.25);
  const optimo = def(N.margenOptimo, undefined, 0.55);
  const tol = def(N.toleranciaCierre, undefined, 0.05);
  const cierreCfg = { limiteBajo: def(N.limiteBajo, undefined, 2000), limiteMedio: def(N.limiteMedio, undefined, 20000) };

  const ce = costoEfectivo({ costoSinIva: entrada.costoSinIva, ivaProveedor: entrada.ivaProveedor, responsableIva: resp, fleteUnitario: entrada.fleteUnitario, merma: entrada.merma });
  if (!ce.ok) return { ok: false, error: ce.error };

  const margenBruto = entrada.modo === "utilidadNeta"
    ? margenBrutoDesdeNeto(entrada.objetivo, gastos || 0)
    : num(entrada.objetivo);

  const pr = precioDesdeMargen({ costoEfectivo: ce.costoEfectivo, margenBruto, ivaVenta, retefuente, reteica });
  if (!pr.ok) return { ok: false, error: pr.error };

  const precioCerrado = cerrarPrecio(pr.precioConIva, cierreCfg);
  const real = resultadoReal({ precioCerrado, costoEfectivo: ce.costoEfectivo, ivaVenta, retefuente, reteica, gastosOperativos: gastos });
  const descMax = descuentoMaximo({ costoEfectivo: ce.costoEfectivo, precioCerrado, margenPiso: piso, ivaVenta, retefuente, reteica });
  const rango = rangoDescuento({ descuentoMax: descMax, minBase: def(N.descMinBase, undefined, 0.03), minAmpliado: def(N.descMinAmpliado, undefined, 0.05), umbralAmpliar: def(N.descUmbral, undefined, 0.10) });
  const pMin = precioMinimo({ costoEfectivo: ce.costoEfectivo, margenPiso: piso, ivaVenta, retefuente, reteica });
  const pEq = puntoEquilibrio({ costoEfectivo: ce.costoEfectivo, gastosOperativos: gastos, ivaVenta, retefuente, reteica });
  const g = gmroi(real.margenBrutoReal, def(entrada.rotacion, N.rotacion, 0));
  const desviacion = real.margenBrutoReal - margenBruto;

  let decision, motivo;
  const mreal = real.margenBrutoReal;
  const netaNoPaga = real.utilidadNeta !== undefined && real.utilidadNeta <= 0;
  if (mreal < piso) { decision = "BLOQUEAR"; motivo = "El margen bruto (" + pct(mreal) + ") queda bajo el piso de " + pct(piso) + ". No vender así."; }
  else if (netaNoPaga) { decision = "NO PAGA GASTOS"; motivo = "Pasa el piso, pero la utilidad NETA es " + pct(real.margenNetoReal) + ": este producto no paga ni sus propios gastos."; }
  else if (mreal >= optimo) { decision = "ÓPTIMO"; motivo = "Margen sobresaliente: " + pct(mreal) + " bruto."; }
  else if (desviacion > tol) { decision = "REVISAR PRECIO"; motivo = "El cierre subió el margen " + pct(desviacion) + " sobre tu objetivo. Revisa que el precio siga siendo competitivo."; }
  else { decision = "LISTO"; motivo = "Cumple tu objetivo. Margen bruto " + pct(mreal) + (real.utilidadNeta !== undefined ? " · utilidad NETA real " + pct(real.margenNetoReal) + "." : " (configura los gastos del negocio para ver la utilidad neta)."); }

  return {
    ok: true,
    costo: ce,
    margenBrutoObjetivo: margenBruto,
    precioCalculado: pr.precioConIva,
    precioFinal: precioCerrado,
    ajusteCierre: precioCerrado - pr.precioConIva,
    real,
    desviacion,
    precios: { minimo: pMin, equilibrio: pEq, objetivo: precioCerrado },
    descuento: { maximo: descMax, rango },
    gmroi: g,
    veredictoGmroi: veredictoGmroi(g),
    decision,
    motivo,
  };
}

/* ---- utilidades ---- */
function num(x) { const n = typeof x === "string" ? parseFloat(x.replace(",", ".")) : Number(x); return isNaN(n) ? 0 : n; }
function def(...vals) { for (const v of vals) if (v !== undefined && v !== null && v !== "") return num(v); return 0; }
function pct(x) { return (num(x) * 100).toFixed(1).replace(".", ",") + "%"; }

const API = {
  costoEfectivo, precioDesdeMargen, margenBrutoDesdeNeto, cerrarPrecio, resultadoReal,
  descuentoMaximo, rangoDescuento, precioMinimo, puntoEquilibrio, gmroi, veredictoGmroi,
  estudioMercado, cotizar,
};
if (typeof module !== "undefined" && module.exports) module.exports = API;
if (typeof window !== "undefined") window.CalculadoraMargen = API;
