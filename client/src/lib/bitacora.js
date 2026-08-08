/* ============================================================================
   BITÁCORA DE CAMBIOS — qué se tocó, cuándo, y de qué a qué.
   ----------------------------------------------------------------------------
   POR QUÉ EXISTE. Hoy, para saber qué cambió en el catálogo, hay que
   preguntarle a quien lo tocó. Eso no escala y no es revisable: en las últimas
   semanas se reasignaron familias a mano, se fusionaron categorías, se
   corrigieron nueve referencias de SEMICODO y se movieron 167 productos — y
   nada de eso quedó escrito en ninguna parte que el dueño pueda abrir.

   Y hay una razón más dura: la edición masiva (bloque 6) NO puede existir sin
   esto. Aplicar una corrección a cuarenta productos sin poder deshacerla es una
   trampa, no una función. Guardar el valor ANTERIOR de cada campo es lo que
   convierte «revertir» en algo posible: se reaplica la bitácora al revés.

   QUÉ SE GUARDA. Una entrada por producto y por lote de cambios, con el ID
   permanente como ancla — nunca la referencia, que cambia. Cada entrada lleva
   los campos tocados con su valor de antes y de después, quién lo hizo y por
   qué medio.

   Módulo PURO: sin React, sin red. El reloj entra por parámetro.
   ============================================================================ */

/* Vocabulario CERRADO de orígenes. Si mañana hay uno nuevo, se añade aquí y la
   batería lo exige: un origen inventado deja la bitácora sin sentido. */
export const ORIGENES = ["importacion", "edicion-manual", "asistente", "edicion-masiva", "sistema",
  /* Creación y exportación NO son ediciones, y por eso faltaban: la bitácora
     nació registrando cambios sobre lo que ya existía. Pero el historial que el
     dueño quiere leer —«qué pasó con mi catálogo»— incluye lo que nació y lo
     que salió, y ese pasado no se puede reconstruir después: o se registra
     desde ya, o se pierde. */
  "creacion", "exportacion"];

/* Los que representan un CAMBIO de valor y por tanto se pueden revertir. Crear
   y exportar no: revertir una creación es borrar un producto —que es otra cosa,
   con su papelera— y una exportación no cambió nada que deshacer. */
export const REVERTIBLES = ["importacion", "edicion-manual", "asistente", "edicion-masiva", "sistema"];
export function esRevertible(entrada) {
  return !!entrada && REVERTIBLES.includes(String(entrada.origen || "").trim())
    && Array.isArray(entrada.cambios) && entrada.cambios.length > 0;
}
export function origenValido(o) { return ORIGENES.includes(String(o || "").trim()); }

export function claveBitacora(wsId) { return "bitacora:" + wsId; }

/* ----------------------------------------------------------------------------
   ANOTAR. Devuelve la entrada; NO escribe (eso es de quien llama, igual que en
   el resto de módulos puros). Una entrada sin cambios reales no se crea: la
   bitácora tiene que poder leerse, y llenarla de ruido es la forma más rápida
   de que nadie la mire.
---------------------------------------------------------------------------- */
export function anotar({ idInterno, referencia, nombre, cambios, origen, quien, motivo, ahora }) {
  const lista = (Array.isArray(cambios) ? cambios : []).filter(
    (c) => c && c.campo && String(c.de === undefined ? "" : c.de) !== String(c.a === undefined ? "" : c.a)
  );
  if (!lista.length) return { ok: false, motivo: "No hubo cambios que registrar." };
  if (!String(idInterno || "").trim()) return { ok: false, motivo: "Falta el ID del producto: sin él la entrada no se puede anclar." };
  if (!origenValido(origen)) return { ok: false, motivo: "Origen desconocido: «" + origen + "»." };
  return {
    ok: true,
    entrada: {
      id: "bit_" + (Number.isFinite(ahora) ? ahora : Date.now()).toString(36) + "_" + Math.random().toString(36).slice(2, 8),
      idInterno: String(idInterno),
      /* La referencia y el nombre se guardan como FOTO del momento, para poder
         leer la bitácora sin cruzarla con el catálogo. No son la llave. */
      referencia: String(referencia || ""),
      nombre: String(nombre || ""),
      cambios: lista.map((c) => ({ campo: c.campo, de: c.de === undefined ? "" : c.de, a: c.a === undefined ? "" : c.a })),
      origen: String(origen),
      quien: String(quien || "").trim() || "equipo",
      motivo: String(motivo || "").trim(),
      en: Number.isFinite(ahora) ? ahora : Date.now(),
    },
  };
}

/* Añade al principio: lo último es lo que se mira. `tope` evita que la clave
   crezca sin fin — se conserva lo reciente, que es lo que se revierte. */
export function conEntrada(bitacora, entrada, tope = 5000) {
  const lista = Array.isArray(bitacora) ? bitacora.slice() : [];
  lista.unshift(entrada);
  return lista.slice(0, tope);
}

/* ----------------------------------------------------------------------------
   LO INVERSO. Devuelve los cambios que deshacen una entrada: se intercambian
   `de` y `a`. Revertir es aplicar esto y anotarlo COMO UN CAMBIO MÁS —jamás
   borrar la entrada original—, porque una bitácora que se puede borrar no
   sirve para auditar nada.
---------------------------------------------------------------------------- */
export function cambiosInversos(entrada) {
  const c = (entrada && entrada.cambios) || [];
  return c.map((x) => ({ campo: x.campo, de: x.a, a: x.de }));
}

/* Historial de UN producto, por su ID, del más reciente al más antiguo. */
export function historialDe(bitacora, idInterno) {
  const id = String(idInterno || "");
  if (!id) return [];
  return (Array.isArray(bitacora) ? bitacora : [])
    .filter((e) => e && String(e.idInterno) === id)
    .sort((a, b) => (b.en || 0) - (a.en || 0));
}

/* Un lote de edición masiva se agrupa por `motivo` + instante aproximado, para
   poder revertirlo entero. `ventanaMs` tolera que las escrituras de un mismo
   lote no compartan milisegundo. */
export function lotesDe(bitacora, ventanaMs = 60000) {
  const lista = (Array.isArray(bitacora) ? bitacora : []).filter((e) => e && e.origen === "edicion-masiva");
  const mapa = new Map();
  for (const e of lista) {
    const cubo = Math.floor((e.en || 0) / ventanaMs);
    const k = (e.motivo || "(sin motivo)") + "|" + cubo;
    if (!mapa.has(k)) mapa.set(k, { motivo: e.motivo || "(sin motivo)", en: e.en, entradas: [] });
    mapa.get(k).entradas.push(e);
  }
  return [...mapa.values()].sort((a, b) => (b.en || 0) - (a.en || 0));
}

/* Resumen legible para el reporte y para la vista previa. */
export function resumen(bitacora) {
  const lista = Array.isArray(bitacora) ? bitacora : [];
  const porOrigen = {}, porCampo = {};
  const productos = new Set();
  for (const e of lista) {
    porOrigen[e.origen] = (porOrigen[e.origen] || 0) + 1;
    productos.add(e.idInterno);
    for (const c of (e.cambios || [])) porCampo[c.campo] = (porCampo[c.campo] || 0) + 1;
  }
  return { entradas: lista.length, productos: productos.size, porOrigen, porCampo };
}

export function legible(entrada) {
  if (!entrada) return "";
  const c = (entrada.cambios || []).map((x) => x.campo + ": «" + x.de + "» → «" + x.a + "»").join(" · ");
  return (entrada.nombre || entrada.idInterno) + "  [" + entrada.origen + "]  " + c;
}

/* ----------------------------------------------------------------------------
   QUÉ CAMBIÓ DESDE LA ÚLTIMA VEZ (punto H).

   `desde` es una marca de tiempo. Se cuenta por TIPO, no se lista: un panel al
   abrir el catálogo tiene que leerse de un vistazo; la lista completa ya vive
   en el historial.

   Sin marca previa devuelve `primeraVez`, y quien llama no muestra nada: un
   «0 cambios» en la primera visita informa de nada y ocupa sitio.
---------------------------------------------------------------------------- */
export function novedadesDesde(bitacora, desde) {
  const lista = Array.isArray(bitacora) ? bitacora : [];
  if (!Number.isFinite(desde)) return { primeraVez: true, hay: false };
  const nuevas = lista.filter((e) => e && Number(e.en) > desde);
  const por = {};
  const productos = new Set();
  for (const e of nuevas) {
    por[e.origen] = (por[e.origen] || 0) + 1;
    if (e.idInterno) productos.add(e.idInterno);
  }
  return {
    primeraVez: false,
    hay: nuevas.length > 0,
    entradas: nuevas.length,
    productos: productos.size,
    creados: por.creacion || 0,
    exportaciones: por.exportacion || 0,
    /* Todo lo que no es crear ni exportar es una edición, venga del camino que
       venga: al dueño le importa que algo cambió, no por qué puerta entró. */
    ediciones: nuevas.length - (por.creacion || 0) - (por.exportacion || 0),
    porOrigen: por,
  };
}

export function claveUltimaVisita(wsId) { return "config:ultimaVisita:" + wsId; }
