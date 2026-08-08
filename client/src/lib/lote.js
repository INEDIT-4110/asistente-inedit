import { claveComparacion, RE_DIACRITICOS } from "./prevuelo.js";

/* ============================================================================
   LOTE RESISTENTE — lógica pura: qué falta, cómo se agrupa, qué se reporta.
   ----------------------------------------------------------------------------
   Sin React y sin red, igual que `prevuelo.js`, para poder probarlo entero sin
   gastar un solo token. Todo lo que toca la base o el reloj vive en App.jsx.
   ============================================================================ */

export const TTL_RECLAMO_MS = 90000;   // vida de un reclamo sin renovar
export const LATIDO_MS = 30000;        // se renueva 3 veces antes de vencer:
                                       // un tropiezo de red no le quita el lote
                                       // a quien sigue trabajando.
export const FALLOS_SEGUIDOS_TOPE = 5; // umbral del cortacircuitos

export function claveEstado(wsId) { return "lote:" + wsId + ":estado"; }
export function claveReclamo(wsId) { return "lote:" + wsId + ":reclamo"; }
/* Fase 6.5: la lista cruda (texto + Excel) ANTES de procesar, persistida para
   que sobreviva a una recarga. Antes vivía solo en memoria de React y se perdía
   con la pestaña. Se limpia cuando el proceso toma posesión de la lista. */
export function claveBorrador(wsId) { return "lote:" + wsId + ":borrador"; }

/* ----------------------------------------------------------------------------
   LO QUE SEGUÍA ESPERANDO NO PUEDE MORIR AL EMPEZAR OTRA TANDA.
   La resolución masiva funciona así: se responde UN grupo, sus líneas se
   reenvían y se pulsa «Procesar con la IA». Eso creaba un estado NUEVO y
   limpio, así que las pendientes de los OTROS grupos —y las categorías que la
   compuerta estaba reteniendo— desaparecían del estado persistido.

   Medido con dato real, y no es un caso raro: es el flujo normal. Con 320
   grupos, resolver el primero borraba los otros 319; las 45 categorías por
   aprobar pasaron a «(ninguna)» y los 97 productos que retenían quedaban sin
   forma de llegar al catálogo — nunca se habían guardado. Es «mover no puede
   perder» roto en el sitio más caro: sobre trabajo YA PAGADO a la IA.

   `arrastradas` son las pendientes que NO viajan en esta tanda. Se conservan
   con su índice original marcado como ajeno (`deOtraTanda`) para que el cuadre
   siga cuadrando: no cuentan como líneas de esta lista, pero tampoco se
   evaporan.
---------------------------------------------------------------------------- */
export function pendientesQueSiguenVivas(estadoPrevio, lineasNuevas) {
  /* La resolución masiva reenvía «línea — respuesta», así que la línea nueva NO
     es igual a la pendiente: la lleva dentro. Se compara contra el tramo
     anterior al guion, que es lo que `resolverGrupo` conserva intacto. */
  const enviadas = new Set();
  for (const l of (lineasNuevas || [])) {
    const t = String(l || "");
    enviadas.add(claveComparacion(t));
    /* TODOS los cortes, no solo el primero. Una línea puede haber pasado por
       varias rondas y llevar ya una respuesta pegada: «ACOPLE LARGO — material
       PVC» reenviada con la medida se convierte en «ACOPLE LARGO — material PVC
       — medida 1/2"». Cortando solo en el PRIMER guion se comparaba contra
       «ACOPLE LARGO», que no es la pendiente, así que la vieja se arrastraba
       ADEMÁS de reprocesarse y el mismo producto quedaba dos veces en la cola.
       Medido: 38 de 102 líneas reenviadas se duplicaron así. */
    let desde = 0, corte;
    while ((corte = t.indexOf(" — ", desde)) > 0) {
      enviadas.add(claveComparacion(t.slice(0, corte)));
      desde = corte + 3;
    }
  }
  return ((estadoPrevio && estadoPrevio.pendientes) || []).filter((p) => {
    const k = claveComparacion(p && p.linea);
    /* Una pendiente cuya línea SÍ va en esta tanda se resuelve aquí: no se
       arrastra, porque volvería duplicada. */
    return k && !enviadas.has(k);
  }).map((p) => ({ ...p, deOtraTanda: true }));
}

/* Estado inicial de un lote que empieza. `hechas` guarda ÍNDICES de la lista
   original: así se sabe exactamente qué falta aunque el orden se conserve. */
export function estadoNuevo(lineas, excluidas) {
  return {
    id: "lote_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8),
    creado: Date.now(),
    lineas: lineas.slice(),
    hechas: [],       // guardadas con éxito (el producto está en la base)
    pendientes: [],   // { i, linea, pregunta, opciones, resp } — ya pagadas
    errores: [],      // { i, linea, motivo }
    guardados: [],    // { i, linea, nombre, referencia, avisos }
    /* Las que el PRE-VUELO dejó fuera. NO entran a `lineas` (no se procesan, no
       se pagan), pero se REGISTRAN para que aparezcan en el reporte con su
       motivo. Antes se filtraban antes de llegar aquí y el reporte no las
       mencionaba: una línea de la lista podía no salir en ningún sitio del
       archivo descargado, que es justo lo que "nada se descarta en silencio"
       prohíbe. */
    excluidas: (excluidas || []).slice(),   // { linea, motivo }
  };
}

/* Qué queda por procesar al retomar.

   REGLA DE ORO (nace del bug de la Fase 2b-límites): una línea está HECHA
   cuando su producto se escribió, punto. Lo que pase después —el aprendizaje,
   el guardado del progreso, el latido— no puede devolverla a la cola: eso
   sería pagar dos veces por el fallo de algo secundario.

   Las PENDIENTES tampoco vuelven: ya se pagó la llamada y la pregunta está
   guardada; se resuelven, no se reprocesan. Los ERRORES sí pueden reintentarse,
   pero solo si el usuario lo pide (`incluirErrores`): un 503 pasajero merece
   otra oportunidad, un producto mal descrito no. */
export function indicesPorProcesar(estado, incluirErrores = false) {
  const fuera = new Set([
    ...(estado.hechas || []),
    /* SOLO las pendientes de ESTA tanda. Las arrastradas conservan el índice que
       tenían en la lista anterior, y ese número no significa nada aquí: contarlo
       marca como «ya pendiente» una línea nueva que comparte número por
       casualidad, y esa línea NO se procesa y nadie lo dice.
       Medido: una lista de 101 líneas con 458 pendientes arrastradas se quedó en
       40 a procesar — 61 saltadas en silencio. Es el bug que introdujo el propio
       arrastre, y es el mismo pecado que vino a corregir. */
    ...((estado.pendientes || []).filter((p) => !p.deOtraTanda).map((p) => p.i)),
  ]);
  if (!incluirErrores) for (const e of (estado.errores || [])) fuera.add(e.i);
  const out = [];
  for (let i = 0; i < (estado.lineas || []).length; i++) if (!fuera.has(i)) out.push(i);
  return out;
}

export function estaInacabado(estado) {
  if (!estado || !Array.isArray(estado.lineas) || !estado.lineas.length) return false;
  return indicesPorProcesar(estado, false).length > 0;
}

/* Tope POR TANDA (Fase 6.5): de los índices que faltan, cuántos se procesan en
   ESTA corrida. El resto NO se pierde — sigue en `estado.lineas` como "por
   procesar", retomable con `indicesPorProcesar`/`retomarLote`.

   Reemplaza al viejo `lineas.slice(0, LIM)` de procesarLote, que TRUNCABA la
   lista guardada: lo que pasaba del tope se evaporaba con solo un aviso
   pasajero (el bug que se comió ~280 productos). Ahora el tope pacea el
   procesamiento; nunca descarta datos. Con tope <= 0 o no numérico no capa. */
export function proximaTanda(indices, tope) {
  const lista = Array.isArray(indices) ? indices : [];
  const t = Number(tope);
  if (!Number.isFinite(t) || t <= 0) return lista.slice();
  return lista.slice(0, t);
}

/* Resumen para la pregunta de retomar. Nunca se retoma solo: reanudar algo que
   gasta dinero sin permiso es peor que no reanudarlo. */
export function resumenParaRetomar(estado) {
  const p = pendientesPartidas(estado);
  return {
    total: (estado.lineas || []).length,
    guardadas: (estado.hechas || []).length,
    /* SOLO las de esta tanda. Antes se contaban todas —incluidas las heredadas
       de tandas anteriores— contra un total que solo cuenta las líneas de ESTA,
       así que el número salía mayor que lo que el dueño había subido. Medido:
       26 líneas subidas, 36 reportadas; y en el estado real de producción,
       6 líneas con 25 pendientes acumuladas. */
    pendientes: p.deEstaTanda.length,
    heredadas: p.deOtrasTandas.length,
    errores: (estado.errores || []).length,
    faltan: indicesPorProcesar(estado, false).length,
    creado: estado.creado || null,
  };
}

/* Las pendientes son de dos clases y contarlas juntas es lo que descuadraba el
   reporte. Las heredadas NO son trabajo de esta tanda: son trabajo YA PAGADO de
   una anterior que se conserva para no perderlo (ver `pendientesQueSiguenVivas`).
   Se muestran, pero aparte. */
export function pendientesPartidas(estado) {
  const todas = (estado && estado.pendientes) || [];
  return {
    deEstaTanda: todas.filter((p) => p && !p.deOtraTanda),
    deOtrasTandas: todas.filter((p) => p && p.deOtraTanda),
  };
}


/* ----------------------------------------------------------------------------
   AGRUPAR PENDIENTES — por SEÑAL ESTRUCTURADA, no por el texto de la pregunta.
   ----------------------------------------------------------------------------
   Agrupar por texto NO funciona, y está medido: en el examen del catálogo real
   de Ferretería, 35 pendientes dieron 35 grupos distintos porque el modelo
   personaliza cada pregunta («Veo que es lija #100…», «Entendido: LIJA #150…»).
   Agrupar por el conjunto de OPCIONES tampoco: seis lijas recibieron seis juegos
   de opciones distintos para la misma decisión. La resolución masiva quedaba
   inerte justo donde hace falta —en volumen—: 728 líneas habrían significado
   ~550 preguntas de una en una.

   La clave es `categoría + dimensionFaltante`, las DOS juntas:
   · `dimensionFaltante` es vocabulario CERRADO que declara el modelo (lo exige
     RULE_BASE), así que es estable aunque la prosa cambie.
   · La CATEGORÍA no se puede omitir: "falta el material" de una lija y "falta el
     material" de una tubería son preguntas distintas, y una respuesta común las
     estropearía.

   Sin `dimensionFaltante` (respuesta vieja, o un modelo que no lo declaró) se cae
   al texto: peor agrupación, pero la pendiente NUNCA se pierde.
---------------------------------------------------------------------------- */
/* ----------------------------------------------------------------------------
   EL VOCABULARIO CERRADO HAY QUE CERRARLO DE VERDAD.
   RULE_BASE se lo EXIGE al modelo, pero el cliente guardaba tal cual lo que
   viniera. Medido en las 728 de Ferretería: de 699 pendientes, 1 declaró
   `diferenciador` (la etiqueta a medias) y 10 no declararon nada. Esas 11 caían
   al agrupamiento por texto, que es justo el que no agrupa: cada una quedaba
   sola. Una instrucción en el prompt es una petición, no una garantía; la
   garantía se pone aquí.

   Las dos primeras las declara el MODELO; las dos últimas las pone la app al
   retener un producto, y se aceptan igual para que pasen sin tropiezo.
---------------------------------------------------------------------------- */
export const DIMENSIONES = [
  "material", "medida", "acabado", "uso", "marca", "diferenciador_nombre_repetido",
  "categoria_nueva_propuesta", "categoria_gemela",
];

export function dimensionNormalizada(valor) {
  const s = String(valor || "").normalize("NFD")
    .replace(RE_DIACRITICOS, "")
    .toLowerCase().trim()
    .replace(/[\s-]+/g, "_");
  if (!s) return "";
  if (DIMENSIONES.includes(s)) return s;
  /* Se admite la etiqueta a medias SOLO si no hay ambigüedad: `diferenciador`
     apunta a una sola del vocabulario, así que se completa. Si un prefijo
     encajara en dos (`categoria`), no se adivina: se devuelve "" y la pendiente
     se agrupa por texto como hasta ahora — peor agrupación, nunca un grupo
     equivocado, que mezclaría respuestas de dos preguntas distintas. */
  const candidatas = DIMENSIONES.filter((d) => d.startsWith(s));
  return candidatas.length === 1 ? candidatas[0] : "";
}

export function claveDeAgrupacion(p) {
  const dim = claveComparacion(dimensionNormalizada(p && p.dimensionFaltante));
  const cat = claveComparacion((p && p.categoria) || "");
  if (dim) return "D:" + cat + "|" + dim;
  return "T:" + claveComparacion(p && p.pregunta);
}

export function agruparPendientes(pendientes) {
  const mapa = new Map();
  for (const p of (pendientes || [])) {
    const k = claveDeAgrupacion(p);
    if (!mapa.has(k)) mapa.set(k, { clave: k, pregunta: p.pregunta, opciones: p.opciones || [],
      dimension: p.dimensionFaltante || "", categoria: p.categoria || "", items: [] });
    mapa.get(k).items.push(p);
  }
  return [...mapa.values()].sort((a, b) => b.items.length - a.items.length);
}

/* Mensaje del cortacircuitos. Los cinco datos son obligatorios, del mismo modo
   que el 429 del techo dice plan, techo y usadas: sin ellos el usuario lee
   "algo falló" y vuelve a lanzar el lote entero — el gasto que esto evita. */
export function mensajeCortacircuitos({ seguidos, tope, ultimoMotivo, guardados, faltan }) {
  return "Se detuvo el lote: " + seguidos + " líneas seguidas fallaron (el límite son " + tope + ")."
    + " Último fallo: " + (ultimoMotivo || "sin detalle") + "."
    + " Se guardaron " + guardados + " y quedan " + faltan + " sin procesar."
    + " El progreso está guardado: puedes retomarlo cuando se resuelva el problema.";
}

/* ----------------------------------------------------------------------------
   REPORTE DESCARGABLE
   ----------------------------------------------------------------------------
   Se arma SOLO con lo que se le pasa —el estado en memoria del negocio activo—
   y no lee nada por su cuenta: ni almacenamiento, ni otros negocios, ni nada
   persistido que pudiera arrastrar restos de un negocio visitado antes en la
   misma sesión. Al ser una función pura, esa garantía es estructural y no una
   promesa: no tiene forma de acceder a otra cosa.

   Los motivos que salen aquí son cadenas escritas por la aplicación, nunca el
   `message` de una excepción: un error crudo puede traer rutas del servidor o
   trozos de la cadena de conexión.
---------------------------------------------------------------------------- */
export const HOJAS_REPORTE = ["GUARDADOS", "PENDIENTES", "ERRORES", "EXCLUIDAS", "CUADRE"];

/* CUADRE — el requisito de aceptación hecho número: toda línea de la lista está
   en exactamente una de las categorías, y la suma tiene que dar el total. Sin
   esto hay que sumar cuatro hojas a mano para saber si se perdió algo. */
export function cuadreDelReporte(estado) {
  const total = (estado.lineas || []).length + (estado.excluidas || []).length;
  const guardados = (estado.guardados || []).length;
  const pendientes = (estado.pendientes || []).length;
  const errores = (estado.errores || []).length;
  const excluidas = (estado.excluidas || []).length;
  const porProcesar = indicesPorProcesar(estado, false).length;
  const contabilizadas = guardados + pendientes + errores + excluidas + porProcesar;
  return { total, guardados, pendientes, errores, excluidas, porProcesar, contabilizadas, cuadra: contabilizadas === total };
}

export function hojasDelReporte(estado) {
  return [
    {
      /* PRECIO y ESTADO_PRECIO se añaden aquí, y no en una consulta aparte,
         porque este reporte existe para revisar el lote DE UN VISTAZO: obligar
         a cruzarlo con otra fuente lo haría inútil para lo que se creó.
         ESTADO_PRECIO dice por qué falta cuando falta — «sin margen» y «sin
         costo» no son lo mismo, y ninguno es un fallo del producto. */
      nombre: "GUARDADOS",
      header: ["LINEA", "NOMBRE", "REFERENCIA", "AVISOS_DE_FORMATO", "PRECIO", "ESTADO_PRECIO",
        "CATEGORIA_NUEVA", "FAMILIA_NUEVA", "CATEGORIA_DEL_ARCHIVO", "RECLASIFICADO_A", "RECLASIFICACION",
        "PROCEDENCIA_DE_DATOS"],
      filas: (estado.guardados || []).map((g) => ({
        LINEA: g.linea || "", NOMBRE: g.nombre || "", REFERENCIA: g.referencia || "",
        AVISOS_DE_FORMATO: g.avisos || 0,
        PRECIO: g.precio !== undefined && g.precio !== null ? g.precio : "",
        ESTADO_PRECIO: g.estadoPrecio || "",
        // Marcas de la IA: qué productos propusieron clasificación nueva.
        CATEGORIA_NUEVA: g.categoriaNueva ? "sí" : "",
        FAMILIA_NUEVA: g.familiaNueva ? "sí" : "",
        /* RECLASIFICACIONES. Marcar solo lo "nuevo" dejaba muda la decisión de
           MOVER un producto lejos de la categoría que traía el archivo. Estas
           tres columnas la hacen revisable: qué proponía el archivo, dónde acabó,
           y si el destino ya existía (reutilizar) o se creó. */
        CATEGORIA_DEL_ARCHIVO: g.categoriaPropuesta || "",
        RECLASIFICADO_A: g.categoriaPropuesta ? (g.categoriaFinal || "") : "",
        RECLASIFICACION: g.reclasificada || "",
        /* DE DONDE SALIO CADA DATO. Un atributo completado buscandolo fuera no
           puede confundirse con uno que venia en el archivo: la fuente de fuera
           se equivoca de vez en cuando, y sin esta columna nadie sabria cual
           volver a mirar. Vacio = todo vino del archivo o del dueno. */
        PROCEDENCIA_DE_DATOS: g.procedencia || "",
      })),
    },
    {
      nombre: "PENDIENTES",
      header: ["LINEA", "PREGUNTA"],
      filas: (estado.pendientes || []).map((p) => ({ LINEA: p.linea || "", PREGUNTA: p.pregunta || "" })),
    },
    {
      nombre: "ERRORES",
      header: ["LINEA", "MOTIVO"],
      filas: (estado.errores || []).map((e) => ({ LINEA: e.linea || "", MOTIVO: e.motivo || "" })),
    },
    {
      /* Las que no se procesaron por decisión del pre-vuelo. Aparecen SIEMPRE,
         aunque no se haya gastado un token en ellas: que una línea no llegue a
         la IA no es razón para que desaparezca del reporte. */
      nombre: "EXCLUIDAS",
      header: ["LINEA", "MOTIVO"],
      filas: (estado.excluidas || []).map((e) => ({ LINEA: e.linea || "", MOTIVO: e.motivo || "" })),
    },
    {
      nombre: "CUADRE",
      header: ["CONCEPTO", "LINEAS"],
      filas: (() => {
        const c = cuadreDelReporte(estado);
        return [
          { CONCEPTO: "Guardados", LINEAS: c.guardados },
          { CONCEPTO: "Pendientes (preguntas por resolver)", LINEAS: c.pendientes },
          { CONCEPTO: "Errores", LINEAS: c.errores },
          { CONCEPTO: "Excluidas por el pre-vuelo", LINEAS: c.excluidas },
          { CONCEPTO: "Por procesar (quedan para retomar)", LINEAS: c.porProcesar },
          { CONCEPTO: "TOTAL CONTABILIZADO", LINEAS: c.contabilizadas },
          { CONCEPTO: "TOTAL DE LA LISTA", LINEAS: c.total },
          { CONCEPTO: c.cuadra ? "CUADRA: ninguna línea se perdió" : "NO CUADRA: revisar", LINEAS: c.cuadra ? "SI" : "NO" },
        ];
      })(),
    },
  ];
}

/* ----------------------------------------------------------------------------
   LOS DATOS DEL ARCHIVO SOBREVIVEN A LA RONDA DE PREGUNTAS.

   Resolver un grupo reenvía «línea — respuesta» como TEXTO a la siguiente
   pasada, y ahí `datosFila` —precio, cantidad, categoría, costo, que venían en
   columnas del Excel— se reconstruye desde ese texto. El texto no tiene
   columnas, así que se perdían: el dueño ponía el precio en su archivo, el
   asistente preguntaba el material, y al responder el precio ya no estaba.

   Aquí se lleva el dato POR LÍNEA, no por posición: la posición cambia en cada
   ronda —solo se reenvía un grupo—, y ese fue justo el error. La línea
   reenviada conserva el texto original como prefijo, así que se reconoce.
---------------------------------------------------------------------------- */
export function datosPorLineaReenviada(grupo, datosFilaPrevio, texto) {
  const out = {};
  const datos = datosFilaPrevio || [];
  for (const p of ((grupo && grupo.items) || [])) {
    const d = datos[p && p.i];
    if (!d) continue;
    out[claveComparacion(String(p.linea) + " — " + String(texto || "").trim())] = d;
  }
  return out;
}

/* Recompone `datosFila` para una tanda nueva: por cada línea, si trae datos
   heredados de una ronda anterior, se usan; si no, los que traiga el archivo.
   Lo heredado NO pisa lo del archivo cuando el archivo tiene el dato: si el
   dueño acaba de subir un precio nuevo, manda el nuevo. */
export function datosFilaConHerencia(lineas, datosDelArchivo, heredados) {
  const h = heredados || {};
  return (lineas || []).map((l, i) => {
    const propio = (datosDelArchivo || [])[i] || null;
    const viejo = h[claveComparacion(String(l || ""))] || null;
    if (!viejo) return propio;
    if (!propio) return viejo;
    /* Campo a campo: el del archivo gana si tiene algo; si está vacío, se
       rescata el heredado. Una celda vacía nunca borra un dato que ya existía
       —la misma regla que el upsert—. */
    const out = { ...viejo };
    for (const k of Object.keys(propio)) {
      const v = propio[k];
      if (v !== undefined && v !== null && String(v).trim() !== "") out[k] = v;
    }
    return out;
  });
}
