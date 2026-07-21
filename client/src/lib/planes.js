/* ============================================================================
   MOTOR DE PLANES — una sola fuente de qué puede hacer cada empresa.
   ----------------------------------------------------------------------------
   Regla: NUNCA `if (plan === "avanzado")` repartido por el código. Todo pasa
   por `puede()` y `limite()`, para que añadir un plan o mover un permiso sea
   editar esta tabla y nada más.

   FALLA CERRADO: una empresa sin entrada explícita se trata como Básico. Jamás
   se asume el plan alto por accidente de diseño.

   ⚠ Esto es una frontera de PRODUCTO, no de seguridad: decide qué se muestra en
   el navegador, y quien abra las herramientas de desarrollo se lo salta. Cuando
   el plan condicione cobro, el servidor tendrá que validarlo también.
   Ver docs/registros/Pendientes_Login_Empresa_Fase2.md
   ============================================================================ */

/* Permisos por plan. Cada nivel incluye los del anterior (se componen abajo). */
const BASICO = ["catalogo", "estandarizacion", "lote", "prevuelo", "auditoria"];
const PROFESIONAL = [...BASICO, "calculadora", "plantilla_precio", "resolucion_masiva"];
const AVANZADO = [...PROFESIONAL, "calculadora_chat", "listas_grandes"];

export const PLANES = {
  basico: {
    clave: "basico",
    nombre: "Básico",
    resumen: "Catálogo, estandarización e importación de listas.",
    incluye: [
      "Catálogo con familias, categorías y buscador",
      "Estandarización de productos con la IA",
      "Importación de listas y revisión previa sin IA",
      "Auditoría de calidad del catálogo",
    ],
    permisos: BASICO,
    limites: { lote_max: 300, techo_diario: 500 },
  },
  profesional: {
    clave: "profesional",
    nombre: "Profesional",
    resumen: "Todo lo del Básico, más precio y resolución por bloques.",
    incluye: [
      "Todo lo del plan Básico",
      "Calculadora de precio y rentabilidad",
      "Plantilla de lista con columnas de precio",
      "Resolución masiva de pendientes agrupados",
    ],
    permisos: PROFESIONAL,
    limites: { lote_max: 700, techo_diario: 2000 },
  },
  avanzado: {
    clave: "avanzado",
    nombre: "Avanzado",
    resumen: "Todo lo del Profesional, más precio en el chat y listas grandes.",
    incluye: [
      "Todo lo del plan Profesional",
      "Cálculo de precio dentro de la conversación",
      "Listas grandes (hasta 1.000 líneas por archivo)",
    ],
    permisos: AVANZADO,
    limites: { lote_max: 1000, techo_diario: 5000 },
  },
};

export const ORDEN_PLANES = ["basico", "profesional", "avanzado"];
export const PLAN_POR_DEFECTO = "basico"; // fallo cerrado

/* Devuelve siempre una clave de plan válida. Cualquier valor desconocido,
   vacío o corrupto cae a Básico: es la parte "cerrada" del fallo cerrado. */
export function normalizarPlan(valor) {
  const p = String(valor || "").toLowerCase().trim();
  return PLANES[p] ? p : PLAN_POR_DEFECTO;
}

/* ¿Este plan incluye este permiso? */
export function puede(plan, permiso) {
  return PLANES[normalizarPlan(plan)].permisos.includes(permiso);
}

/* Límite numérico del plan (lote_max, techo_diario…). 0 si no existe. */
export function limite(plan, nombre) {
  const l = PLANES[normalizarPlan(plan)].limites;
  return Object.prototype.hasOwnProperty.call(l, nombre) ? l[nombre] : 0;
}

/* El plan inmediatamente superior, o null si ya es el más alto. */
export function siguientePlan(plan) {
  const i = ORDEN_PLANES.indexOf(normalizarPlan(plan));
  return i >= 0 && i < ORDEN_PLANES.length - 1 ? ORDEN_PLANES[i + 1] : null;
}

/* Lo que aporta el salto al plan siguiente (permisos que aún no se tienen). */
export function loQueDesbloquea(plan) {
  const sig = siguientePlan(plan);
  if (!sig) return [];
  const actuales = new Set(PLANES[normalizarPlan(plan)].permisos);
  return PLANES[sig].permisos.filter((p) => !actuales.has(p));
}

/* ---------------------------------------------------------------------------
   IDENTIFICADOR DE EMPRESA
   ---------------------------------------------------------------------------
   `empresaId` es un identificador TÉCNICO: vive dentro de claves kv, patrones
   LIKE y, más adelante, probablemente URLs. Por eso se restringe a [a-z0-9-].

   OJO — esto NO sigue la regla de la referencia de producto, a propósito: en la
   referencia la Ñ SE CONSERVA (UÑA -> UÑ) porque es texto que lee una persona.
   Aquí prima que la clave sea ASCII segura, así que la Ñ también se convierte
   (Muñoz -> munoz). Son dos reglas distintas para dos cosas distintas.

   `normalize("NFD")` descompone las letras acentuadas en letra + diacrítico, y
   al quitar el rango de diacríticos quedan en su base: í->i, ñ->n, ü->u.
--------------------------------------------------------------------------- */
export function slugEmpresa(nombre) {
  const base = String(nombre || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  // Un nombre de solo símbolos ("%%%") dejaría la clave config:plan: vacía.
  return base || "empresa-" + Date.now().toString(36).slice(-6);
}

/* Clave del plan en el almacén. Un solo sitio que la construya. */
export function clavePlan(empresaId) {
  return "config:plan:" + empresaId;
}
export const PREFIJO_PLANES = "config:plan:";
