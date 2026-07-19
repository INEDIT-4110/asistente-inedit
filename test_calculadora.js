/* Batería del motor de precio. Los 11 casos DORADOS salen del Excel v3 ya
   verificado: si un número no cuadra, el módulo divergió del Excel. */
const C = require("./calculadora_margen.js");
let pass = 0, fail = 0;
function ok(n, cond, extra) { if (cond) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ " + n + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); } }
const near = (a, b, t = 1) => typeof a === "number" && Math.abs(a - b) <= t;

// Motor mínimo por caso (mismo flujo que el Excel: costo efectivo -> precio -> cierre)
function precioFinal({ resp, costo, ivap = 0, flete = 0, merma = 0, ivav = 0.19, rf = 0, ica = 0, mb }) {
  const ce = C.costoEfectivo({ costoSinIva: costo, ivaProveedor: ivap, responsableIva: resp, fleteUnitario: flete, merma });
  if (!ce.ok) return null;
  const pr = C.precioDesdeMargen({ costoEfectivo: ce.costoEfectivo, margenBruto: mb, ivaVenta: ivav, retefuente: rf, reteica: ica });
  if (!pr.ok) return null;
  return { efectivo: ce.costoEfectivo, cerrado: C.cerrarPrecio(pr.precioConIva) };
}

console.log("— 11 CASOS DORADOS (Excel v3) —");
const D = [
  ["① Excel original — IVA como costo",           { resp: false, costo: 7500, ivap: .19, mb: .30 }, 8925, 15300],
  ["② INEDIT — responsable de IVA",                { resp: true,  costo: 7500, ivap: .19, mb: .30 }, 7500, 12900],
  ["③ Retefuente 2,5%",                            { resp: true,  costo: 7500, ivap: .19, rf: .025, mb: .30 }, 7500, 13300],
  ["④ Producto barato ($500)",                     { resp: true,  costo: 500,  ivap: .19, mb: .30 }, 500,  900],
  ["⑤ IVA proveedor 0 (responsable)",              { resp: true,  costo: 7500, ivap: 0,   mb: .30 }, 7500, 12900],
  ["⑧ Flete directo $500/unidad",                  { resp: true,  costo: 7500, ivap: .19, flete: 500, mb: .30 }, 8000, 13700],
  ["⑨ Merma 5%",                                   { resp: true,  costo: 7500, ivap: .19, merma: .05, mb: .30 }, 7894.74, 13500],
  ["⑪ Carnicería: IVA venta 5%, flete 800, merma 12%, m35%", { resp: true, costo: 18000, ivap: 0, flete: 800, merma: .12, ivav: .05, mb: .35 }, 21363.64, 34700],
];
for (const [nombre, args, efEsp, ceEsp] of D) {
  const r = precioFinal(args);
  ok(nombre, r && near(r.efectivo, efEsp, 0.5) && near(r.cerrado, ceEsp, 1), r && { efectivo: r.efectivo.toFixed(2), cerrado: r.cerrado });
}
console.log("— casos PROTEGIDOS (deben quedar sin precio) —");
ok("⑥ Margen 100% → sin precio", precioFinal({ resp: true, costo: 7500, ivap: .19, mb: 1.0 }) === null);
ok("⑦ Margen 30% + retenciones 71% → sin precio", precioFinal({ resp: true, costo: 7500, ivap: .19, rf: .71, mb: .30 }) === null);
ok("⑩ Merma 100% → sin precio", precioFinal({ resp: true, costo: 7500, ivap: .19, merma: 1.0, mb: .30 }) === null);

console.log("— ESCALERA DE CIERRE (centena exacta, solo sube) —");
ok("15.172,50 → 15.300", C.cerrarPrecio(15172.5) === 15300);
ok("850 → 900 (barato, no salta a 1.300)", C.cerrarPrecio(850) === 900);
ok("5.058 → 5.100 (tramo medio incluye 100)", C.cerrarPrecio(5058) === 5100);
ok("50.575 → 50.700 (tramo alto NO usa 100)", C.cerrarPrecio(50575) === 50700);
ok("5.000 exacto → 5.100 (nunca baja)", C.cerrarPrecio(5000) === 5100);
ok("nunca termina en centavos", C.cerrarPrecio(15172.5) % 100 === 0 && C.cerrarPrecio(34510.49) % 100 === 0);

console.log("— MÉTODO PROTEGIDO (dividir, no multiplicar) —");
const pMal = 7500 * 1.30, pBien = C.precioDesdeMargen({ costoEfectivo: 7500, margenBruto: .30, ivaVenta: 0 }).baseSinIva;
ok("dividir da más que multiplicar (no pierde margen)", pBien > pMal && near(pBien, 10714.29, .5), { multiplicar: pMal, dividir: pBien.toFixed(2) });
const base = C.precioDesdeMargen({ costoEfectivo: 7500, margenBruto: .30, ivaVenta: 0 }).baseSinIva;
ok("el margen se cumple exacto (30% del precio es utilidad)", near((base - 7500) / base, .30, 1e-9));

console.log("— UTILIDAD NETA vs BRUTA —");
const mb = C.margenBrutoDesdeNeto(.12, .18);
ok("utilidad neta 12% + gastos 18% → margen bruto 30%", near(mb, .30, 1e-9));
const rr = C.resultadoReal({ precioCerrado: 12900, costoEfectivo: 7500, ivaVenta: .19, gastosOperativos: .25 });
ok("con gastos 25%, la utilidad neta < bruta", rr.margenNetoReal < rr.margenBrutoReal && rr.utilidadNeta !== undefined);
ok("sin gastos, no reporta neto (solo bruto)", C.resultadoReal({ precioCerrado: 12900, costoEfectivo: 7500, ivaVenta: .19 }).utilidadNeta === undefined);

console.log("— MERMA como división —");
ok("merma 5%: costo efectivo = 7.500/0,95 = 7.894,74", near(C.costoEfectivo({ costoSinIva: 7500, responsableIva: true, merma: .05 }).costoEfectivo, 7894.74, .01));
ok("comprobación 750.000/95", near(750000 / 95, 7894.74, .01));

console.log("— GMROI (rotación × margen) —");
ok("cable 20%×12 rinde más que lámpara 50%×1,5", C.gmroi(.20, 12) > C.gmroi(.50, 1.5));
ok("GMROI 20%/12 ≈ 3,0", near(C.gmroi(.20, 12), 3.0, .01));

console.log("— DESCUENTOS (máximo se trunca hacia abajo) —");
const dm = C.descuentoMaximo({ costoEfectivo: 7500, precioCerrado: 12900, margenPiso: .25, ivaVenta: .19 });
const rg = C.rangoDescuento({ descuentoMax: dm });
ok("el máximo mostrado nunca supera el real", rg.ok && rg.max <= dm);
ok("piso alcanzado → NO DESCONTAR", C.rangoDescuento({ descuentoMax: 0 }).ok === false);

console.log("— ESTUDIO DE MERCADO —");
const em = C.estudioMercado({ precioMercado: 10000, costoEfectivo: 7500, margenObjetivo: .30, margenPiso: .25, ivaVenta: .19 });
ok("mercado bajo el piso → problema de costo, no de precio", em.puedeIgualar === false && /COSTO/.test(em.veredicto));

console.log("— COTIZAR (orquestador de las 3 vías) —");
const q = C.cotizar({ costoSinIva: 7500, ivaProveedor: .19, ivaVenta: .19, objetivo: .30, modo: "margenBruto" }, { responsableIva: true, margenPiso: .25, margenOptimo: .55 });
ok("cotizar reproduce el panel INEDIT (12.900, LISTO)", q.ok && q.precioFinal === 12900 && q.decision === "LISTO", { precio: q.precioFinal, decision: q.decision });
const qNeta = C.cotizar({ costoSinIva: 7500, ivaProveedor: .19, ivaVenta: .19, objetivo: .12, modo: "utilidadNeta" }, { responsableIva: true, gastosOperativos: .18, margenPiso: .25, margenOptimo: .55 });
ok("cotizar en modo utilidad neta suma los gastos", qNeta.ok && Math.abs(qNeta.margenBrutoObjetivo - .30) < 1e-9);
const qMerma = C.cotizar({ costoSinIva: 7500, objetivo: .30, merma: 1.0 }, { responsableIva: true });
ok("cotizar protege ante merma 100%", qMerma.ok === false);

console.log("\nRESULTADO: " + pass + " ✓ / " + fail + " ✗");
process.exit(fail ? 1 : 0);
