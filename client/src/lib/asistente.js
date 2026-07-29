/* Cliente del proxy de IA. Reemplaza la llamada directa a Anthropic del artefacto:
   el navegador NUNCA ve la clave; habla con /api/asistente, que la inyecta en el
   servidor y reenvía a Anthropic.

   El system se envía en DOS partes para aprovechar la caché de prompts:
     - systemStatic  = las REGLAS del estándar (parte fija ~4.700 tokens).
       El proxy la marca con cache_control (ephemeral): ese prefijo se cachea.
     - systemDynamic = negocio activo + conocimiento aprendido + referencias
       inyectadas (cambia en cada llamada). Va DESPUÉS del punto de caché.

   'mode' ("interactivo" | "lote") deja que el proxy elija el modelo:
     interactivo -> ANTHROPIC_MODEL (Sonnet 5), lote -> ANTHROPIC_MODEL_LOTE (Haiku).

   Devuelve el mismo contrato que la antigua llamadaAPI: el texto concatenado de
   los bloques de tipo "text" de la respuesta de Anthropic. */
export async function llamadaAPI(systemStatic, systemDynamic, messages, mode, opciones) {
  const { escalar = false, negocio = "", empresa = "", perfil = "" } = opciones || {};
  const res = await fetch("/api/asistente", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    // 'escalar' pide al proxy subir el esfuerzo un escalón (se usa en el
    // reintento, cuando la respuesta anterior no se pudo validar).
    // 'negocio' registra el consumo por punto de venta; 'empresa' es contra
    // quién se cobra el techo diario (el servidor lee el PLAN de la base, no
    // de aquí: lo único que se afirma desde el cliente es la identidad).
    // 'perfil' es el MODO DE TRABAJO elegido por la persona (económico /
    // equilibrado / máxima precisión). Solo manda en lo interactivo: el
    // servidor ignora el perfil cuando mode === "lote" (ver server/modelos.js).
    body: JSON.stringify({ systemStatic, systemDynamic, messages, mode, escalar, perfil, negocio, empresa }),
  });
  const data = await res.json();
  if (data && data.error) {
    /* El código de estado viaja CON el error. Sin esto, el 429 del techo
       llegaba al bucle del lote como una excepción cualquiera y se contaba
       como "error de conexión": el usuario veía 300 líneas fallidas en vez de
       "se acabó tu cuota de hoy", y el bucle seguía golpeando la puerta. */
    const err = new Error(data.error.message || "API error");
    err.status = res.status;
    if (data.techo) err.techo = data.techo;
    throw err;
  }
  return (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
}
