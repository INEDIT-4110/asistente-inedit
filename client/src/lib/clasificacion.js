/* ============================================================================
   CLASIFICACIÓN — red de auditoría de higiene de clasificación.
   ----------------------------------------------------------------------------
   Puro: sin React ni red (como prevuelo/lote/producto/precio). Se prueba entero
   sin gastar un token, y por eso estrena batería propia committeada
   (test_clasificacion.js), no un arnés de scratchpad.

   POR QUÉ VIVE APARTE de auditarCatalogo. Esa función existe en DOS sitios: el
   congelado (validador_v6.js) y una copia inline en App.jsx, sin test de
   paridad que ejercite su comportamiento. Meter señales nuevas dentro forzaría
   tocar el congelado o divergir la copia en silencio. Aquí la higiene de
   CLASIFICACIÓN (esta) queda separada de la higiene de FORMATO (aquella), y
   ejecutarAuditoria fusiona ambas.

   Lo que caza el bug real (BROCHA en dos familias) NO es «pocos productos» ni
   «recientes»: es el CONCEPTO BASE — mismo producto base en categorías
   distintas. «Recientes» se omitió: el catálogo no guarda cuándo se creó una
   categoría (ver el registro de la fase).
   ============================================================================ */

/* Categorías que NO clasifican: genéricas o de material. Cuando un cruce toca
   una de estas, la confianza es ALTA (casi seguro mal archivado). Cuando ambas
   categorías parecen tipos de producto legítimos (LÁMPARAS LED vs SOLARES), es
   REVISAR — la señal dispara igual, pero el humano decide. */
const CATEGORIAS_GENERICAS = new Set([
  "ELECTRICOS", "ELECTRONICA", "FERRETERIA", "VARIOS", "OTROS", "GENERAL", "NAVIDAD",
  "EMT", "PVC", "COBRE", "GALVANIZADO", "PLASTICO", "ALUMINIO", "COPPERWELD", "TERMOENCOGIBLE",
]);

const STOPWORDS = new Set(["DE", "DEL", "LA", "EL", "LOS", "LAS", "CON", "PARA", "Y", "EN", "A", "X", "POR"]);

function normaliza(s) {
  return String(s || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/* Concepto base = las 2 primeras palabras significativas, sin medidas ni
   números. 2 y no 3 a propósito: con 3, «BROCHA SINTÉTICA GOYA 1"» y «BROCHA
   SINTÉTICA 1/2"» dejarían de colapsar (GOYA vs nada) y el bug BROCHA se
   escaparía. A cambio sobre-agrupa algún caso (SOLAR vs no-solar) — por eso la
   señal es advisory, no un veredicto. */
export function conceptoBase(nombre) {
  const limpio = normaliza(nombre)
    .replace(/[0-9]+\/[0-9]+|[0-9]+["'A-ZÑ]*/g, " ") // fracciones y número+unidad (18W, 6500K, 1/2")
    .replace(/[^A-ZÑ ]/g, " ");
  const toks = limpio.split(/\s+/).filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  return toks.slice(0, 2).join(" ");
}

function categoriaDe(p) { return String((p && p.categoria) || "").trim(); }
function esGenerica(cat) { return CATEGORIAS_GENERICAS.has(normaliza(cat)); }

/* Mismo concepto base en ≥2 categorías. Un hallazgo por producto en las
   categorías MINORITARIAS (candidatos a mover a la mayoritaria o a confirmar
   que son distintos). Confianza ALTA cuando la categoría del producto es
   genérica/material. */
export function duplicadoEntreCategorias(catalogo) {
  const porBase = new Map();
  for (const p of catalogo || []) {
    const base = conceptoBase(p.nombre);
    if (base.split(" ").length < 2) continue; // un solo token no es un concepto fiable
    const cat = categoriaDe(p);
    if (!cat) continue;
    if (!porBase.has(base)) porBase.set(base, new Map());
    const cats = porBase.get(base);
    if (!cats.has(cat)) cats.set(cat, []);
    cats.get(cat).push(p);
  }
  const altas = [], revisar = [];
  for (const [base, cats] of porBase) {
    if (cats.size < 2) continue;
    /* Categoría mayoritaria (más productos) = destino probable. En EMPATE, la
       genérica/material NUNCA es el destino: si no se desempatara así, un cruce
       1-1 entre «PANELES LED» y «ELÉCTRICOS» podía elegir ELÉCTRICOS como
       destino y señalar el producto BIEN archivado como el sospechoso — al
       revés. Se prefiere siempre la categoría que sí clasifica. */
    const ordenadas = [...cats.entries()].sort((a, b) =>
      (b[1].length - a[1].length) || (esGenerica(a[0]) - esGenerica(b[0])));
    const mayor = ordenadas[0][0];
    for (const [cat, prods] of ordenadas.slice(1)) {
      for (const p of prods) {
        const conf = esGenerica(cat) ? "alta" : "revisar";
        const detalle = "Concepto «" + base + "» también en «" + mayor + "»"
          + (esGenerica(cat) ? " — «" + cat + "» no clasifica (genérica/material): mover a «" + mayor + "» o a una categoría propia."
                             : " — ¿es lo mismo que en «" + mayor + "»? Reúsala, o confirma que es un tipo distinto.");
        (conf === "alta" ? altas : revisar).push({ tipo: "Duplicado entre categorías", p, detalle, confianza: conf });
      }
    }
  }
  return altas.concat(revisar); // alta primero: la confianza SÍ ordena
}

/* Categorías con muy pocos productos: candidatas a error de clasificación
   (una categoría de 1 producto suele ser un tecleo o un duplicado). */
export function categoriasDelgadas(catalogo, min = 2) {
  const cuenta = new Map();
  for (const p of catalogo || []) {
    const cat = categoriaDe(p);
    if (!cat) continue;
    if (!cuenta.has(cat)) cuenta.set(cat, []);
    cuenta.get(cat).push(p);
  }
  const out = [];
  for (const [cat, prods] of cuenta) {
    if (prods.length > min) continue;
    for (const p of prods) {
      out.push({ tipo: "Categoría con pocos productos", p,
        detalle: "«" + cat + "» tiene " + prods.length + " producto" + (prods.length === 1 ? "" : "s") + ": ¿es una categoría real o encaja en otra existente?",
        confianza: prods.length === 1 ? "alta" : "revisar" });
    }
  }
  return out;
}

/* Las n categorías EXISTENTES más parecidas a una propuesta. Alimenta la
   pregunta «¿la creamos o encaja en una existente?» del chat.

   ⚠ Opera SOLO sobre el `catalogo` que se le pasa — que es el del negocio
   activo (cat:{wsId}:prod:), nunca el de la empresa entera. Respeta la
   separación por negocio de la Fase 1b: las categorías de Ferretería no se
   sugieren en Eléctricos. */
/* ----------------------------------------------------------------------------
   CATEGORÍAS GEMELAS — "cualquier persona ve que son la misma".
   ----------------------------------------------------------------------------
   `masParecidas` puntúa por tokens compartidos y sirve para SUGERIR. Esto es
   otra cosa: una señal FUERTE de equivalencia, para decidir que algo NO se crea
   sin preguntar. Se exige que las palabras con significado coincidan EXACTAMENTE
   una vez plegadas tres cosas que no cambian el sentido en español:
     · acentos      (ILUMINACIÓN = ILUMINACION)
     · palabras vacías (ACCESORIOS **DE** CORTINA = ACCESORIOS **PARA** CORTINAS)
     · plural       (CORTINA = CORTINAS, CANAL = CANALES)

   Nace de un caso real: en la tanda de Ferretería el asistente creó
   «ACCESORIOS DE CORTINA» teniendo «ACCESORIOS PARA CORTINAS» en el archivo, sin
   preguntar. Con el score suelto eso puntuaba 1 (solo comparten ACCESORIOS) y no
   se distinguía de un parecido cualquiera; plegando plural y vacías, los
   conjuntos quedan idénticos y la equivalencia es inequívoca.

   Deliberadamente NO usa distancia de edición: «TORNILLOS» y «TORNILLOS DE
   FIJACIÓN» comparten raíz pero son categorías distintas, y una medida difusa
   las uniría. Exigir igualdad del conjunto de palabras evita ese falso positivo.
---------------------------------------------------------------------------- */
function tokensSignificativos(s) {
  return normaliza(s)
    .split(/[^A-ZÑ0-9]+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
    .map((t) => t.replace(/(?:ES|S)$/, ""))   // plegado de plural
    .filter(Boolean)
    .sort();
}

export function sonGemelas(a, b) {
  const ta = tokensSignificativos(a), tb = tokensSignificativos(b);
  if (!ta.length || !tb.length) return false;
  /* «Idénticas» se mide sobre la cadena CRUDA (solo mayúsculas y espacios), NO
     sobre la normalizada: si se plegaran los acentos aquí, «ILUMINACIÓN» e
     «ILUMINACION» se descartarían como "son la misma" y se colarían como dos
     categorías distintas — que es exactamente el caso que hay que atrapar. */
  const crudo = (s) => String(s || "").toUpperCase().replace(/\s+/g, " ").trim();
  if (crudo(a) === crudo(b)) return false;   // la misma cadena: no hay nada que preguntar
  return ta.length === tb.length && ta.every((t, i) => t === tb[i]);
}

/* La gemela YA EXISTENTE de una categoría propuesta, o null. */
export function categoriaGemelaExistente(catalogo, propuesta) {
  const vistas = new Set();
  for (const p of (catalogo || [])) {
    const c = categoriaDe(p);
    if (!c || vistas.has(c)) continue;
    vistas.add(c);
    if (sonGemelas(c, propuesta)) return c;
  }
  return null;
}

/* BARRIDO: pares de categorías equivalentes que YA conviven en el catálogo.
   Sirve para encontrar las que se colaron antes de que existiera esta guarda. */
export function categoriasGemelasDelCatalogo(catalogo) {
  const cats = [...new Set((catalogo || []).map((p) => categoriaDe(p)).filter(Boolean))];
  const cuenta = {};
  for (const p of (catalogo || [])) { const c = categoriaDe(p); if (c) cuenta[c] = (cuenta[c] || 0) + 1; }
  const pares = [];
  for (let i = 0; i < cats.length; i++) {
    for (let j = i + 1; j < cats.length; j++) {
      if (sonGemelas(cats[i], cats[j])) {
        pares.push({ a: cats[i], nA: cuenta[cats[i]] || 0, b: cats[j], nB: cuenta[cats[j]] || 0 });
      }
    }
  }
  /* La que tiene MÁS productos primero: es la candidata natural a sobrevivir. */
  return pares.sort((x, y) => (y.nA + y.nB) - (x.nA + x.nB));
}

/* ============================================================================
   CONSISTENCIA DE ABREVIATURAS (IN-05-05)
   ----------------------------------------------------------------------------
   «Misma palabra, misma abreviatura, sin importar la categoría.» Si TRUPER es
   TR en un producto, no puede ser TP en el siguiente: dos referencias distintas
   para el mismo producto rompen la unicidad de identidad sin que nada avise —
   el validador no puede detectarlo porque cada referencia es válida por
   separado.

   Caso REAL que lo destapó: la misma copa de cerda entró dos veces como
   `CP-CD-MT-TR-1/4-3/4` y `CP-CD-MT-TP-1/4-3/4` (TRUPER abreviada de dos
   formas). Los dos productos se guardaron como distintos y nadie avisó.

   Cómo se deduce la abreviatura de la marca sin adivinar: se busca el segmento
   de la referencia cuyas letras aparecen EN ORDEN dentro de la marca (TR ⊂
   T-R-uper). Segmentos que no son subsecuencia de la marca se descartan, así
   que un segmento de material o de medida no se confunde con la marca.
   ============================================================================ */
function esSubsecuencia(corta, larga) {
  let i = 0;
  for (const ch of larga) { if (ch === corta[i]) i++; if (i === corta.length) return true; }
  return corta.length === 0;
}

/* La abreviatura que ESTE producto usó para su marca, o null. */
export function abreviaturaDeMarca(prod) {
  const marca = normaliza((prod && prod.marca) || "").replace(/[^A-ZÑ0-9]/g, "");
  const ref = String((prod && prod.referencia) || "").toUpperCase();
  if (!marca || !ref) return null;
  for (const s of ref.split("-")) {
    const seg = s.replace(/[^A-ZÑ]/g, "");
    if (!seg) continue;
    /* La marca ESCRITA COMPLETA se comprueba ANTES del filtro de longitud: una
       marca corta (PAVCO, GOYA) puede ir entera en la referencia y pasa de 4
       letras, así que el filtro la descartaría antes de mirarla. */
    if (seg === marca) return seg;
    if (seg.length < 2 || seg.length > 4) continue;
    if (esSubsecuencia(seg, marca)) return seg;
  }
  return null;
}

/* ----------------------------------------------------------------------------
   IN-05-05 EN LA PALABRA DEL PRODUCTO, no solo en la marca.
   ----------------------------------------------------------------------------
   El mismo bug de TRUPER (TR vs TP) aparece en las palabras del nombre: BUJE
   quedó como `BU` y como `BJ`, COPA CERDA como `CP` y como `CC`. Igual de grave:
   dos referencias distintas para el mismo producto, ambas válidas por separado.

   La alineación es POSICIONAL, no «cualquier segmento con cualquier palabra»:
   la referencia sigue el orden del nombre (IN-05-01), así que se recorren los
   segmentos en orden y cada uno se empareja con la siguiente palabra del nombre
   de la que sea subsecuencia. Sin esa disciplina, un segmento de material se
   emparejaría con una palabra cualquiera y saldrían falsos positivos —que es lo
   que pasó al explorar el catálogo de Eléctricos a ojo.
---------------------------------------------------------------------------- */
const PALABRAS_IGNORADAS = new Set(["DE", "DEL", "LA", "EL", "LOS", "LAS", "CON", "PARA", "Y", "EN", "A", "X", "POR", "SIN"]);

export function mapaPalabraAbreviatura(prod) {
  const nombre = normaliza((prod && prod.nombre) || "");
  const ref = String((prod && prod.referencia) || "").toUpperCase();
  if (!nombre || !ref) return [];
  const palabras = nombre.split(/[^A-ZÑ]+/).filter((w) => w.length >= 3 && !PALABRAS_IGNORADAS.has(w));
  const segs = ref.split("-").map((s) => s.replace(/[^A-ZÑ]/g, "")).filter((s) => s.length >= 2 && s.length <= 4);
  const pares = [];
  let iPal = 0;
  for (const seg of segs) {
    /* Avanza por el nombre hasta encontrar la palabra que este segmento abrevia.
       Si no la encuentra, el segmento no es una abreviatura de palabra (será una
       medida, un material en sigla, etc.) y se omite sin consumir palabras. */
    for (let k = iPal; k < palabras.length; k++) {
      if (esSubsecuencia(seg, palabras[k])) { pares.push({ palabra: palabras[k], abrev: seg }); iPal = k + 1; break; }
    }
  }
  return pares;
}

/* Palabras del nombre abreviadas de MÁS DE UNA forma en el catálogo. */
export function palabrasInconsistentes(catalogo, minProductos = 2) {
  const mapa = new Map();   // palabra -> Map(abrev -> [productos])
  for (const p of (catalogo || [])) {
    for (const { palabra, abrev } of mapaPalabraAbreviatura(p)) {
      if (!mapa.has(palabra)) mapa.set(palabra, new Map());
      const m = mapa.get(palabra);
      if (!m.has(abrev)) m.set(abrev, []);
      m.get(abrev).push({ nombre: p.nombre, referencia: p.referencia });
    }
  }
  const out = [];
  for (const [palabra, m] of mapa) {
    if (m.size < 2) continue;
    const total = [...m.values()].reduce((s, l) => s + l.length, 0);
    if (total < minProductos) continue;
    out.push({ palabra, abreviaturas: [...m.entries()].map(([a, l]) => ({ abrev: a, n: l.length, ejemplo: l[0] })).sort((x, y) => y.n - x.n), total });
  }
  return out.sort((a, b) => b.total - a.total);
}

/* marca -> abreviaturas encontradas en el catálogo (Map de marca a Set). */
export function abreviaturasPorMarca(catalogo) {
  const mapa = new Map();
  for (const p of (catalogo || [])) {
    const m = normaliza((p && p.marca) || "").trim();
    const a = abreviaturaDeMarca(p);
    if (!m || !a) continue;
    if (!mapa.has(m)) mapa.set(m, new Set());
    mapa.get(m).add(a);
  }
  return mapa;
}

/* Las marcas que se abreviaron de MÁS DE UNA forma: la violación de IN-05-05. */
export function marcasInconsistentes(catalogo) {
  const out = [];
  for (const [marca, abrevs] of abreviaturasPorMarca(catalogo)) {
    if (abrevs.size > 1) {
      const productos = (catalogo || []).filter((p) => normaliza((p && p.marca) || "").trim() === marca);
      out.push({ marca, abreviaturas: [...abrevs].sort(), productos: productos.map((p) => ({ nombre: p.nombre, referencia: p.referencia, abrev: abreviaturaDeMarca(p) })) });
    }
  }
  return out.sort((a, b) => b.productos.length - a.productos.length);
}

function masParecidas(existentes, propuesta, n) {
  const objetivo = normaliza(propuesta);
  if (!objetivo) return [];
  const objToks = new Set(objetivo.split(/\s+/).filter((t) => t.length >= 2 && !STOPWORDS.has(t)));
  const puntuadas = [];
  for (const val of [...new Set((existentes || []).filter(Boolean))]) {
    const nc = normaliza(val);
    if (nc === objetivo) continue; // ya existe: no es "similar", es la misma
    const toks = new Set(nc.split(/\s+/).filter((t) => t.length >= 2 && !STOPWORDS.has(t)));
    let comunes = 0;
    for (const t of objToks) if (toks.has(t)) comunes++;
    // Tokens compartidos + contención de subcadena (ADHESIVO ⊂ ADHESIVOS).
    const contiene = nc.includes(objetivo) || objetivo.includes(nc) ? 1 : 0;
    const score = comunes + contiene;
    if (score > 0) puntuadas.push({ val, score });
  }
  return puntuadas.sort((a, b) => b.score - a.score).slice(0, n).map((x) => x.val);
}

export function categoriasSimilares(catalogo, categoriaPropuesta, n = 3) {
  return masParecidas((catalogo || []).map((p) => categoriaDe(p)), categoriaPropuesta, n);
}
export function familiasSimilares(catalogo, familiaPropuesta, n = 3) {
  return masParecidas((catalogo || []).map((p) => String((p && p.familia) || "").trim()), familiaPropuesta, n);
}

/* La auditoría de clasificación completa, en la forma {tipo, p, detalle} que
   consume el panel. Alta confianza primero. */
export function auditarClasificacion(catalogo) {
  return duplicadoEntreCategorias(catalogo).concat(categoriasDelgadas(catalogo));
}
