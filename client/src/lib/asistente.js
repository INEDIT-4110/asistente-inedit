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
export async function llamadaAPI(systemStatic, systemDynamic, messages, mode) {
  const res = await fetch("/api/asistente", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ systemStatic, systemDynamic, messages, mode }),
  });
  const data = await res.json();
  if (data && data.error) throw new Error(data.error.message || "API error");
  return (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
}
