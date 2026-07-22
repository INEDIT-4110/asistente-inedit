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
  if (objetivo >= 1) malos.push("El margen objetivo no puede ser 100% o más.");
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
