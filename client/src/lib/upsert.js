/* ============================================================================
   UPSERT — reimportar no puede reescribirlo todo.
   ----------------------------------------------------------------------------
   EL PROBLEMA. Hoy importar una lista crea productos. Reimportar la misma lista
   con una columna corregida los crea otra vez, duplicados. Y emparejar por
   nombre o por referencia no arregla nada, porque las dos cosas cambian: el
   dueño corrige una referencia, el asistente reescribe un nombre al
   estandarizar. Cualquiera de las dos como llave falla en las dos direcciones —
   no reconocer lo que existe, o reconocer mal y sobrescribir otro producto.

   LA LLAVE ES EL ID PERMANENTE (identidad.js). Nada más.

   LAS DOS REGLAS QUE NO SE NEGOCIAN
     · Una celda vacía significa «no la toco», nunca «bórrala». Sin esto, quien
       exporte, edite una columna y reimporte, vacía el resto del producto sin
       enterarse.
     · Nada se aplica sin VISTA PREVIA. `planear` no escribe: dice qué pasaría.
       Quien llama decide, muestra y confirma. Es la misma disciplina de «en
       seco primero» que venimos usando en cada tanda.

   Módulo PURO: sin React, sin red.
   ============================================================================ */
import { decidirUpsert, fusionar, conId } from "./identidad.js";
import { revisar, conObservaciones } from "./revision.js";

/* Campos que una fila de plantilla puede traer. El ID no está: no se fusiona. */
export const CAMPOS = [
  "nombre", "referencia", "categoria", "familia", "marca", "modelo", "uso",
  "sku", "codigoBarras", "enlace", "cantidad", "unidadMedida", "ventaEnNegativo",
  /* El costo unitario del ERP. La plantilla ya lo leía desde el bloque 1, pero
     no llegaba hasta aquí: se leía y se tiraba. Hoy el archivo real lo trae
     vacío en las 737 filas, así que no se perdió ningún dato — pero el hueco
     estaba, y el primer archivo que traiga costos lo habría estrenado. */
  "costoUnitario",
];

/* Traduce una fila de la plantilla al vocabulario del producto. Vive aquí y no
   en el lector para que el lector siga siendo solo lectura. */
export function filaAProducto(fila) {
  const f = fila || {};
  const p = {
    nombre: f.descripcion || f.nombre || "",
    referencia: f.referencia || "",
    categoria: f.categoria || "", familia: f.familia || "",
    marca: f.marca || "", modelo: f.modelo || "", uso: f.uso || "",
    sku: f.sku || "", codigoBarras: f.codigoBarras || "", enlace: f.enlace || "",
    unidadMedida: f.unidadMedida || "", ventaEnNegativo: f.ventaEnNegativo || "",
    costoUnitario: f.costoUnitario || "",
  };
  const c = String(f.cantidadInicial || "").trim();
  if (c !== "" && Number.isFinite(Number(c))) p.cantidad = Math.max(0, Math.trunc(Number(c)));
  return p;
}

/* ----------------------------------------------------------------------------
   LA COMPUERTA DE CATEGORÍAS, también aquí.

   Una categoría que no existe todavía no entra por la puerta de atrás. Vale en
   el chat, vale en el lote y tiene que valer en la importación: si no, quien
   quiera saltarse la aprobación solo tiene que subir un archivo. La diferencia
   con las otras dos puertas es de dónde viene la propuesta —aquí la escribió el
   dueño en su archivo, no la inventó la IA—, así que la fila no se pierde: se
   RETIENE hasta que él la apruebe, renombre o fusione.

   Sin categoría no es lo mismo que con una categoría nueva: lo primero no hay
   nada que aprobar, es un dato que falta. Se rechaza y se dice.

   `admitida(categoria)` la inyecta quien llama —es `Cat.categoriaAdmitida`—
   para no atar este módulo a la forma en que se guarda el vocabulario aprobado.
---------------------------------------------------------------------------- */
function puertaCategoria(producto, admitida) {
  if (typeof admitida !== "function") return null;
  const c = String((producto && producto.categoria) || "").trim();
  if (!c) return { cubo: "rechazados", dato: { motivo: "La fila no tiene categoría.", dureza: "bloquea" } };
  if (admitida(c)) return null;
  return { cubo: "pendientes", dato: { categoria: c,
    motivo: "La categoría «" + c + "» todavía no existe en este negocio. Apruébala, renómbrala o fúndela con una que ya tengas." } };
}

/* Las categorías nuevas que trae el archivo, con cuántos productos esperan por
   cada una: es lo que se le muestra al dueño para que decida de una sola vez. */
export function categoriasPropuestas(plan) {
  const mapa = new Map();
  for (const p of ((plan && plan.pendientes) || [])) {
    if (!mapa.has(p.categoria)) mapa.set(p.categoria, { categoria: p.categoria, cuantos: 0, ejemplo: "" });
    const e = mapa.get(p.categoria);
    e.cuantos++;
    if (!e.ejemplo) e.ejemplo = (p.producto && p.producto.nombre) || "";
  }
  return [...mapa.values()].sort((a, b) => b.cuantos - a.cuantos || a.categoria.localeCompare(b.categoria));
}

/* ----------------------------------------------------------------------------
   PLANEAR. No escribe nada: devuelve qué pasaría con cada fila y por qué.
   `validarDuro(producto, base)` lo inyecta quien llama —es el validador
   congelado— para que este módulo no dependa de él ni lo duplique.
---------------------------------------------------------------------------- */
/* ----------------------------------------------------------------------------
   LA ORTOGRAFÍA YA FIJADA MANDA SOBRE LA DEL ARCHIVO.

   Un archivo que trae «GRIFERIA LAVAMANOS» cuando el catálogo dice «GRIFERÍA
   LAVAMANOS» NO está pidiendo otra categoría: es la misma, escrita peor. La
   compuerta la admite —pliega acentos justo para eso, y hace bien— y sin esta
   corrección el upsert escribía el texto de la fila, deshaciendo en silencio un
   renombre que alguien había hecho a propósito. Medido: reimportar el archivo
   del ERP revertía la tilde en 22 productos.

   Así que la ortografía la decide lo que YA está fijado en el catálogo, no el
   último archivo que entró. Cambiar de verdad de categoría sigue siendo posible
   —«ACCESORIOS CORTINA» y «ACCESORIOS PARA CORTINA» son textos distintos, no
   una variante de acentos— y eso sí pasa por la compuerta.

   `fijada(valor)` la inyecta quien llama; sin ella, no se toca nada.
---------------------------------------------------------------------------- */
function conOrtografiaFijada(producto, fijada) {
  if (typeof fijada !== "function") return producto;
  const p = { ...producto };
  for (const campo of ["categoria", "familia"]) {
    const v = String(p[campo] || "").trim();
    if (!v) continue;
    const ya = fijada(campo, v);
    if (ya && ya !== v) p[campo] = ya;
  }
  return p;
}

export function planear(filas, catalogo, opciones = {}) {
  const { validarDuro, avisosDe, admitida, fijada, azar } = opciones;
  const existentes = new Map();
  for (const p of (catalogo || [])) if (p && p.idInterno) existentes.set(String(p.idInterno), p);

  const plan = { nuevos: [], actualizados: [], sinCambio: [], rechazados: [], pendientes: [] };
  /* Base viva: los nuevos se van sumando para que el validador vea el choque
     entre dos filas de la MISMA importación, no solo contra lo ya guardado. */
  let base = (catalogo || []).slice();

  for (let i = 0; i < (filas || []).length; i++) {
    const fila = filas[i];
    const entrante = conOrtografiaFijada(filaAProducto(fila), fijada);
    const linea = i + 1;
    const d = decidirUpsert(fila, existentes);

    if (d.accion === "malformado" || d.accion === "desconocido") {
      plan.rechazados.push({ linea, fila, motivo: d.motivo, dureza: "bloquea" });
      continue;
    }

    if (d.accion === "actualizar") {
      const { producto, cambios } = fusionar(d.actual, entrante, CAMPOS);
      if (!cambios.length) { plan.sinCambio.push({ linea, idInterno: d.id, nombre: d.actual.nombre }); continue; }
      /* Se revisa contra el catálogo SIN este producto: si no, choca consigo
         mismo por su propia referencia y nada se podría actualizar nunca. */
      const otros = base.filter((x) => String(x.idInterno) !== String(d.id));
      const rev = revisar(producto, otros, { validar: validarDuro, avisosDe });
      if (!rev.ok) { plan.rechazados.push({ linea, fila, motivo: rev.motivo, dureza: "bloquea" }); continue; }
      const puerta = puertaCategoria(producto, admitida);
      if (puerta) { plan[puerta.cubo].push({ linea, fila, ...puerta.dato, producto }); continue; }
      const final = conObservaciones(producto, rev.observaciones);
      base = base.map((x) => (String(x.idInterno) === String(d.id) ? final : x));
      plan.actualizados.push({ linea, idInterno: d.id, nombre: final.nombre, anterior: d.actual,
        producto: final, cambios, observaciones: rev.observaciones });
      continue;
    }

    /* Nuevo. El nombre vacío se ataja aquí y no en la revisión porque el
       mensaje tiene que hablar de la FILA, que es lo que el dueño está
       mirando, no de un producto que todavía no existe. */
    if (!String(entrante.nombre || "").trim()) {
      plan.rechazados.push({ linea, fila, motivo: "La fila no tiene nombre.", dureza: "bloquea" }); continue;
    }
    const rev = revisar(entrante, base, { validar: validarDuro, avisosDe });
    if (!rev.ok) { plan.rechazados.push({ linea, fila, motivo: rev.motivo, dureza: "bloquea" }); continue; }
    const puerta = puertaCategoria(entrante, admitida);
    if (puerta) { plan[puerta.cubo].push({ linea, fila, ...puerta.dato, producto: entrante }); continue; }
    const conIdNuevo = conObservaciones(conId(entrante, azar), rev.observaciones);
    base = [conIdNuevo, ...base];
    plan.nuevos.push({ linea, idInterno: conIdNuevo.idInterno, nombre: conIdNuevo.nombre,
      producto: conIdNuevo, observaciones: rev.observaciones });
  }

  plan.resumen = {
    filas: (filas || []).length,
    nuevos: plan.nuevos.length,
    actualizados: plan.actualizados.length,
    sinCambio: plan.sinCambio.length,
    rechazados: plan.rechazados.length,
    pendientes: plan.pendientes.length,
    campos: plan.actualizados.reduce((a, x) => a + x.cambios.length, 0),
    /* Cuántos ENTRAN arrastrando algo que revisar. No son rechazados: son
       trabajo pendiente sobre productos que ya están guardados. */
    observados: [...plan.nuevos, ...plan.actualizados].filter((x) => x.observaciones && x.observaciones.length).length,
  };
  return plan;
}

/* El cuadre del plan: toda fila cae en exactamente un cubo. Si esto no da, el
   plan miente y no debe aplicarse. */
export function planCuadra(plan) {
  if (!plan || !plan.resumen) return false;
  const { filas, nuevos, actualizados, sinCambio, rechazados, pendientes } = plan.resumen;
  return nuevos + actualizados + sinCambio + rechazados + pendientes === filas;
}

/* Texto de la vista previa, para que la confirmación diga qué va a pasar. */
export function vistaPrevia(plan, tope = 12) {
  if (!plan) return "";
  const r = plan.resumen;
  const l = [
    r.filas + " filas: " + r.nuevos + " nuevos · " + r.actualizados + " actualizados ("
      + r.campos + " campos) · " + r.sinCambio + " sin cambio · " + r.rechazados + " rechazados"
      + (r.pendientes ? " · " + r.pendientes + " esperando aprobación de categoría" : ""),
  ];
  if (r.observados) l.push("  " + r.observados + " entran con algo que revisar (no se pierde ninguno).");
  for (const a of plan.actualizados.slice(0, tope)) {
    l.push("  " + a.nombre + ": " + a.cambios.map((c) => c.campo + " «" + c.de + "» → «" + c.a + "»").join(" · "));
  }
  if (plan.actualizados.length > tope) l.push("  … y " + (plan.actualizados.length - tope) + " más");
  for (const x of plan.rechazados.slice(0, tope)) l.push("  RECHAZADA línea " + x.linea + ": " + x.motivo);
  return l.join("\n");
}
