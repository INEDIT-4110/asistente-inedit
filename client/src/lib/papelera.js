/* ============================================================================
   PAPELERA — borrado reversible (15 días). Puro: sin React ni red, con batería
   committeada (test_papelera.js), como los demás lib/.
   ----------------------------------------------------------------------------
   El borrado deja de ser irreversible: un producto va a `trash:{negocio}:{id}`
   con su `borradoEn`, y se puede restaurar durante DIAS_RETENCION. Pasado eso,
   se purga solo al cargar el negocio.

   PRINCIPIO (mover no pierde): enviar a la papelera son DOS escrituras — poner
   en trash, quitar de cat. El orden (trash PRIMERO) lo decide App.jsx; aquí
   viven solo las cuentas de tiempo y el troceo. La lógica de red no entra: así
   se prueba entero sin gastar nada.
   ============================================================================ */

export const DIAS_RETENCION = 15;
const MS_DIA = 24 * 60 * 60 * 1000;

export function claveTrash(wsId, id) { return "trash:" + wsId + ":" + id; }
export const PREFIJO_TRASH = (wsId) => "trash:" + wsId + ":";

/* Un producto está vencido cuando pasaron DIAS_RETENCION completos. `>=` a
   propósito: en el día 15 ya se fue (tienes 15 días para restaurar, no 16). */
export function estaVencido(borradoEn) {
  return Date.now() - Number(borradoEn || 0) >= DIAS_RETENCION * MS_DIA;
}

/* Días que faltan para el purgado (0 si ya venció). Se redondea hacia ARRIBA:
   mientras quede un pedazo de día, se muestra ese día — no "quedan 0" con horas
   por delante. */
export function diasRestantes(borradoEn) {
  const restanteMs = DIAS_RETENCION * MS_DIA - (Date.now() - Number(borradoEn || 0));
  return Math.max(0, Math.ceil(restanteMs / MS_DIA));
}

/* Separa lo que sigue vivo de lo vencido (para el auto-purgado al cargar). */
export function particionarVencidos(items) {
  const vivos = [], vencidos = [];
  for (const it of items || []) (estaVencido(it && it.borradoEn) ? vencidos : vivos).push(it);
  return { vivos, vencidos };
}

/* Lo más urgente primero: menos días restantes = borradoEn más antiguo. */
export function ordenarPorUrgencia(items) {
  return [...(items || [])].sort((a, b) => Number(a && a.borradoEn || 0) - Number(b && b.borradoEn || 0));
}

/* Troceo para el auto-purgado por tandas: no se borran 200 vencidos en paralelo. */
export const TAM_TANDA = 20;
export function enTandas(items, n = TAM_TANDA) {
  const out = [];
  for (let i = 0; i < (items || []).length; i += n) out.push(items.slice(i, i + n));
  return out;
}

/* TOPE por carga de página: aunque haya un rezago enorme de vencidos, una sola
   carga purga como mucho estas tandas; el resto espera a la siguiente. Evita
   que abrir un negocio con miles de vencidos dispare miles de borrados. */
export const TOPE_TANDAS_POR_CARGA = 5; // 5 × 20 = 100 vencidos por carga
export function tandasAPurgar(vencidos) {
  return enTandas(vencidos).slice(0, TOPE_TANDAS_POR_CARGA);
}
