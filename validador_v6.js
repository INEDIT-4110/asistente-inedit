/* Validador determinístico v6 — funciones puras extraídas para prueba */

function limpiarNombre(n) {
  if (!n) return n || "";
  const seen = new Set(), out = [];
  for (const w of String(n).split(/\s+/)) { const k = w.toUpperCase(); if (k && !seen.has(k)) { seen.add(k); out.push(w); } }
  return out.join(" ");
}

/* Kelvin comunes a 4 dígitos que deben ir a 2 (2835/5050 NO están: son códigos técnicos) */
const KELVIN4 = /^(1500|2200|2700|3000|3500|4000|4500|5000|5700|6000|6400|6500)$/;

function advertenciasRef(prod) {
  const adv = [];
  if (prod && prod.nivel !== 3 && prod.referencia) {
    const segs = String(prod.referencia).split("-");
    for (let idx = 0; idx < segs.length; idx++) {
      const s = segs[idx].trim();
      if (!s) continue;
      // 1) Unidad pegada al número (la unidad vive en el nombre)
      const mUnit = s.match(/^(\d+(?:[.,]\d+)?)(KA|VA|AMP|AH|MAH|CM|MM|ML|GAL|GR|KG|LB|OZ|HP|IN|PLG|PCS|KW|LM|W|K|V|A|M|G|L)$/i);
      if (mUnit) { adv.push("El segmento “" + s + "” lleva la unidad pegada; en la referencia va solo el número: " + mUnit[1].replace(",", ".") + " (la unidad vive en el nombre)."); continue; }
      // 2) Tildes NO; la Ñ SÍ se conserva (UÑA -> UÑ)
      if (/[ÁÉÍÓÚÜáéíóúü]/.test(s)) { adv.push("El segmento “" + s + "” tiene tilde; la referencia usa A-Z y Ñ, sin tildes (la Ñ sí se conserva)."); continue; }
      // 3) Coma nunca; punto solo como decimal técnico (0.5, 1.5) cuando no hay unidad menor razonable
      if (/,/.test(s)) { adv.push("El segmento “" + s + "” usa coma; sin comas en la referencia: normaliza el valor (1,20M -> 120CM -> 120) o usa punto decimal técnico si no hay unidad menor (0.5)."); continue; }
      if (/\./.test(s) && !/^\d+\.\d+$/.test(s)) { adv.push("El segmento “" + s + "” usa punto fuera del decimal técnico; la referencia no lleva puntos."); continue; }
      // 4) Kelvin a 2 dígitos: un 4-dígitos Kelvin en el ÚLTIMO segmento
      if (idx === segs.length - 1 && KELVIN4.test(s)) { adv.push("El tono de luz va a 2 dígitos en la referencia: " + s + " -> " + s.slice(0, 2) + " (Kelvin, Parte V)."); continue; }
      /* 5) Forma general del segmento.
         NÚMERO MIXTO (IN-05-07, resuelto): la forma canónica es
         `<entero>_<numerador>/<denominador>` — 2"1/2 -> 2_1/2. El guion bajo se
         eligió porque los otros símbolos ya están tomados: `+` es de calibres
         compuestos (3x8+8), `-` separa segmentos y `/` ya carga fracción y rango.
         EL CAMBIO ES ADITIVO: la forma antigua `1/1/2` SIGUE ACEPTADA porque hay
         18 referencias reales EMT que la usan y no se invalidan hacia atrás.
         Hacia adelante solo se GENERA la forma nueva (eso lo dice RULE_BASE);
         la vieja se acepta solo para poder leer lo ya existente. */
      const ok = /^\d+(?:\.\d+)?$/.test(s) || /^\d+x\d+(?:\/\d+)?(?:\+\d+(?:\/\d+)?)?$/i.test(s) || /^\d+\/\d+(?:\/\d+)?$/.test(s) ||
                 /^\d+_\d+\/\d+$/.test(s) ||
                 /^[A-ZÑ]{1,3}\d+$/i.test(s) || /^(PVC|EMT|SCH)$/i.test(s) || s.length <= 3;
      if (!ok) adv.push("El segmento “" + s + "” debería abreviarse a 2 letras (regla de referencia).");
    }
  }
  // 6) Rango en el nombre debe reflejarse con / en la referencia — pulgadas O unidades métricas
  if (prod && prod.nombre && prod.referencia) {
    const nom = String(prod.nombre);
    const m = nom.match(/(\d+(?:\/\d+)?)\s*["”]\s*[-–a]\s*(\d+(?:\/\d+)?)\s*["”]/) ||
              nom.match(/(\d+(?:[.,]\d+)?)(?:MM|CM|M)\s*[-–]\s*(\d+(?:[.,]\d+)?)(?:MM|CM|M)\b/i);
    if (m && !String(prod.referencia).includes(m[1] + "/" + m[2]))
      adv.push("El nombre indica un rango " + m[1] + "-" + m[2] + "; en la referencia el rango va con barra: " + m[1] + "/" + m[2] + " (Parte X).");
  }
  return adv;
}

function validar(prod, catalogo, selfId) {
  const errores = [];
  const nombre = (prod?.nombre || "").trim();
  const ref = (prod?.referencia || "").trim();
  const cb = (prod?.codigoBarras || "").trim();
  const otros = catalogo.filter((p) => p.id !== selfId);
  if (!nombre) errores.push("Falta el nombre (obligatorio, Parte VIII).");
  if (!ref) errores.push("Falta la referencia (obligatorio, Parte V).");
  if (/^\d{12,13}$/.test(ref)) errores.push("La referencia parece un código de barras (EAN/UPC). El código de barras va en su propio campo (Partes VI y XI).");
  if (cb && ref && ref === cb && /^\d{8,}$/.test(ref)) errores.push("Referencia y código de barras son el mismo número largo: el código de barras no puede ocupar el campo de referencia (Parte XI). (Si la referencia es INEDIT, que el código de barras la refleje SÍ es válido, Parte VI.)");
  if (prod?.nivel !== 3) {
    if (/\s/.test(ref)) errores.push("La referencia no debe tener espacios (Parte V).");
    if (/--/.test(ref) || /^-|-$/.test(ref)) errores.push("La referencia tiene guiones dobles o segmentos vacíos (Parte V).");
  }
  if (ref && otros.some((p) => (p.referencia || "").toUpperCase() === ref.toUpperCase())) errores.push("Referencia duplicada en este negocio (unicidad, Parte V).");
  if (cb.length >= 8 && otros.some((p) => (p.codigoBarras || "") === cb)) errores.push("Código de barras duplicado en este negocio (unicidad, Parte V).");
  if (nombre && otros.some((p) => (p.nombre || "").toUpperCase() === nombre.toUpperCase())) errores.push("Ya existe un producto con este mismo nombre en el negocio (posible duplicado).");
  return { ok: errores.length === 0, errores };
}

/* Auditoría completa del catálogo (función nueva v6) */
function auditarCatalogo(catalogo) {
  const hallazgos = []; // {tipo, producto, detalle}
  const refIdx = {}, cbIdx = {}, nomIdx = {};
  for (const p of catalogo) {
    const r = (p.referencia || "").trim().toUpperCase();
    const c = (p.codigoBarras || "").trim();
    const n = (p.nombre || "").trim().toUpperCase();
    if (r) (refIdx[r] = refIdx[r] || []).push(p);
    if (c.length >= 8) (cbIdx[c] = cbIdx[c] || []).push(p);
    if (n) (nomIdx[n] = nomIdx[n] || []).push(p);
  }
  for (const p of catalogo) {
    const ref = (p.referencia || "").trim();
    const cb = (p.codigoBarras || "").trim();
    if (!(p.nombre || "").trim()) hallazgos.push({ tipo: "Campos vacíos", p, detalle: "Sin nombre." });
    if (!ref) hallazgos.push({ tipo: "Campos vacíos", p, detalle: "Sin referencia." });
    if (!(p.categoria || "").trim()) hallazgos.push({ tipo: "Campos vacíos", p, detalle: "Sin categoría." });
    if (!(p.familia || "").trim()) hallazgos.push({ tipo: "Campos vacíos", p, detalle: "Sin familia." });
    if (/^\d{12,13}$/.test(ref)) hallazgos.push({ tipo: "Código de barras en la referencia", p, detalle: "La referencia es un EAN/UPC; construir referencia INEDIT (migración, Parte XIX)." });
    else if (cb && ref === cb && /^\d{8,}$/.test(ref)) hallazgos.push({ tipo: "Código de barras en la referencia", p, detalle: "Referencia y código de barras son el mismo número largo." });
    const rU = ref.toUpperCase();
    if (rU && (refIdx[rU] || []).length > 1) hallazgos.push({ tipo: "Referencia duplicada", p, detalle: "Compartida por " + refIdx[rU].length + " productos." });
    if (cb.length >= 8 && (cbIdx[cb] || []).length > 1) hallazgos.push({ tipo: "Código de barras duplicado", p, detalle: "Compartido por " + cbIdx[cb].length + " productos." });
    const nU = (p.nombre || "").trim().toUpperCase();
    if (nU && (nomIdx[nU] || []).length > 1) hallazgos.push({ tipo: "Nombre duplicado", p, detalle: "Compartido por " + nomIdx[nU].length + " productos." });
    if (p.nivel !== 3) {
      if (/\s/.test(ref)) hallazgos.push({ tipo: "Formato de referencia", p, detalle: "La referencia tiene espacios." });
      if (/--/.test(ref) || /^-|-$/.test(ref)) hallazgos.push({ tipo: "Formato de referencia", p, detalle: "Guiones dobles o segmentos vacíos." });
      for (const a of advertenciasRef(p)) hallazgos.push({ tipo: "Formato de referencia", p, detalle: a });
    }
  }
  return hallazgos;
}

module.exports = { limpiarNombre, advertenciasRef, validar, auditarCatalogo };

/* Batería: ejecutar `node validador_v6.js --test` corre las 36 pruebas si test_validador.js está al lado. */
