/* ============================================================================
   EL ID PERMANENTE — la única cosa de un producto que nunca cambia.
   ----------------------------------------------------------------------------
   POR QUÉ EXISTE. Hasta aquí la identidad de un producto era su REFERENCIA. Y
   la referencia cambia: el dueño la corrige, el asistente reescribe el nombre al
   estandarizar, una abreviatura se unifica (SEMICODO pasó de `SC` a `SM` en
   nueve productos el 2026-08-03). Cada vez que cambia, todo lo que la use como
   llave se rompe en una de dos direcciones, y las dos son caras:
     · no reconoce lo que existe  -> lo duplica
     · reconoce mal              -> sobrescribe otro producto
   Medido: al cruzar el archivo de 728 líneas contra el catálogo, 152 líneas no
   se pudieron ligar con su producto porque el nombre ya no era el del archivo.

   QUÉ ES. Un identificador OPACO, generado una vez al crear el producto y nunca
   regenerado. No sustituye a la referencia: el dueño sigue viendo `SM-PVC-PR-1`.
   El ID vive en el registro y viaja en la plantilla, en una columna que se puede
   dejar vacía al crear y que la app devuelve al exportar.

   ÚNICO EN TODO EL ECOSISTEMA, no por negocio. Si mañana hay sincronización
   entre Eléctricos y Ferretería —o con el ERP—, un ID único solo dentro de un
   negocio obliga a arrastrar el negocio como contexto en cada cruce, y el día
   que alguien exporte dos submarcas a la misma hoja, colisionan. Hacerlo global
   hoy cuesta cero; arreglarlo después, no.

   FORMATO: `IN-` + 22 caracteres de un alfabeto sin ambigüedades visuales.
   Se excluyen I, L, O, U, 0, 1 — porque este ID va a acabar leído en voz alta,
   copiado a mano desde una pantalla y tecleado en un ERP, y `O`/`0` o `I`/`1`
   se confunden ahí. `U` sale además para que el azar no escriba palabras.

   Módulo PURO: sin React, sin red. El azar entra por parámetro para poder
   probarlo; en la app lo aporta `crypto.getRandomValues`.
   ============================================================================ */

export const PREFIJO = "IN-";
/* 30 símbolos, sin I L O U 0 1. */
export const ALFABETO = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const LARGO = 22;

/* Azar por defecto: criptográfico donde exista, y si no, se avisa en vez de
   caer en `Math.random` en silencio — un ID predecible no es un ID. */
function azarPorDefecto(n) {
  const g = (typeof globalThis !== "undefined" && globalThis.crypto && globalThis.crypto.getRandomValues)
    ? globalThis.crypto : null;
  if (!g) throw new Error("No hay generador criptográfico disponible para el ID.");
  const b = new Uint8Array(n);
  g.getRandomValues(b);
  return b;
}

/* ----------------------------------------------------------------------------
   GENERAR. `azar(n) -> Uint8Array` se inyecta para poder probar el módulo con
   una secuencia conocida. El rechazo por módulo se evita descartando los bytes
   que caerían fuera del último múltiplo del alfabeto: sin eso, los primeros
   símbolos salen más veces que los últimos.
---------------------------------------------------------------------------- */
export function nuevoId(azar) {
  const fuente = typeof azar === "function" ? azar : azarPorDefecto;
  const tope = Math.floor(256 / ALFABETO.length) * ALFABETO.length;
  let salida = "";
  let intentos = 0;
  while (salida.length < LARGO) {
    if (++intentos > 100) throw new Error("El generador de azar no está produciendo valores utilizables.");
    const bytes = fuente(LARGO * 2);
    for (const b of bytes) {
      if (b >= tope) continue;               // se descarta: sesgaría el reparto
      salida += ALFABETO[b % ALFABETO.length];
      if (salida.length === LARGO) break;
    }
  }
  return PREFIJO + salida;
}

const RE_ID = new RegExp("^" + PREFIJO + "[" + ALFABETO + "]{" + LARGO + "}$");
export function idValido(id) { return RE_ID.test(String(id || "")); }

/* ----------------------------------------------------------------------------
   ASIGNAR SIN PISAR. La regla de oro: un producto que YA tiene ID conserva el
   suyo, pase lo que pase. Regenerarlo rompería en silencio la bitácora, el
   upsert y cualquier vínculo externo — que es exactamente el problema que este
   módulo vino a resolver.
---------------------------------------------------------------------------- */
export function conId(producto, azar) {
  const p = { ...(producto || {}) };
  if (idValido(p.idInterno)) return p;
  p.idInterno = nuevoId(azar);
  return p;
}

/* ¿Este cambio intenta mover el ID? Se usa como guarda antes de escribir. */
export function intentaCambiarId(anterior, nuevo) {
  const a = String((anterior && anterior.idInterno) || "");
  const b = String((nuevo && nuevo.idInterno) || "");
  if (!a) return false;          // no tenía: asignarlo no es cambiarlo
  return !!b && b !== a;
}

/* ----------------------------------------------------------------------------
   LA CLAVE DEL UPSERT. Devuelve qué hacer con una fila que llega de la
   plantilla, y por qué — el motivo se muestra, no se calla.
     nuevo        · no trae ID: se crea
     actualizar   · trae un ID que existe: se actualiza ESE
     desconocido  · trae un ID que no existe aquí: NO se crea con ese ID.
                    Silenciarlo produciría duplicados invisibles, y aceptarlo
                    dejaría entrar IDs de otra base como si fueran de esta.
     malformado   · trae algo que no es un ID
---------------------------------------------------------------------------- */
export function decidirUpsert(fila, existentesPorId) {
  const id = String((fila && (fila.idInterno || fila.ID || fila.id)) || "").trim();
  if (!id) return { accion: "nuevo" };
  if (!idValido(id)) return { accion: "malformado", id, motivo: "«" + id + "» no tiene la forma de un ID del sistema." };
  const mapa = existentesPorId instanceof Map ? existentesPorId : new Map(Object.entries(existentesPorId || {}));
  if (mapa.has(id)) return { accion: "actualizar", id, actual: mapa.get(id) };
  return { accion: "desconocido", id,
    motivo: "El ID " + id + " no existe en este catálogo. Si el producto es nuevo, deja la columna ID vacía; si viene de otra base, impórtalo allí primero." };
}

/* ----------------------------------------------------------------------------
   FUSIONAR SIN BORRAR. Una celda vacía significa «no lo toco», NO «bórralo».
   Sin esta regla, quien exporte, edite una columna y reimporte, vacía el resto
   del producto sin enterarse. Devuelve además QUÉ cambió, que es lo que la
   bitácora necesita y lo que la vista previa muestra antes de aplicar.
---------------------------------------------------------------------------- */
export function fusionar(actual, entrante, campos) {
  const base = { ...(actual || {}) };
  const cambios = [];
  const lista = Array.isArray(campos) ? campos : Object.keys(entrante || {});
  for (const c of lista) {
    if (c === "idInterno") continue;                 // el ID no se fusiona nunca
    const v = entrante ? entrante[c] : undefined;
    if (v === undefined || v === null) continue;
    if (typeof v === "string" && v.trim() === "") continue;   // vacío = no tocar
    const antes = base[c];
    if (String(antes === undefined || antes === null ? "" : antes) === String(v)) continue;
    cambios.push({ campo: c, de: antes === undefined ? "" : antes, a: v });
    base[c] = v;
  }
  return { producto: base, cambios };
}

/* ----------------------------------------------------------------------------
   BACKFILL. Los productos que ya estaban guardados antes de que el ID
   existiera —270 en producción— no lo tienen. Se les pone al cargar el negocio.

   NO SE REESCRIBE EL QUE YA TIENE UNO. Regenerar un ID válido sería romper
   exactamente lo que el ID promete, y peor: en silencio, sobre un catálogo que
   ya funciona. Por eso esta función devuelve SOLO los que hay que tocar, y
   quien llama escribe únicamente esos.

   TAMPOCO SE INVENTA UNO A UN ID MALFORMADO SIN DECIRLO: se cuenta aparte, para
   que una corrupción de datos no se disimule como trabajo de rutina.
---------------------------------------------------------------------------- */
export function planearBackfill(catalogo, azar) {
  const porAsignar = [], yaTenian = [], reemplazados = [];
  const usados = new Set();
  for (const p of (catalogo || [])) {
    if (!p) continue;
    if (idValido(p.idInterno) && !usados.has(p.idInterno)) { usados.add(p.idInterno); yaTenian.push(p); continue; }
    /* Un ID repetido entre dos productos es tan inservible como no tenerlo:
       el segundo recibe uno nuevo, y se dice que ocurrió. */
    const tenia = p.idInterno;
    /* Reintentar contra los ya usados es correcto, pero el bucle tiene que
       tener fondo: una fuente de azar constante —un doble de prueba mal
       hecho— devolvería siempre el mismo ID y esto giraría para siempre. */
    let nuevo = nuevoId(azar), vueltas = 0;
    while (usados.has(nuevo)) {
      if (++vueltas > 20) throw new Error("El generador de azar está repitiendo el mismo ID: no se puede migrar el catálogo.");
      nuevo = nuevoId(azar);
    }
    usados.add(nuevo);
    const item = { ...p, idInterno: nuevo };
    porAsignar.push(item);
    if (tenia !== undefined && tenia !== null && String(tenia).trim() !== "") reemplazados.push({ item, tenia });
  }
  return { porAsignar, yaTenian, reemplazados,
    resumen: { total: (catalogo || []).length, asignados: porAsignar.length,
      yaTenian: yaTenian.length, reemplazados: reemplazados.length } };
}
