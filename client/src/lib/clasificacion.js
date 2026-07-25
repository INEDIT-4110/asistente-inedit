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
