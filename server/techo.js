const { consultar, contarUsoHoy } = require("./db");
const { normalizarPlan, techoDiario, clavePlan } = require("./planes");

/* ============================================================================
   TECHO DIARIO — una sola implementación para las DOS rutas que lo usan.
   ----------------------------------------------------------------------------
   `/api/asistente` la usa para RECHAZAR y `/api/uso/hoy` para AVISAR. Si cada
   una calculara el techo por su cuenta, la interfaz podría decir "te quedan
   40" y el servidor cortar en la siguiente llamada. Se comparte para que el
   aviso y el rechazo no puedan discrepar.
   ============================================================================ */

/* El plan lo lee el SERVIDOR de la base, nunca del cuerpo de la petición. Si el
   cliente pudiera declarar su propio plan, el techo sería decorativo: bastaría
   con mandar {plan:"avanzado"}. Del cliente solo se acepta QUÉ empresa dice ser
   (ver el aviso de identidad afirmada en routes/asistente.js). */
async function leerPlan(empresaId) {
  const { rows } = await consultar("SELECT v FROM kv WHERE k = $1", [clavePlan(empresaId)]);
  const v = rows.length ? rows[0].v : null;
  // FALLA CERRADO: sin entrada, entrada corrupta o plan desconocido -> Básico.
  return normalizarPlan(v && v.plan);
}

/* Tope propio de espera, MUY por debajo del presupuesto de `consultar()` (15 s).
   Medido: con Postgres dormido, la comprobación tardaba 12,9 s y esa espera se
   pagaba en CADA línea del lote — un lote de 300 líneas pasaría una hora
   esperando a un contador. En Railway la base se duerme, así que ese camino se
   recorre de verdad. Si el contador no responde en dos segundos se deja pasar:
   es la misma decisión de fallar abierto, aplicada también al TIEMPO. Despertar
   la base es trabajo de la consulta real y del registro de consumo, no de una
   guarda. */
const TOPE_MS = 2000;

function conTope(promesa) {
  let t;
  const reloj = new Promise((r) => { t = setTimeout(() => r({ ok: false, motivo: "no_verificable" }), TOPE_MS); });
  // La promesa lenta se descarta, pero se le engancha un catch para que su
  // fallo posterior no salga como rechazo no capturado y tumbe el proceso.
  promesa.catch(() => {});
  return Promise.race([promesa, reloj]).finally(() => clearTimeout(t));
}

/* Estado del techo de hoy para una empresa.
   Devuelve { ok:true, plan, techo, usadas, restantes, excedido }
   o { ok:false, motivo:"no_verificable" } si la base no respondió a tiempo.

   NO lanza: quien llama decide qué hacer con `ok:false`, y las dos rutas
   deciden cosas DISTINTAS a propósito —ver cada una. */
function estadoTecho(empresaId) {
  if (!empresaId || typeof empresaId !== "string") {
    return Promise.resolve({ ok: false, motivo: "sin_empresa" });
  }
  return conTope(medir(empresaId));
}

async function medir(empresaId) {
  try {
    const plan = await leerPlan(empresaId);
    const techo = techoDiario(plan);
    const usadas = await contarUsoHoy(empresaId);
    return {
      ok: true,
      plan,
      techo,
      usadas,
      restantes: Math.max(0, techo - usadas),
      excedido: usadas >= techo,
    };
  } catch (e) {
    console.warn("[INEDIT] No se pudo verificar el techo diario:", e.message);
    return { ok: false, motivo: "no_verificable" };
  }
}

module.exports = { estadoTecho, leerPlan };
