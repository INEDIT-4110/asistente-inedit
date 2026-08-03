const { Pool } = require("pg");

/* ============================================================================
   Pool de Postgres + esquema, preparado para el modo SERVERLESS de Railway.
   ----------------------------------------------------------------------------
   El problema que resuelve: en Serverless la app y Postgres duermen. Cuando una
   petición despierta la app, el contenedor arranca en ~1 s pero Postgres tarda
   más ("the database system is starting up"). Si inicializamos la base al
   arrancar y fallamos, el proceso se queda SIN base de datos para toda la vida
   del contenedor, aunque Postgres despierte dos segundos después.

   La solución: NO tocar la base al arrancar. El esquema se crea de forma
   perezosa en la primera consulta (`ensureDB`), con reintentos y respaldo
   exponencial, y si falla se reintenta en la siguiente petición. Una sola tabla
   clave-valor (JSONB): la clave ya viene namespaced por negocio
   (cat:{id}:..., learn:{id}:...), así que no hacen falta migraciones.
   ============================================================================ */

const connectionString = process.env.DATABASE_URL;

/* SSL automático: la URL interna de Railway (*.railway.internal) y localhost NO
   usan SSL; la URL pública sí. Se puede forzar con DATABASE_SSL=require. */
function decidirSSL(cs) {
  const forzado = (process.env.DATABASE_SSL || "").toLowerCase();
  if (forzado === "require" || forzado === "true" || forzado === "1") return { rejectUnauthorized: false };
  if (forzado === "disable" || forzado === "false" || forzado === "0") return false;
  if (!cs) return false;
  const interno = /railway\.internal|localhost|127\.0\.0\.1|\[::1\]/i.test(cs);
  return interno ? false : { rejectUnauthorized: false };
}

/* CORRECCIÓN 3a — configuración del pool pensada para dormir y despertar:
   pocas conexiones (Postgres de Railway tiene un tope bajo), conexiones
   inactivas que se sueltan pronto (al dormirse el servicio se cortan igual),
   y un tope de espera al conectar para no colgar una petición para siempre. */
const pool = new Pool({
  connectionString,
  ssl: decidirSSL(connectionString),
  max: 5,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000,
  keepAlive: true,
});

/* CORRECCIÓN 3b — un cliente inactivo que Postgres corta al dormirse emite un
   'error' en el pool. SIN este manejador, Node lo trata como excepción no
   capturada y MATA el proceso. Con él, se registra y la app sigue viva. */
pool.on("error", (err) => {
  console.warn("[INEDIT] Conexión inactiva de Postgres cerrada:", err.message);
});

const SQL_TABLA = `
  CREATE TABLE IF NOT EXISTS kv (
    k          TEXT PRIMARY KEY,
    v          JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now()
  );
`;
const SQL_INDICE = `CREATE INDEX IF NOT EXISTS kv_prefix_idx ON kv (k text_pattern_ops);`;

/* Registro de consumo real de IA. Tabla SOLO-AÑADIR: cada llamada inserta una
   fila y nadie actualiza nada, así que no hay contención por más lotes
   simultáneos que corran. Sirve para comprobar con números si el ajuste de
   effort/pensamiento bajó el costo, en vez de deducirlo del saldo. */
const SQL_USO = `
  CREATE TABLE IF NOT EXISTS uso_ia (
    id              BIGSERIAL PRIMARY KEY,
    ts              TIMESTAMPTZ DEFAULT now(),
    negocio         TEXT,
    modo            TEXT,
    modelo          TEXT,
    escalado        BOOLEAN DEFAULT false,
    entrada         INTEGER DEFAULT 0,
    salida          INTEGER DEFAULT 0,
    cache_lectura   INTEGER DEFAULT 0,
    cache_escritura INTEGER DEFAULT 0
  );
`;
const SQL_USO_INDICE = `CREATE INDEX IF NOT EXISTS uso_ia_negocio_ts_idx ON uso_ia (negocio, ts DESC);`;

/* La columna `empresa` llega DESPUÉS de que la tabla exista en producción, así
   que `CREATE TABLE IF NOT EXISTS` no la añadiría nunca: hace falta el ALTER.
   Es idempotente y cuesta nada, así que vive junto al resto del esquema y se
   ejecuta en el mismo arranque perezoso.

   ¿Por qué `empresa` si ya está `negocio`? Porque `negocio` guarda `ws.id` (el
   punto de venta), y el techo se cobra por EMPRESA: todas las submarcas de un
   mismo dueño comparten cuota. Las filas viejas quedan con `empresa` NULL; no
   se rellenan hacia atrás a propósito (ver `contarUsoHoy`). */
const SQL_USO_EMPRESA = `ALTER TABLE uso_ia ADD COLUMN IF NOT EXISTS empresa TEXT;`;
/* El índice del techo. El de (negocio, ts) SE QUEDA: responde otra pregunta
   —cuánto gasta cada punto de venta— que sigue siendo útil. */
const SQL_USO_EMPRESA_INDICE = `CREATE INDEX IF NOT EXISTS uso_ia_empresa_ts_idx ON uso_ia (empresa, ts DESC);`;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/* Presupuesto TOTAL de espera por petición. Sin este tope, los reintentos de
   consultar() relanzaban la escalera entera de ensureDB y una sola petición
   podía colgarse más de un minuto. Despertar Postgres tarda segundos, no
   minutos: pasado el presupuesto se responde 503 y el usuario reintenta. */
const PRESUPUESTO_MS = 15000;
const vencido = (desde) => Date.now() - desde > PRESUPUESTO_MS;

/* ¿El fallo es pasajero (la base está despertando) o es real? Solo se reintenta
   lo pasajero; un error de SQL o de credenciales debe salir a la vista. */
function esTransitorio(err) {
  if (!err) return false;
  const codigo = String(err.code || "");
  const msg = String(err.message || "");
  const codigosPg = ["57P03", "57P01", "57P02", "53300", "08000", "08003", "08006", "08001", "08004"];
  const codigosRed = ["ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "ECONNRESET", "EPIPE"];
  if (codigosPg.includes(codigo) || codigosRed.includes(codigo)) return true;
  return /starting up|shutting down|no connection|connection terminated|terminating connection|timeout|too many clients/i.test(msg);
}

/* CORRECCIÓN 1 — ensureDB con promesa compartida.
   · Perezosa: no se toca la base hasta la primera consulta real.
   · Compartida: varias peticiones simultáneas esperan la MISMA promesa, no
     lanzan cada una su propio CREATE TABLE.
   · Reintentable: si falla, se limpia la promesa para que la siguiente petición
     vuelva a intentarlo (esto es lo que evita quedarse SIN base para siempre). */
let promesaEsquema = null;

async function crearEsquemaConReintentos(intentos = 8) {
  const inicio = Date.now();
  let espera = 500;
  for (let i = 1; i <= intentos; i++) {
    try {
      await pool.query(SQL_TABLA);
      await pool.query(SQL_INDICE);
      await pool.query(SQL_USO);
      await pool.query(SQL_USO_EMPRESA);
      await pool.query(SQL_USO_INDICE);
      await pool.query(SQL_USO_EMPRESA_INDICE);
      if (i > 1) console.log("[INEDIT] Base de datos lista (intento " + i + ").");
      return;
    } catch (e) {
      // Se comprueba el presupuesto CONTANDO la espera que viene: si esperar
      // nos pasaría del tope, se abandona ya en vez de excederlo.
      if (i === intentos || !esTransitorio(e) || Date.now() - inicio + espera > PRESUPUESTO_MS) throw e;
      console.log("[INEDIT] Postgres despertando (" + e.message + "). Reintento " + i + "/" + (intentos - 1) + " en " + espera + " ms.");
      await esperar(espera);
      espera = Math.min(espera * 2, 5000);
    }
  }
}

function ensureDB() {
  if (!promesaEsquema) {
    promesaEsquema = crearEsquemaConReintentos().catch((e) => {
      promesaEsquema = null; // permite reintentar en la próxima petición
      throw e;
    });
  }
  return promesaEsquema;
}

/* CORRECCIÓN 2 — consultar() con reintentos: asegura el esquema y ejecuta la
   consulta; si el fallo es pasajero (la base se durmió entre dos peticiones),
   reintenta en vez de devolver un 500 al usuario. Es el único punto por el que
   las rutas deben hablar con Postgres. */
async function consultar(sql, params, intentos = 3) {
  const inicio = Date.now();
  let espera = 300;
  let ultimo;
  for (let i = 1; i <= intentos; i++) {
    // ensureDB ya trae su propio presupuesto de espera: si falla, NO se relanza
    // otra escalera completa (eso multiplicaba el tiempo de una sola petición).
    await ensureDB();
    try {
      return await pool.query(sql, params);
    } catch (e) {
      // Aquí el esquema ya estaba listo: esto es una conexión caída a mitad,
      // que se reintenta rápido.
      ultimo = e;
      if (i === intentos || !esTransitorio(e) || vencido(inicio)) throw e;
      await esperar(espera);
      espera = Math.min(espera * 2, 2000);
    }
  }
  throw ultimo;
}

/* ============================================================================
   ÍTEM 6 — COMBINAR EN VEZ DE REEMPLAZAR (el aprendizaje que se pisa)
   ----------------------------------------------------------------------------
   El cliente hacía: leer el bloque completo de aprendizaje -> añadirle una
   abreviatura -> reescribir el bloque entero. Con dos pestañas (o dos personas)
   guardando a la vez, gana el último y el trabajo del otro DESAPARECE. Ordenar
   el bucle del navegador no lo arregla: un navegador no sabe qué está haciendo
   el otro. Se arregla donde ambos se cruzan: la base de datos.

   `fusionar` hace la combinación DENTRO de una sola sentencia de Postgres, que
   es atómica: nadie puede colarse a mitad. Es el mismo espíritu del single
   flight de ensureDB, llevado a los datos.

   Semántica: `EXCLUDED.v || kv.v` -> se AÑADEN las claves nuevas y, si una
   clave ya existía, GANA LA EXISTENTE. Es deliberado: quien bautizó primero una
   abreviatura manda, y nadie puede reescribir de un plumazo lo ya aprendido.
   ============================================================================ */
async function fusionar(clave, objetoJson) {
  return consultar(
    `INSERT INTO kv (k, v, updated_at) VALUES ($1, $2::jsonb, now())
     ON CONFLICT (k) DO UPDATE
       SET v = EXCLUDED.v || kv.v, updated_at = now()
     RETURNING v`,
    [clave, objetoJson]
  );
}

/* ============================================================================
   RECLAMO DEL LOTE — quién es el dueño, decidido por Postgres.
   ----------------------------------------------------------------------------
   El problema: dos pestañas abiertas en el mismo negocio pueden lanzar o
   retomar el MISMO lote a la vez y procesar cada línea dos veces — duplicando
   productos y pagando el doble. Ordenar el código del navegador no lo arregla:
   una pestaña no sabe qué está haciendo la otra. Se arregla donde se cruzan.

   Toda la decisión cabe en UNA sentencia, que es lo que la hace atómica: nadie
   se puede colar entre "mirar si está libre" y "quedárselo".
     · Sin conflicto           -> inserta y GANA.
     · Conflicto, ya vencido   -> lo pisa y GANA.
     · Conflicto, aún vigente  -> el WHERE es falso, no devuelve fila, PIERDE.

   El CASE sobre `jsonb_typeof` no es adorno: si en esa clave quedara un valor
   sin `expira` o con algo que no es número, el cast reventaría o daría NULL, y
   NULL nunca es "< ahora" — el lote quedaría bloqueado PARA SIEMPRE por una
   fila corrupta. Tratando lo ilegible como vencido, el sistema se recupera solo.

   ⚠ ASIMETRÍA DELIBERADA CON EL TECHO DIARIO — no copiar el criterio de uno al
   otro. El techo protege DINERO y falla ABIERTO: si el contador no responde se
   deja pasar, porque negar el producto entero es peor que un sobrepaso pequeño.
   El reclamo protege INTEGRIDAD y falla CERRADO: si la base no responde NO se
   concede, porque conceder un reclamo que no se pudo escribir es exactamente lo
   que haría que dos pestañas se creyeran dueñas a la vez. Distinto bien
   protegido, distinta forma de fallar.
   ============================================================================ */
async function reclamar(clave, duenio, ttlMs) {
  const ahora = Date.now();
  const expira = ahora + ttlMs;
  const { rows } = await consultar(
    `INSERT INTO kv (k, v, updated_at) VALUES ($1, $2::jsonb, now())
     ON CONFLICT (k) DO UPDATE
        SET v = EXCLUDED.v, updated_at = now()
        WHERE (CASE WHEN jsonb_typeof(kv.v->'expira') = 'number'
                    THEN (kv.v->>'expira')::bigint
                    ELSE 0 END) < $3
     RETURNING v`,
    [clave, JSON.stringify({ duenio, expira, desde: ahora }), ahora]
  );
  if (rows.length) return { ganado: true, valor: rows[0].v };
  // Se perdió: se lee quién lo tiene para poder explicarlo en castellano.
  const actual = await consultar("SELECT v FROM kv WHERE k = $1", [clave]);
  return { ganado: false, valor: actual.rows.length ? actual.rows[0].v : null };
}

/* Renovar (latido). Solo lo consigue quien YA es el dueño: si otro se lo llevó
   porque este proceso se quedó dormido, el UPDATE no toca ninguna fila y el
   dueño se entera de que ya no lo es. */
async function renovar(clave, duenio, ttlMs) {
  const expira = Date.now() + ttlMs;
  const { rows } = await consultar(
    `UPDATE kv SET v = jsonb_set(v, '{expira}', to_jsonb($3::bigint)), updated_at = now()
      WHERE k = $1 AND v->>'duenio' = $2
      RETURNING v`,
    [clave, duenio, expira]
  );
  return { renovado: rows.length > 0, valor: rows.length ? rows[0].v : null };
}

/* Liberar al terminar, para no hacer esperar el TTL entero a la siguiente
   pestaña. Solo borra SU propio reclamo: si ya se lo llevó otro, no se lo quita. */
async function liberar(clave, duenio) {
  const { rows } = await consultar(
    `DELETE FROM kv WHERE k = $1 AND v->>'duenio' = $2 RETURNING k`,
    [clave, duenio]
  );
  return { liberado: rows.length > 0 };
}

/* ============================================================================
   INVENTARIO — ajuste ATÓMICO del stock (Fase 6).
   ----------------------------------------------------------------------------
   El stock cambia por incremento/decremento, NO reescribiendo el producto
   entero: dos ventas simultáneas se pisarían (mismo bug que `fusionar` resolvió
   para el aprendizaje). Todo cabe en UNA sentencia sobre SOLO el campo
   `cantidad` — el resto del producto queda intacto, nadie se cuela entre leer y
   escribir.

   GREATEST(0, …) en AMBAS operaciones: ni ajustar ni fijar pueden dejar una
   cantidad negativa. `RETURNING anterior/nuevo` deja al cliente avisar "solo
   quedaban N" cuando un decremento choca contra el 0.
   ============================================================================ */
/* ⚠ El `FOR UPDATE` NO es decorativo. Un CTE con `SELECT` normal usa el valor
   del snapshot al inicio del statement, y en READ COMMITTED dos decrementos
   simultáneos leerían ambos el MISMO valor viejo -> uno se pierde (el bug de
   lost-update que esto existe para evitar). Con `FOR UPDATE`, el segundo espera
   el lock del primero y, al soltarse, RELEE el valor ya actualizado, así que la
   aritmética se encadena y ninguna venta se pierde. Probado con dos decrementos
   en Promise.all contra Postgres real. */
async function ajustarInventario(clave, delta) {
  const { rows } = await consultar(
    `WITH prev AS (SELECT COALESCE((v->>'cantidad')::int, 0) AS q FROM kv WHERE k = $1 FOR UPDATE)
     UPDATE kv
        SET v = jsonb_set(v, '{cantidad}', to_jsonb(GREATEST(0, prev.q + $2::int))), updated_at = now()
       FROM prev
      WHERE kv.k = $1
     RETURNING prev.q AS anterior, (kv.v->>'cantidad')::int AS nuevo`,
    [clave, delta | 0]
  );
  return rows.length ? { ok: true, anterior: rows[0].anterior, nuevo: rows[0].nuevo } : { ok: false };
}

async function fijarInventario(clave, valor) {
  const { rows } = await consultar(
    `WITH prev AS (SELECT COALESCE((v->>'cantidad')::int, 0) AS q FROM kv WHERE k = $1 FOR UPDATE)
     UPDATE kv
        SET v = jsonb_set(v, '{cantidad}', to_jsonb(GREATEST(0, $2::int))), updated_at = now()
       FROM prev
      WHERE kv.k = $1
     RETURNING prev.q AS anterior, (kv.v->>'cantidad')::int AS nuevo`,
    [clave, valor | 0]
  );
  return rows.length ? { ok: true, anterior: rows[0].anterior, nuevo: rows[0].nuevo } : { ok: false };
}

/* Registro de consumo (solo-añadir). Nunca lanza: si falla, se pierde una
   medición, no la llamada del usuario. */
async function registrarUso(u) {
  try {
    await consultar(
      `INSERT INTO uso_ia (negocio, empresa, modo, modelo, escalado, entrada, salida, cache_lectura, cache_escritura)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [u.negocio, u.empresa || null, u.modo, u.modelo, !!u.escalado, u.entrada | 0, u.salida | 0, u.cacheLectura | 0, u.cacheEscritura | 0]
    );
  } catch (e) {
    console.warn("[INEDIT] No se pudo registrar el consumo:", e.message);
  }
}

/* ============================================================================
   CONTEO DEL DÍA — la base del techo diario.
   ----------------------------------------------------------------------------
   EL DÍA ES EL DE COLOMBIA, POR NOMBRE DE ZONA. Contar en UTC haría que la
   cuota se reiniciara a las 7 de la tarde hora local: nadie entendería por qué
   a media tarde "empieza un día nuevo". Y la zona se declara por NOMBRE
   (`America/Bogota`), nunca como un desplazamiento fijo de -5 h: hoy Colombia
   no tiene horario de verano, pero un `-5` escrito a mano seguiría pareciendo
   correcto y fallaría en silencio el día que eso cambie. Postgres resuelve el
   nombre en cada consulta con su base de zonas horarias.

   `ts` es TIMESTAMPTZ (un instante absoluto). Se pasa a hora local de Bogotá,
   se trunca al día, y se devuelve a instante absoluto para comparar con `ts`.

   POR QUÉ SE LEE LA COLUMNA `empresa` Y NO SE DEDUCE DEL NEGOCIO: cada fila
   guarda la empresa a la que se le cobró EN ESE MOMENTO, y no se reescribe
   nunca. Si un negocio cambia de empresa, su historial NO se arrastra. Es
   deliberado: reatribuir el pasado significaría que renombrar la empresa
   reinicia el techo, y un límite de gasto que se salta editando un campo de
   texto no es un límite. No "simplificar" esto uniendo con la lista de
   negocios: rompería justo esa propiedad.
   ============================================================================ */
const ZONA = "America/Bogota";

async function contarUsoHoy(empresa) {
  const { rows } = await consultar(
    `SELECT count(*)::int AS n
       FROM uso_ia
      WHERE empresa = $1
        AND ts >= (date_trunc('day', now() AT TIME ZONE $2) AT TIME ZONE $2)`,
    [empresa, ZONA]
  );
  return rows.length ? rows[0].n : 0;
}

module.exports = { pool, ensureDB, consultar, esTransitorio, fusionar, registrarUso, contarUsoHoy, ZONA, reclamar, renovar, liberar, ajustarInventario, fijarInventario };
