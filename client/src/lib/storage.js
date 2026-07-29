/* Cliente de almacenamiento.
   Mantiene EXACTAMENTE la interfaz de window.storage (get/set/list/delete) para
   que App.jsx no cambie, pero habla con /api/kv sobre Postgres.

   Contrato con el servidor (/api/kv):
     GET  ?key=<k>      -> { value: <JSON ya parseado | null> }
     GET  ?prefix=<p>   -> { keys: [<k>, ...] }
     POST { key, value } -> guarda (value es el string JSON que envía App.jsx)
     DELETE ?key=<k>    -> elimina

   App.jsx guarda con JSON.stringify(...) y lee con JSON.parse(g.value); por eso
   aquí get() devuelve { value: <string> } (re-serializando lo que llega del
   servidor) y set() reenvía el string tal cual. La interfaz queda idéntica. */

async function pedir(url, opts) {
  const res = await fetch(url, { credentials: "include", ...(opts || {}) });
  if (res.status === 401) throw new Error("Sesión expirada");
  if (!res.ok) throw new Error("kv " + res.status);
  return res.json();
}

export const storage = {
  async get(key) {
    const d = await pedir("/api/kv?key=" + encodeURIComponent(key));
    if (!d || d.value === null || d.value === undefined) return null;
    return { value: typeof d.value === "string" ? d.value : JSON.stringify(d.value) };
  },

  async set(key, value) {
    // value llega ya como string JSON desde el componente.
    await pedir("/api/kv", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, value }),
    });
    return { ok: true };
  },

  /* COMBINA en vez de reemplazar (ítem 6). Para el aprendizaje del negocio:
     en vez de leer el bloque entero, sumarle algo y reescribirlo —donde gana el
     último que guarda—, el servidor combina de forma atómica. Devuelve el
     objeto YA combinado para refrescar el estado con la verdad del servidor. */
  async merge(key, value) {
    const d = await pedir("/api/kv/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, value }),
    });
    return (d && d.value) || {};
  },

  async list(prefix) {
    const d = await pedir("/api/kv?prefix=" + encodeURIComponent(prefix));
    return { keys: (d && d.keys) || [] };
  },

  /* LECTURA MASIVA: claves y valores en UNA petición.
     Sustituye al patrón list() + un get() por clave, que costaba 1.001
     peticiones para 1.000 productos.
     A diferencia de get(), devuelve el valor YA parseado: es un método nuevo,
     sin contrato heredado que respetar, así que se ahorra el ida y vuelta
     JSON.stringify/JSON.parse que get() sí necesita por compatibilidad. */
  async listFull(prefix) {
    const d = await pedir("/api/kv?full=1&prefix=" + encodeURIComponent(prefix));
    return ((d && d.items) || []).map((it) => ({ clave: it.k, valor: it.v }));
  },

  /* Cuenta varios prefijos de una vez -> { prefijo: n }.
     Antes se pedía la lista completa de claves de cada negocio solo para
     hacer .length sobre ella. */
  async contar(prefixes) {
    const d = await pedir("/api/kv/count", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes }),
    });
    return (d && d.counts) || {};
  },

  async delete(key) {
    await pedir("/api/kv?key=" + encodeURIComponent(key), { method: "DELETE" });
    return { ok: true };
  },
};

/* ----------------------------------------------------------------------------
   RESERVA DEL LOTE. Ganar y perder se distinguen por CÓDIGO DE ESTADO (200 vs
   409), no por un campo del cuerpo: perder no es un error de red, es una
   respuesta legítima con significado propio, y confundir ambas cosas haría que
   un fallo de conexión pareciera "lo tiene otro".
---------------------------------------------------------------------------- */
async function pedirReserva(ruta, cuerpo) {
  const res = await fetch("/api/kv/" + ruta, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
  });
  if (res.status === 409) return { ok: false, ...(await res.json().catch(() => ({}))) };
  if (!res.ok) throw new Error("reserva " + res.status);  // 503/500: NO se concede nada
  return { ok: true, ...(await res.json().catch(() => ({}))) };
}

export const reserva = {
  reclamar: (key, duenio, ttlMs) => pedirReserva("reclamar", { key, duenio, ttlMs }),
  renovar: (key, duenio, ttlMs) => pedirReserva("renovar", { key, duenio, ttlMs }),
  liberar: (key, duenio) => pedirReserva("liberar", { key, duenio }),
};

/* Inventario ATÓMICO: el servidor ajusta o fija SOLO el campo `cantidad` en una
   sentencia (ver server/db.js), clampando a 0. Devuelve { anterior, nuevo } para
   refrescar con la verdad del servidor, no con una copia local que pudo quedar
   vieja si otra pestaña también vendió. */
export const inventario = {
  ajustar: (key, delta) => pedir("/api/kv/inventario", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, delta }),
  }),
  fijar: (key, set) => pedir("/api/kv/inventario", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, set }),
  }),
};

/* Consumo de IA de hoy para una empresa -> { ok, plan, techo, usadas, restantes }
   o { ok:false, motivo } si el servidor no pudo medirlo.

   Nunca lanza: es un AVISO previo, no una operación del usuario. Si la red o la
   base fallan se devuelve `no_verificable` y la interfaz lo dice; jamás se
   fabrica un número de "restantes" que el usuario tomaría por bueno. */
export async function usoDeHoy(empresaId) {
  try {
    const res = await fetch("/api/uso/hoy?empresa=" + encodeURIComponent(empresaId), { credentials: "include" });
    if (!res.ok) return { ok: false, motivo: "no_verificable" };
    return await res.json();
  } catch (e) {
    return { ok: false, motivo: "no_verificable" };
  }
}
