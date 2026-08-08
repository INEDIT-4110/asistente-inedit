/* ============================================================================
   PRECIO — la capa que traduce lo que escribe una persona a lo que espera el
   motor. Pura: sin React, sin red (como prevuelo.js, lote.js y producto.js).
   ----------------------------------------------------------------------------
   POR QUÉ EXISTE. `calculadora_margen.js` está probado y CONGELADO, y su `num()`
   hace `parseFloat(x.replace(",", "."))`. Medido ejecutándolo:

     "7.500"    -> 7,5          (el punto de MILES colombiano se lee decimal)
     "7,500"    -> 7,5
     "7.500,50" -> 7,5
     merma -5%  -> ACEPTADA, baja el costo
     flete -500 -> ACEPTADO, baja el costo
     margen -30%-> ACEPTADO, precio 6.865 para un costo de 7.500 (vender perdiendo)
     ivaVenta 19 (en vez de 0,19) -> precio 214.286 en vez de 12.750

   Ninguno de esos avisa. Un ferretero que teclea 7.500 recibe un precio
   perfectamente formateado y perfectamente equivocado: no hay error, hay un
   número creíble. Esa es la peor forma de fallar, y es la que esta capa cierra.

   El motor recibe fracciones limpias; aquí se traduce y se rechaza lo dudoso.
   ============================================================================ */

/* Qué campos son PORCENTAJE (se escriben 30 y valen 0,30) y cuáles NO.
   `rotacion` es veces al año: convertirla la volvería 0,12 y arruinaría el
   GMROI en silencio. Los umbrales de la escalera son pesos, no porcentajes. */
export const CAMPOS_PORCENTAJE = [
  "margenObjetivo", "objetivo", "ivaProveedor", "ivaVenta", "merma",
  "retefuente", "reteica", "gastosOperativos", "margenPiso", "margenOptimo",
  "toleranciaCierre", "descMinBase", "descMinAmpliado", "descUmbral",
];
export const CAMPOS_MONTO = ["costoSinIva", "fleteUnitario", "precioMercado", "limiteBajo", "limiteMedio"];
export const CAMPOS_CRUDOS = ["rotacion"];

const CIENTIFICA = /\d\s*[eE]\s*[+-]?\s*\d/;

/* ---------------------------------------------------------------------------
   MONTOS. Devuelve { ok, valor } o { ok:false, motivo }.
   Nunca adivina: si la cifra es ambigua, lo dice y explica QUÉ escribir.
--------------------------------------------------------------------------- */
export function parsearMonto(entrada) {
  if (entrada === null || entrada === undefined || entrada === "") return { ok: true, valor: 0, vacio: true };
  if (typeof entrada === "number") {
    if (!isFinite(entrada)) return { ok: false, motivo: "Ese valor no es un número válido." };
    return { ok: true, valor: entrada };
  }
  const bruto = String(entrada).trim();
  if (!bruto) return { ok: true, valor: 0, vacio: true };

  /* NOTACIÓN CIENTÍFICA: se rechaza, no se interpreta. Es la misma enfermedad
     que el estándar ya diagnosticó en los códigos de barras (7,71E+12) y llega
     por el mismo camino: la columna de costo de la plantilla. Hoy el motor la
     acepta sin chistar — "7,5E+06" da 7.500.000 —, así que un costo real de
     7.543.210 que Excel mostró abreviado entra perdiendo 43.210 EN SILENCIO.
     El problema no es convertirla: es que la cifra exacta ya no está ahí. */
  if (CIENTIFICA.test(bruto)) {
    return { ok: false, motivo: "El valor llegó en notación científica (" + bruto + ") y así no se puede saber la cifra exacta: Excel abrevia y se pierden los últimos dígitos. Ábrelo en Excel, dale formato de número sin decimales y vuelve a copiarlo." };
  }

  // Se quitan símbolo de moneda y espacios (incluido el fino de los miles).
  const limpio = bruto.replace(/[$\s  ]/g, "");
  if (!limpio) return { ok: true, valor: 0, vacio: true };
  if (!/^-?[\d.,]+$/.test(limpio)) return { ok: false, motivo: "«" + bruto + "» no parece una cifra. Escribe solo números, con punto de miles y coma decimal (ej. 7.500 o 7.500,50)." };

  const negativo = limpio.startsWith("-");
  const cuerpo = negativo ? limpio.slice(1) : limpio;
  const comas = (cuerpo.match(/,/g) || []).length;
  const puntos = (cuerpo.match(/\./g) || []).length;
  let valor;

  if (comas > 1) return { ok: false, motivo: "«" + bruto + "» tiene varias comas y no se sabe cuál es la decimal. Usa el punto para los miles y una sola coma para los decimales (ej. 1.234.567,89)." };

  if (comas === 1 && puntos >= 1) {
    // Formato colombiano completo: 7.500,50 -> puntos son miles, coma decimal.
    valor = Number(cuerpo.replace(/\./g, "").replace(",", "."));
  } else if (comas === 1) {
    const dec = cuerpo.split(",")[1];
    /* AQUÍ ESTÁ LA AMBIGÜEDAD REAL: "7,500". En Colombia la coma es decimal, así
       que serían siete con quinientas milésimas; pero quien viene de un teclado
       en inglés quiso decir siete mil quinientos. Tres decimales exactos es
       justamente el patrón del separador de miles anglosajón. NO SE ADIVINA. */
    if (dec && dec.length === 3) {
      return { ok: false, motivo: "¿«" + bruto + "» son " + cuerpo.replace(",", ".") + " (siete mil quinientos, con la coma de miles) o " + cuerpo.replace(",", " coma ") + "? Para que no haya duda: escribe el punto como separador de miles ($7.500) o pon los decimales completos con dos cifras (7,50)." };
    }
    valor = Number(cuerpo.replace(",", "."));
  } else if (puntos >= 1) {
    const ultimo = cuerpo.split(".").pop();
    const grupos = cuerpo.split(".");
    // 7.500 / 1.234.567 -> miles. 7500.50 -> decimal anglosajón (2 cifras).
    if (grupos.length > 2 || ultimo.length === 3) valor = Number(cuerpo.replace(/\./g, ""));
    else valor = Number(cuerpo);
  } else {
    valor = Number(cuerpo);
  }

  if (!isFinite(valor)) return { ok: false, motivo: "«" + bruto + "» no se pudo leer como cifra." };
  return { ok: true, valor: negativo ? -valor : valor };
}

/* ---------------------------------------------------------------------------
   PORCENTAJES. 30 -> 0,30 · "30%" -> 0,30 · 0,30 -> 0,30.
   La conversión ocurre EXACTAMENTE UNA VEZ: un valor que ya es fracción se
   deja como está. Convertir dos veces daría 0,003 y un precio apenas sobre el
   costo — el error simétrico al de no convertir.
--------------------------------------------------------------------------- */
export function parsearPorcentaje(entrada) {
  if (entrada === null || entrada === undefined || entrada === "") return { ok: true, valor: 0, vacio: true };
  const traiaSimbolo = typeof entrada === "string" && entrada.includes("%");
  const m = parsearMonto(typeof entrada === "string" ? entrada.replace("%", "") : entrada);
  if (!m.ok) return m;
  if (m.vacio) return m;
  const v = m.valor;
  /* Con el símbolo, siempre es porcentaje (30% -> 0,30, y también 0,5% -> 0,005).
     Sin símbolo, un valor dentro de [-1, 1] ya viene en fracción y NO se toca:
     es lo que llega de la configuración guardada y de la plantilla. */
  if (traiaSimbolo) return { ok: true, valor: v / 100 };
  if (v > -1 && v < 1) return { ok: true, valor: v };
  return { ok: true, valor: v / 100 };
}

/* ---------------------------------------------------------------------------
   NORMALIZAR: convierte un objeto de campos escritos por una persona al objeto
   que espera `cotizar`. IDEMPOTENTE: aplicarlo dos veces da lo mismo.
--------------------------------------------------------------------------- */
export function normalizarEntrada(campos) {
  const out = {}, errores = [];
  for (const [k, v] of Object.entries(campos || {})) {
    if (CAMPOS_CRUDOS.includes(k)) {
      const r = parsearMonto(v);
      if (!r.ok) errores.push({ campo: k, motivo: r.motivo }); else out[k] = r.valor;
    } else if (CAMPOS_PORCENTAJE.includes(k)) {
      const r = parsearPorcentaje(v);
      if (!r.ok) errores.push({ campo: k, motivo: r.motivo }); else out[k] = r.valor;
    } else if (CAMPOS_MONTO.includes(k)) {
      const r = parsearMonto(v);
      if (!r.ok) errores.push({ campo: k, motivo: r.motivo }); else out[k] = r.valor;
    } else {
      out[k] = v; // modo, responsableIva y demás pasan tal cual
    }
  }
  return { ok: errores.length === 0, valores: out, errores };
}

/* ---------------------------------------------------------------------------
   RANGOS. Se valida AQUÍ, no confiando en que el motor sea ruidoso.
   Medido: el motor acepta hoy flete −500 y margen −0,3 (precio por debajo del
   costo). Que el costo negativo sí dé error es suerte de cómo está escrito ese
   archivo, no una garantía de esta integración. Si alguien lo tocara por error,
   esta capa sigue en pie.
--------------------------------------------------------------------------- */
export function revisarRangos(e) {
  const malos = [];
  const n = (x) => (x === undefined || x === null || x === "" ? 0 : Number(x));
  if (n(e.costoSinIva) <= 0) malos.push("El costo del proveedor debe ser mayor que 0.");
  if (n(e.fleteUnitario) < 0) malos.push("El flete no puede ser negativo: restaría costo en vez de sumarlo.");
  if (n(e.merma) < 0) malos.push("La merma no puede ser negativa.");
  if (n(e.merma) >= 1) malos.push("La merma no puede ser 100% o más: no se puede costear algo que se pierde entero.");
  const objetivo = n(e.objetivo !== undefined ? e.objetivo : e.margenObjetivo);
  if (objetivo < 0) malos.push("El margen objetivo no puede ser negativo: sería vender por debajo del costo.");
  /* AUSENTE Y CERO SON INDISTINGUIBLES tras normalizar, y por eso hay que
     rechazar el cero. Medido antes de cerrarlo: un margen vacío pasaba como 0 y
     salía un precio (9.100 para un costo de 7.500) construido sobre un margen
     que NADIE pidió. En una lista de 300 filas sin margen serían 300 precios
     BLOQUEAR guardados junto a sus productos: ruido que entierra los problemas
     de verdad. Sin margen no hay precio; se dice y se sigue. */
  if (objetivo === 0) malos.push("Falta el margen objetivo. Escríbelo aquí o configúralo para la categoría en los parámetros del negocio: sin margen no se puede calcular un precio, y suponer uno sería inventarlo.");
  if (objetivo >= 1) malos.push("El margen objetivo no puede ser 100% o más.");

  /* Los márgenes de CONFIGURACIÓN. `objetivo` ya tenía techo desde la 4a, pero
     estos dos no se miraban nunca — y son los que el usuario teclea en el panel
     de parámetros. Medido lo que pasaba sin esta comprobación:
       · margenPiso 1,5  -> precioMinimo null, descuento 0, y como la decisión
         compara margenReal < piso, TODOS los productos salían BLOQUEAR.
       · margenOptimo -0,2 -> margenReal >= optimo siempre cierto, así que TODO
         salía ÓPTIMO, incluido lo que apenas roza el piso.
     Un veredicto siempre igual es la misma familia de «número creíble y falso»
     que motivó esta capa, solo que disfrazado de decisión. */
  const piso = e.margenPiso, optimo = e.margenOptimo;
  const dado = (v) => v !== undefined && v !== null && v !== "";
  if (dado(piso) && (n(piso) <= 0 || n(piso) >= 1)) {
    malos.push("El margen piso debe estar entre 0% y 100%: con " + (n(piso) * 100).toFixed(0) + "% todos los productos saldrían bloqueados, sin importar su precio.");
  }
  if (dado(optimo) && (n(optimo) <= 0 || n(optimo) >= 1)) {
    malos.push("El margen óptimo debe estar entre 0% y 100%: con " + (n(optimo) * 100).toFixed(0) + "% todos los productos saldrían marcados como óptimos, incluidos los que apenas pasan el piso.");
  }
  if (dado(piso) && dado(optimo) && n(piso) >= n(optimo)) {
    malos.push("El margen piso (" + (n(piso) * 100).toFixed(0) + "%) no puede ser mayor o igual que el óptimo (" + (n(optimo) * 100).toFixed(0) + "%): invertidos, la decisión deja de significar nada.");
  }
  for (const [campo, etiqueta] of [["ivaVenta", "IVA de venta"], ["ivaProveedor", "IVA del proveedor"], ["gastosOperativos", "porcentaje de gastos"], ["retefuente", "retefuente"], ["reteica", "reteica"]]) {
    const v = n(e[campo]);
    if (v < 0) malos.push("El " + etiqueta + " no puede ser negativo.");
    if (v > 1) malos.push("El " + etiqueta + " quedó en " + v + ": parece que se escribió sin convertir (19 en vez de 19%). Escríbelo con el símbolo % o como fracción.");
  }
  if (n(e.retefuente) + n(e.reteica) + objetivo >= 1) malos.push("El margen y las retenciones suman 100% o más: no hay precio posible.");
  if (n(e.rotacion) < 0) malos.push("La rotación no puede ser negativa.");
  return { ok: malos.length === 0, errores: malos };
}

/* Puerta única: normaliza, valida y solo entonces deja pasar al motor. */
export function prepararEntrada(campos) {
  const norm = normalizarEntrada(campos);
  if (!norm.ok) return { ok: false, errores: norm.errores.map((x) => x.motivo) };
  const rangos = revisarRangos(norm.valores);
  if (!rangos.ok) return { ok: false, errores: rangos.errores, valores: norm.valores };
  return { ok: true, valores: norm.valores };
}

/* ---------------------------------------------------------------------------
   CONFIGURACIÓN DE PRECIO POR NEGOCIO.

   ⚠ Es por NEGOCIO, no por empresa — a propósito, y apartándose del patrón de
   la Fase 2b-límites, donde el plan y el techo diario cuelgan de la EMPRESA.
   La razón: el plan es una relación comercial de la empresa, pero los gastos
   operativos, la merma y la rotación son de CADA LOCAL. Una ferretería y un
   punto de eléctricos del mismo dueño tienen arriendos, nóminas y rotaciones
   distintas; obligarlos a compartir un porcentaje de gastos daría precios
   equivocados en los dos. Queda dicho aquí para que nadie tenga que deducir la
   diferencia comparando las dos fases.
--------------------------------------------------------------------------- */
export function claveConfigPrecio(wsId) { return "config:precio:" + wsId; }

/* Sin datos NO se inventa nada de ninguna industria: se devuelve vacío y la
   interfaz pide lo que falte. El motor ya trae sus propios valores por defecto
   técnicos (IVA 19%, piso 25%) y esos sí son de país/genéricos, no de negocio. */
export function configVacia() {
  return { general: {}, categorias: {} };
}

/* Los parámetros que se le pasan a `cotizar` como segundo argumento. */
export function parametrosDeNegocio(config, categoria) {
  const c = config || configVacia();
  const g = c.general || {};
  const cat = (c.categorias || {})[String(categoria || "").toUpperCase()] || {};
  const out = {};
  const poner = (destino, valor) => { if (valor !== undefined && valor !== null && valor !== "") out[destino] = valor; };
  poner("responsableIva", g.responsableIva);
  poner("ivaVenta", g.ivaVenta);
  poner("retefuente", g.retefuente);
  poner("reteica", g.reteica);
  poner("gastosOperativos", g.gastosOperativos);
  poner("margenPiso", g.margenPiso);
  poner("margenOptimo", g.margenOptimo);
  poner("limiteBajo", g.limiteBajo);
  poner("limiteMedio", g.limiteMedio);
  poner("rotacion", cat.rotacion);
  return out;
}

/* La merma solo se pregunta si la categoría está marcada como perecedera
   (Parte 5 de la especificación): cero fricción en el resto. */
export function categoriaEsPerecedera(config, categoria) {
  const cat = ((config || {}).categorias || {})[String(categoria || "").toUpperCase()];
  return !!(cat && cat.perecedera);
}

/* ---------------------------------------------------------------------------
   EL PRECIO SE GUARDA EN SU PROPIA CLAVE, jamás dentro del JSON del producto.

   No es una preferencia de esquema: es aislamiento POR DISEÑO DE DATOS. Si el
   precio viviera dentro del producto, guardarlo obligaría a reescribir un
   producto que ya estaba bien, y un fallo a mitad podría dejarlo corrupto. En
   claves separadas, el peor caso es que falte el precio — el producto ni se
   toca. Es la misma clase de garantía que `lote.js` no importando storage:
   estructural, no una promesa.
--------------------------------------------------------------------------- */
export function clavePrecio(wsId, idProducto) { return "precio:" + wsId + ":" + idProducto; }
export const PREFIJO_PRECIOS = (wsId) => "precio:" + wsId + ":";

/* Guarda el precio con RESULTADO PROPIO. Quien llama ya guardó el producto: el
   producto y el precio son DOS HECHOS, y los dos se reportan ciertos. Nunca se
   devuelve algo que niegue la escritura que sí ocurrió. */
export async function guardarPrecio({ wsId, idProducto, ficha, escribir }) {
  const registro = {
    idProducto,
    precioFinal: ficha.precioFinal,
    costoEfectivo: ficha.costo && ficha.costo.costoEfectivo,
    margenBrutoReal: ficha.real && ficha.real.margenBrutoReal,
    margenNetoReal: ficha.real && ficha.real.margenNetoReal,
    decision: ficha.decision,
    precioMinimo: ficha.precios && ficha.precios.minimo,
    descuentoMax: ficha.descuento && ficha.descuento.rango && ficha.descuento.rango.max,
    calculadoEn: Date.now(),
  };
  try {
    await escribir(clavePrecio(wsId, idProducto), JSON.stringify(registro));
    return { guardado: true, registro, motivo: "" };
  } catch (e) {
    return { guardado: false, registro: null, motivo: "El precio no se pudo guardar (la base no respondió). El producto sí quedó guardado; puedes recalcular el precio desde el catálogo." };
  }
}

/* ---------------------------------------------------------------------------
   DE DÓNDE SALE EL MARGEN, en orden explícito y sin supuestos silenciosos:
     1) el dato de la fila / del formulario
     2) la categoría en config:precio:{negocio}
     3) NADA — y se dice por qué, no se calcula con un 30% inventado.
   Es el mismo principio de la 4a («no inventa el 30% de INEDIT») aplicado al
   lote, que es donde más caro sale suponer: 300 filas de una vez.
--------------------------------------------------------------------------- */
export const SIN_COSTO = "sin costo";
export const SIN_MARGEN = "sin margen";
export const CALCULADO = "calculado";
export const NO_GUARDADO = "no se pudo guardar";

export function resolverMargen(config, categoria, margenDeLaFila) {
  const dela = parsearPorcentaje(margenDeLaFila);
  if (dela.ok && !dela.vacio && dela.valor > 0) return { ok: true, valor: dela.valor, origen: "fila" };
  const cat = ((config || {}).categorias || {})[String(categoria || "").toUpperCase()] || {};
  const dcat = parsearPorcentaje(cat.margenObjetivo);
  if (dcat.ok && !dcat.vacio && dcat.valor > 0) return { ok: true, valor: dcat.valor, origen: "categoría" };
  return { ok: false, motivo: SIN_MARGEN };
}

/* ---------------------------------------------------------------------------
   ¿ESTO ES UNA PREGUNTA DE PRECIO? Determinista y gratis: se decide ANTES de
   gastar, como el pre-vuelo. Pagar una llamada para descubrir de qué hablaba el
   usuario es justo lo que esta tanda lleva cuatro fases evitando.

   Se exige una señal de PRECIO explícita. Un producto descrito normalmente
   ("panel LED de 18W luz fría") no la tiene y sigue por el flujo de siempre.
--------------------------------------------------------------------------- */
const SENALES_PRECIO = [
  "a cuanto vendo", "a cuánto vendo", "a cuanto lo vendo", "a cuánto lo vendo",
  "que precio", "qué precio", "precio de venta", "cuanto cobro", "cuánto cobro",
  "me costo", "me costó", "costo es", "cuanto vale", "cuánto vale",
  "margen de", "con margen", "al margen", "calcula el precio", "calcular el precio",
  "cuanto deberia cobrar", "cuánto debería cobrar", "precio para",
];

export function pareceConsultaDePrecio(texto) {
  const t = String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (const s of SENALES_PRECIO) {
    const limpia = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (t.includes(limpia)) return true;
  }
  /* Un signo de peso junto a una cifra también cuenta, pero SOLO si además hay
     un verbo de venta: "$7.500" suelto puede ser parte de la descripción de un
     producto (un cable de $7.500 el metro) y no una petición de precio. */
  if (/\$\s*[\d.,]+/.test(t) && /(vend|cobr|precio|margen)/.test(t)) return true;
  return false;
}

/* ----------------------------------------------------------------------------
   QUÉ ES CADA PARÁMETRO, EN LENGUAJE DE MOSTRADOR (punto D).

   Vive AQUÍ, junto a la definición de los campos, y no suelto en el JSX: así un
   campo nuevo sin explicación se ve en la revisión del código y no lo descubre
   el dueño en producción preguntándose qué le están pidiendo.

   Cada uno dice tres cosas, y las tres hacen falta: qué es, por qué importa, y
   —la que casi nunca se escribe— qué pasa si se deja mal.
---------------------------------------------------------------------------- */
export const EXPLICACIONES = {
  responsableIva: {
    que: "Si tu negocio le cobra IVA al cliente y lo declara.",
    porque: "Cambia por completo la cuenta: si eres responsable, el IVA que pagas al proveedor se descuenta; si no, es un costo más.",
    siFalta: "El precio saldría con un IVA que no cobras, o sin uno que sí debes cobrar.",
  },
  ivaVenta: {
    que: "El porcentaje de IVA que le sumas al cliente. En Colombia casi siempre 19%.",
    porque: "Es lo que separa el precio que ve el cliente del que te queda a ti.",
    siFalta: "Se usa el 19% del país. Cámbialo solo si vendes algo con tarifa distinta.",
  },
  retefuente: {
    que: "Lo que algunos clientes te retienen del pago y le entregan a la DIAN a tu nombre.",
    porque: "No es un costo, pero sí plata que no te entra hoy.",
    siFalta: "El margen se ve mejor de lo que es en las ventas donde te retienen.",
  },
  reteica: {
    que: "La retención del impuesto municipal de industria y comercio.",
    porque: "Igual que la anterior: sale de lo que te pagan.",
    siFalta: "Lo mismo: el margen real es menor de lo que muestra.",
  },
  gastosOperativos: {
    que: "Lo que cuesta tener la tienda abierta —arriendo, servicios, sueldos— como porcentaje de lo que vendes.",
    porque: "Sin esto, un precio parece que deja ganancia y en realidad no alcanza a pagar el local.",
    siFalta: "Si lo dejas en cero, el asistente calculará márgenes que no existen.",
  },
  margenPiso: {
    que: "Por debajo de este margen no vendes, aunque el cliente insista.",
    porque: "Es el número que te protege en una negociación: hasta aquí puedes bajar y ni un peso más.",
    siFalta: "El asistente no podrá decirte cuándo un descuento te está costando plata.",
  },
  margenOptimo: {
    que: "El margen al que aspiras en condiciones normales.",
    porque: "Es el punto de partida del cálculo; el piso es el límite, esto es la meta.",
    siFalta: "Cada producto se calculará con el margen que le pongas a mano, uno por uno.",
  },
  limiteBajo: {
    que: "Hasta qué precio consideras que un producto es «barato» para tu negocio.",
    porque: "En lo barato el cliente compara centavos; en lo caro compara calidad. La estrategia de precio no es la misma.",
    siFalta: "El asistente tratará igual un tornillo de $200 y un tanque de $400.000.",
  },
  limiteMedio: {
    que: "Dónde termina el rango medio y empieza lo caro.",
    porque: "Lo mismo: marca el otro borde.",
    siFalta: "Igual que el anterior.",
  },
  rotacion: {
    que: "Cuántas veces al año vendes todo lo que tienes de ese producto.",
    porque: "Algo que rota una vez al año necesita más margen que algo que rota doce: la plata está quieta más tiempo.",
    siFalta: "Se calculará sin tener en cuenta cuánto tiempo llevas el producto encima.",
  },
  merma: {
    que: "Cuánto se te daña, vence o se rompe, en porcentaje.",
    porque: "Lo que se pierde lo tiene que pagar lo que sí se vende.",
    siFalta: "Solo se pregunta en categorías marcadas como perecederas; en el resto no aplica.",
  },
  perecedera: {
    que: "Si los productos de esa categoría se dañan o vencen.",
    porque: "Es lo que hace que el asistente pregunte por la merma solo donde tiene sentido.",
    siFalta: "No se te preguntará por merma en esa categoría.",
  },
  fleteUnitario: {
    que: "Lo que cuesta traer UNA unidad hasta tu bodega.",
    porque: "Es costo del producto tanto como lo que pagaste por él.",
    siFalta: "El costo real será mayor que el que estás usando para calcular.",
  },
  costoSinIva: {
    que: "Lo que te cobró el proveedor, antes de IVA.",
    porque: "Es el punto de partida de todo el cálculo.",
    siFalta: "Sin esto no hay nada que calcular.",
  },
  precioMercado: {
    que: "A cuánto lo vende la competencia, si lo sabes.",
    porque: "Sirve para contrastar: el asistente te dice si tu precio quedó muy por encima o por debajo.",
    siFalta: "Es opcional; sin él, el cálculo sigue funcionando.",
  },
  margenObjetivo: {
    que: "El margen que quieres sacarle a ESTE producto.",
    porque: "Es el que manda sobre el general: sirve para lo que se vende distinto al resto.",
    siFalta: "Se usa el de la categoría, y si no lo hay, el general del negocio.",
  },
  objetivo: {
    que: "Lo mismo que el margen objetivo, tal como se escribe en la calculadora.",
    porque: "Es el número desde el que se construye el precio.",
    siFalta: "Sin margen no hay precio: el asistente lo dirá en vez de inventarse uno.",
  },
  ivaProveedor: {
    que: "El IVA que te cobró el proveedor en su factura.",
    porque: "Si eres responsable de IVA lo descuentas; si no, es un costo más del producto.",
    siFalta: "Se asume la tarifa general. Cámbialo si tu proveedor te factura otra.",
  },
  toleranciaCierre: {
    que: "Cuánto puedes bajarte del precio para cerrar una venta en el momento.",
    porque: "Es el margen de maniobra del que atiende, sin tener que preguntar.",
    siFalta: "El asistente no podrá decirte hasta dónde negociar sin consultar.",
  },
  descMinBase: {
    que: "El descuento normal que das cuando alguien pide rebaja.",
    porque: "Tener un número fijo evita que cada quien invente el suyo.",
    siFalta: "No se calculará un rango de descuento sugerido.",
  },
  descMinAmpliado: {
    que: "El descuento máximo, el que das a un cliente grande o a un pedido grande.",
    porque: "Es el límite antes de tocar el margen piso.",
    siFalta: "Igual: sin rango sugerido de descuento.",
  },
  descUmbral: {
    que: "Desde qué monto de compra se justifica el descuento ampliado.",
    porque: "Separa al que lleva uno del que lleva veinte.",
    siFalta: "El descuento ampliado se ofrecería igual para cualquier tamaño de venta.",
  },
};

export function explicacion(campo) { return EXPLICACIONES[campo] || null; }
