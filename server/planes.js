/* ============================================================================
   PLANES — lado servidor. SOLO lo que el servidor aplica de verdad.
   ----------------------------------------------------------------------------
   ¿Por qué existe este archivo si ya está `client/src/lib/planes.js`?
   Porque aquel es ESM y el servidor es CommonJS: no se puede `require`. En vez
   de duplicar la tabla entera, aquí vive únicamente el número que el servidor
   hace cumplir —`techo_diario`— y la normalización que lo acompaña. Cuanto
   menos se copie, menos hay que mantener sincronizado.

   La divergencia no se evita por disciplina, se evita con una GUARDA: el arnés
   compara estos números con los del cliente y falla si se separan. Es el mismo
   patrón que en la Fase 2a protegió `TERMINOS_AMBIGUOS` frente a `RULE_BASE`.

   `lote_max` NO está aquí a propósito: el servidor no puede aplicarlo. El
   cliente manda una línea por llamada, así que el servidor nunca ve "este lote
   trae 900 líneas", ve 900 llamadas sueltas. Tener aquí un número que no se
   aplica invitaría a creer que sí. Ver el comentario de `routes/asistente.js`.
   ============================================================================ */

/* Techo de LLAMADAS por día y por empresa. Se cuentan llamadas, no tokens:
   estos números son del orden de líneas de una lista, y una cuota que se puede
   contar con los dedos es la que el usuario entiende cuando la choca. Los
   tokens ya se registran en `uso_ia`, así que un techo por costo real sería un
   cambio posterior SIN tocar el esquema. */
const TECHOS = {
  basico: 500,
  profesional: 2000,
  avanzado: 5000,
};

const PLAN_POR_DEFECTO = "basico";

/* FALLA CERRADO, igual que en el cliente: cualquier valor desconocido, vacío o
   corrupto cae a Básico. Jamás se concede el plan alto por accidente. */
function normalizarPlan(valor) {
  const p = String(valor || "").toLowerCase().trim();
  return Object.prototype.hasOwnProperty.call(TECHOS, p) ? p : PLAN_POR_DEFECTO;
}

function techoDiario(plan) {
  return TECHOS[normalizarPlan(plan)];
}

/* Clave del plan en el almacén. Debe coincidir con `clavePlan()` del cliente:
   es la misma fila de la misma tabla leída desde los dos lados. */
const PREFIJO_PLANES = "config:plan:";
function clavePlan(empresaId) {
  return PREFIJO_PLANES + empresaId;
}

module.exports = { TECHOS, PLAN_POR_DEFECTO, normalizarPlan, techoDiario, clavePlan, PREFIJO_PLANES };
