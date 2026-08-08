/* ============================================================================
   EDICIÓN — de a uno y de a muchos, con la misma disciplina.
   ----------------------------------------------------------------------------
   EL PROBLEMA. Hoy un producto guardado es casi definitivo: corregirlo obliga a
   crearlo otra vez, y corregir cien —toda una categoría mal nombrada— no tiene
   camino ninguno. La edición masiva es justo donde más fácil es hacer un
   desastre grande de un solo clic, así que aquí NADA se aplica en caliente.

   LAS TRES GARANTÍAS
     1. PLANEAR NO ESCRIBE. Devuelve qué pasaría con cada producto, cuál queda
        fuera y por qué.
     2. SE CONFIRMA LO QUE SE VIO. El plan se firma; `aplicar` exige esa firma.
        Si el catálogo cambió entre mirar y confirmar, la firma no cuadra y se
        niega a aplicar. «Confirmé otra cosa» deja de ser posible.
     3. TODO QUEDA ESCRITO. Cada producto tocado produce su entrada de bitácora
        con los valores en las dos direcciones, así que revertir es leerla al
        revés. La tanda entera comparte marca de tiempo: se deshace junta.

   QUÉ SIGNIFICA CADA VALOR EN `cambios`
     · una cadena con contenido → poner ese valor
     · `null` → BORRAR el campo, dicho a propósito
     · `""` o `undefined` → no tocar
   La distinción existe porque una casilla que se dejó vacía sin querer no puede
   significar lo mismo que un borrado deliberado.

   Módulo PURO: sin React, sin red.
   ============================================================================ */
import { claveComparacion } from "./prevuelo.js";
import { revisar, conObservaciones } from "./revision.js";
import { anotar } from "./bitacora.js";
import { CAMPOS } from "./upsert.js";

/* El ID no se edita nunca, por ninguna vía. Es lo único que hace que la
   bitácora, el upsert y el historial hablen del mismo producto. */
export const INTOCABLES = ["idInterno", "id"];

export const EDITABLES = CAMPOS.slice();

/* ----------------------------------------------------------------------------
   APLICAR LOS CAMBIOS A UN PRODUCTO. No valida: solo calcula el resultado y la
   lista de qué cambió realmente. Un cambio que deja el valor igual no es un
   cambio y no ensucia la bitácora.
---------------------------------------------------------------------------- */
export function aplicarCambios(producto, cambios) {
  const base = { ...(producto || {}) };
  const hechos = [];
  for (const campo of Object.keys(cambios || {})) {
    if (INTOCABLES.includes(campo)) continue;
    const v = cambios[campo];
    if (v === undefined) continue;
    if (typeof v === "string" && v.trim() === "") continue;    // vacío = no tocar
    const antes = base[campo] === undefined || base[campo] === null ? "" : base[campo];
    if (v === null) {                                          // null = borrar
      if (String(antes) === "") continue;
      hechos.push({ campo, de: antes, a: "" });
      delete base[campo];
      continue;
    }
    if (String(antes) === String(v)) continue;
    hechos.push({ campo, de: antes, a: v });
    base[campo] = v;
  }
  return { producto: base, cambios: hechos };
}

/* ----------------------------------------------------------------------------
   BLOQUE 5 · UN SOLO PRODUCTO.
   Devuelve el producto resultante y su entrada de bitácora, o el motivo por el
   que no se puede. No escribe: quien llama guarda las dos cosas.
---------------------------------------------------------------------------- */
export function editar(producto, cambios, opciones = {}) {
  const { catalogo = [], validar, avisosDe, origen = "edicion-manual", quien, motivo, ahora } = opciones;
  if (!producto || !producto.idInterno)
    return { ok: false, motivo: "Ese producto no tiene ID permanente: no se puede editar sin saber cuál es." };

  const { producto: tocado, cambios: hechos } = aplicarCambios(producto, cambios);
  if (!hechos.length) return { ok: false, sinCambio: true, motivo: "No hay nada que cambiar." };

  /* Se revisa contra el catálogo SIN él: si no, choca consigo mismo por su
     propia referencia y ninguna edición sería posible. */
  const otros = (catalogo || []).filter((p) => String(p && p.idInterno) !== String(producto.idInterno));
  const rev = revisar(tocado, otros, { validar, avisosDe });
  if (!rev.ok) return { ok: false, motivo: rev.motivo, bloqueantes: rev.bloqueantes };

  const final = conObservaciones(tocado, rev.observaciones);
  const a = anotar({ idInterno: final.idInterno, referencia: final.referencia, nombre: final.nombre,
    cambios: hechos, origen, quien, motivo, ahora });
  return { ok: true, producto: final, cambios: hechos, observaciones: rev.observaciones,
    entrada: a.ok ? a.entrada : null };
}

/* ----------------------------------------------------------------------------
   BLOQUE 6 · SELECCIONAR EL CONJUNTO.
   Los filtros se combinan con Y: categoría PLOMERÍA **y** marca PAVCO. Sin
   ningún filtro no devuelve todo el catálogo: devuelve nada. Una edición
   masiva que abarca todo tiene que pedirse a propósito con `todos: true`, no
   salir de un formulario que se envió en blanco.
---------------------------------------------------------------------------- */
export function seleccionar(catalogo, filtro = {}) {
  const f = filtro || {};
  const hayFiltro = f.todos === true || ["categoria", "familia", "marca", "observacion"].some((k) => String(f[k] || "").trim())
    || (Array.isArray(f.ids) && f.ids.length);
  if (!hayFiltro) return [];

  const cat = claveComparacion(f.categoria), fam = claveComparacion(f.familia), mar = claveComparacion(f.marca);
  const ids = Array.isArray(f.ids) ? new Set(f.ids.map(String)) : null;

  return (catalogo || []).filter((p) => {
    if (!p) return false;
    if (ids && !ids.has(String(p.idInterno))) return false;
    if (cat && claveComparacion(p.categoria) !== cat) return false;
    if (fam && claveComparacion(p.familia) !== fam) return false;
    if (mar && claveComparacion(p.marca) !== mar) return false;
    if (f.observacion && !((p.observaciones || []).some((o) => o.id === f.observacion))) return false;
    return true;
  });
}

/* ----------------------------------------------------------------------------
   BLOQUE 6 · PLANEAR LA MASIVA. No escribe nada.

   El catálogo contra el que se revisa va CRECIENDO con lo ya decidido en esta
   misma tanda: si el cambio dejaría a dos productos con la misma referencia, el
   segundo se bloquea aquí y no después de haber escrito el primero.
---------------------------------------------------------------------------- */
export function planearMasiva(catalogo, filtro, cambios, opciones = {}) {
  const { validar, avisosDe } = opciones;
  const seleccionados = seleccionar(catalogo, filtro);
  const plan = { filtro: { ...(filtro || {}) }, cambios: { ...(cambios || {}) },
    aplicables: [], sinCambio: [], bloqueados: [] };

  let base = (catalogo || []).slice();
  for (const p of seleccionados) {
    const { producto: tocado, cambios: hechos } = aplicarCambios(p, cambios);
    if (!hechos.length) { plan.sinCambio.push({ idInterno: p.idInterno, nombre: p.nombre }); continue; }
    const otros = base.filter((x) => String(x && x.idInterno) !== String(p.idInterno));
    const rev = revisar(tocado, otros, { validar, avisosDe });
    if (!rev.ok) {
      plan.bloqueados.push({ idInterno: p.idInterno, nombre: p.nombre, motivo: rev.motivo });
      continue;
    }
    const final = conObservaciones(tocado, rev.observaciones);
    base = base.map((x) => (String(x && x.idInterno) === String(p.idInterno) ? final : x));
    plan.aplicables.push({ idInterno: p.idInterno, nombre: final.nombre, anterior: p,
      producto: final, cambios: hechos, observaciones: rev.observaciones });
  }

  plan.resumen = {
    seleccionados: seleccionados.length,
    aplicables: plan.aplicables.length,
    sinCambio: plan.sinCambio.length,
    bloqueados: plan.bloqueados.length,
    campos: plan.aplicables.reduce((a, x) => a + x.cambios.length, 0),
  };
  plan.firma = firmar(plan);
  return plan;
}

/* Todo seleccionado cae en exactamente un montón. Si esto no da, el plan miente
   y no se aplica. */
export function planMasivaCuadra(plan) {
  if (!plan || !plan.resumen) return false;
  const r = plan.resumen;
  return r.aplicables + r.sinCambio + r.bloqueados === r.seleccionados;
}

/* ----------------------------------------------------------------------------
   LA FIRMA. Resume EXACTAMENTE lo que se mostró: qué productos, de qué valor a
   qué valor. No es criptografía —no hay adversario, hay despistes—: es que el
   catálogo puede haber cambiado en otra pestaña entre la vista previa y el
   clic, y entonces lo que se confirmó no es lo que se iba a aplicar.
---------------------------------------------------------------------------- */
export function firmar(plan) {
  const partes = (plan && plan.aplicables ? plan.aplicables : []).map(
    (x) => x.idInterno + "|" + x.cambios.map((c) => c.campo + ":" + c.de + ">" + c.a).join(",")
  );
  const texto = partes.join(";");
  let h = 0x811c9dc5;                                  // FNV-1a de 32 bits
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return partes.length + "-" + h.toString(36);
}

/* ----------------------------------------------------------------------------
   APLICAR. Sigue sin escribir en la base: devuelve los productos finales y las
   entradas de bitácora para que quien llama los guarde. Lo que sí hace es
   NEGARSE si no le dan la firma de lo que se vio.

   Toda la tanda comparte `en` (la marca de tiempo) para que la bitácora la
   reconozca como un solo movimiento y se pueda deshacer junta.
---------------------------------------------------------------------------- */
export function aplicar(plan, opciones = {}) {
  const { firma, origen = "edicion-masiva", quien, motivo, ahora } = opciones;
  if (!plan || !plan.resumen) return { ok: false, motivo: "No hay plan que aplicar." };
  if (!planMasivaCuadra(plan)) return { ok: false, motivo: "El plan no cuadra: no se aplica." };
  if (!firma) return { ok: false, motivo: "Falta confirmar: esta edición toca " + plan.resumen.aplicables + " productos." };
  if (firma !== plan.firma)
    return { ok: false, motivo: "El catálogo cambió desde que viste la vista previa. Vuelve a revisarla antes de aplicar." };
  if (!plan.aplicables.length) return { ok: false, motivo: "No hay ningún producto al que aplicarle el cambio." };

  const en = Number.isFinite(ahora) ? ahora : Date.now();
  const productos = [], entradas = [];
  for (const x of plan.aplicables) {
    productos.push(x.producto);
    const a = anotar({ idInterno: x.idInterno, referencia: x.producto.referencia, nombre: x.producto.nombre,
      cambios: x.cambios, origen, quien, motivo, ahora: en });
    if (a.ok) entradas.push(a.entrada);
  }
  return { ok: true, productos, entradas, en };
}

/* ----------------------------------------------------------------------------
   LO QUE SE LEE ANTES DE CONFIRMAR. Nombra productos, no cuenta abstracciones:
   quien confirma tiene que reconocer lo que está a punto de tocar.
---------------------------------------------------------------------------- */
export function vistaPreviaMasiva(plan, tope = 15) {
  if (!plan || !plan.resumen) return "";
  const r = plan.resumen;
  const l = [r.seleccionados + " productos seleccionados: " + r.aplicables + " cambian ("
    + r.campos + " campos) · " + r.sinCambio + " ya estaban así · " + r.bloqueados + " no se pueden cambiar"];
  for (const x of plan.aplicables.slice(0, tope))
    l.push("  " + x.nombre + ": " + x.cambios.map((c) => c.campo + " «" + c.de + "» → «" + c.a + "»").join(" · "));
  if (plan.aplicables.length > tope) l.push("  … y " + (plan.aplicables.length - tope) + " más");
  for (const x of plan.bloqueados.slice(0, tope)) l.push("  NO CAMBIA " + x.nombre + ": " + x.motivo);
  return l.join("\n");
}

/* ----------------------------------------------------------------------------
   AUDITAR UN GRUPO. Antes de cambiar nada hay que poder mirar: qué valores
   distintos conviven dentro de una misma categoría o familia. Es lo que delata
   las tres formas de escribir la misma marca, o los productos sin unidad.
---------------------------------------------------------------------------- */
export function auditarGrupo(catalogo, filtro, campos = ["familia", "marca", "unidadMedida", "categoria"]) {
  const productos = seleccionar(catalogo, filtro);
  const informe = [];
  for (const campo of campos) {
    const conteo = new Map();
    for (const p of productos) {
      const v = String((p && p[campo]) === undefined || p[campo] === null ? "" : p[campo]).trim();
      const k = v === "" ? "(sin dato)" : v;
      conteo.set(k, (conteo.get(k) || 0) + 1);
    }
    const valores = [...conteo.entries()].map(([valor, cuantos]) => ({ valor, cuantos }))
      .sort((a, b) => b.cuantos - a.cuantos || a.valor.localeCompare(b.valor));
    informe.push({ campo, valores, distintos: valores.length,
      /* La señal que importa: un campo con más de un valor dentro del mismo
         grupo es, casi siempre, el mismo dato escrito de varias formas. */
      disperso: valores.length > 1, sinDato: conteo.get("(sin dato)") || 0 });
  }
  return { productos: productos.length, informe };
}

/* ----------------------------------------------------------------------------
   BLOQUE 5-bis · EDITAR CON EL ASISTENTE.

   El chat sabe construir un nombre y una referencia según el estándar; quien
   edita a mano tiene que saberlo él. Esto abre el chat con el producto cargado
   y devuelve su propuesta como un cambio más — que pasa por la MISMA puerta que
   la edición manual: revisión, unicidad y bitácora.

   TRES CUIDADOS QUE NO SON OPCIONALES

   1 · SE CARGA POR `idInterno`, NUNCA POR REFERENCIA. El asistente reescribe la
       referencia — es literalmente para lo que sirve—, así que emparejar por
       ella perdería el vínculo justo cuando hace su trabajo.

   2 · SE FIRMA EL ESTADO DE PARTIDA. El chat tarda; si el producto cambia
       entretanto (otra pestaña, otra persona), la propuesta está construida
       sobre algo que ya no existe. Es el mismo problema que `firmar` resuelve
       en la edición masiva, y se resuelve igual.

   3 · SI LA PROPUESTA TRAE OTRO ID, SE DESCARTA ENTERA. No se «corrige» ni se
       ignora el campo: una respuesta de la IA que toca la identidad no es de
       fiar en ninguna de sus partes.
---------------------------------------------------------------------------- */
export function firmaDeProducto(producto) {
  const p = producto || {};
  const partes = [p.idInterno, ...EDITABLES.map((c) => (p[c] === undefined || p[c] === null ? "" : p[c]))];
  const texto = partes.join("|");
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

export function planearEdicionAsistida(actual, propuesta, opciones = {}) {
  if (!actual || !actual.idInterno) return { ok: false, motivo: "Ese producto no tiene ID permanente." };
  if (!propuesta) return { ok: false, motivo: "El asistente no devolvió ningún producto." };

  /* Cuidado 3: la identidad no se negocia. */
  const suID = String(propuesta.idInterno || "").trim();
  if (suID && suID !== String(actual.idInterno)) {
    return { ok: false, motivo: "La propuesta viene con otro ID interno. Se descarta entera: una respuesta que cambia la identidad no es de fiar en ninguna de sus partes." };
  }
  /* Cuidado 2: ¿sigue siendo el mismo producto de partida? */
  if (opciones.firma && opciones.firma !== firmaDeProducto(actual)) {
    return { ok: false, motivo: "Este producto cambió mientras el asistente pensaba. Vuelve a pedirle la propuesta para que trabaje sobre lo que hay ahora.", rehacer: true };
  }
  /* Solo se toman los campos editables, y solo los que traen algo: la propuesta
     no puede vaciar un campo que no supo rellenar. */
  const cambios = {};
  for (const c of EDITABLES) {
    const v = propuesta[c];
    if (v === undefined || v === null) continue;
    if (typeof v === "string" && v.trim() === "") continue;
    cambios[c] = v;
  }
  return editar(actual, cambios, { ...opciones, origen: "asistente",
    motivo: opciones.motivo || "propuesta del asistente" });
}
