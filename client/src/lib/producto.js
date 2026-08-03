/* ============================================================================
   GUARDAR UN PRODUCTO — una sola forma, para las tres puertas.
   ----------------------------------------------------------------------------
   Un producto entra al catálogo por el chat, por el lote o por la importación
   estructurada. Las tres se escribieron por separado y cada una lo trataba
   distinto: distinta clave a mano, distinto generador de id y —lo grave—
   distinto trato al fallo de lo que ocurre DESPUÉS de escribir.

   Aquí se aplica el principio que salió del bug de la Fase 2b-límites:

     Todo efecto secundario posterior a una escritura exitosa debe estar
     AISLADO de esa escritura.

   La separación es ESTRUCTURAL, no una promesa: escribir y aprender viven en
   zonas distintas de esta función, y el fallo de la segunda no puede tumbar a
   la primera. `guardado` refleja únicamente si el producto se escribió.

   Sin `import` de storage ni `fetch`, igual que `prevuelo.js` y `lote.js`: lo
   que toca la red entra por parámetro. Así se prueba entera sin red ni tokens,
   y la garantía de que no lee nada por su cuenta también es estructural.
   ============================================================================ */
import { conId } from "./identidad.js";

/* Cómo se deletrea la clave de un producto. Es lo ÚNICO que comparten las cinco
   puertas —las tres que crean, más edición y borrado—: se comparte cómo se
   escribe la clave, no lo que cada una hace con ella.
   Debe producir exactamente la misma cadena que las concatenaciones que había
   a mano: cambiar un byte aquí sería una migración accidental de todas las
   claves ya escritas en producción. */
export function claveProducto(wsId, id) {
  return "cat:" + wsId + ":prod:" + id;
}

export const PREFIJO_PRODUCTOS = (wsId) => "cat:" + wsId + ":prod:";

/* Un solo generador de id. El chat usaba `"id_" + Date.now()` SIN desambiguador:
   dos confirmaciones en el mismo milisegundo colisionaban. Improbable con una
   persona pulsando, pero tener tres generadores distintos es exactamente lo que
   hace que estas diferencias sobrevivan sin que nadie las note. */
let contador = 0;
export function nuevoId(sufijo) {
  contador = (contador + 1) % 1000000;
  return "id_" + Date.now() + "_" + (sufijo !== undefined && sufijo !== null ? sufijo + "_" : "") + contador.toString(36);
}

/* Guarda un producto y ejecuta sus efectos secundarios, en ese orden y sin que
   el segundo pueda contaminar al primero.

   Parámetros:
     wsId       — negocio de destino
     producto   — el objeto ya validado por quien llama
     propuestas — lo que la IA propuso (para el aprendizaje); puede faltar
     sufijo     — desambiguador opcional del id (el índice, en los bucles)
     escribir(clave, textoJson) -> Promise   [inyectada]
     aprender(item, propuestas) -> Promise<{cambio}>   [inyectada, opcional]
     avisosDe(item) -> string[]              [inyectada, opcional]

   Devuelve { guardado, item, motivo, avisos, aprendio }. */
export async function guardarProducto({ wsId, producto, propuestas, sufijo, escribir, aprender, avisosDe }) {
  /* El ID permanente se pone AQUÍ y en ningún otro sitio. Es el único punto por
     el que pasan las tres puertas, así que ponerlo aquí es la garantía de que
     no existe un producto sin él — no una convención que haya que recordar en
     cada sitio nuevo. `conId` respeta el que ya venga: un producto que llega de
     una reimportación conserva el suyo, que es justo lo que lo hace permanente. */
  const item = conId({ ...producto, id: nuevoId(sufijo), guardadoEn: Date.now() });

  /* ---- ZONA 1: LA ESCRITURA. Lo único que decide `guardado`. ---- */
  try {
    await escribir(claveProducto(wsId, item.id), JSON.stringify(item));
  } catch (e) {
    /* No se escribió, así que NO se aprende de ello: aprender de un producto
       que no existe ensuciaría el diccionario del negocio con algo que el
       usuario va a tener que reintentar. */
    return { guardado: false, item: null, motivo: "No se pudo guardar (la base no respondió). Reintenta esta línea.", avisos: 0, aprendio: false };
  }

  /* ---- ZONA 2: DESPUÉS DE ESCRIBIR. Nada de aquí puede volver atrás. ---- */
  let avisos = 0;
  try { avisos = typeof avisosDe === "function" ? (avisosDe(item) || []).length : 0; }
  catch (e) { avisos = 0; }

  let aprendio = false, aprendizajeGuardado = true;
  if (typeof aprender === "function") {
    try {
      const r = await aprender(item, propuestas);
      aprendio = !!(r && r.cambio);
      /* Se distingue «aprendió» de «quedó guardado». Cuando la base no
         responde, el aprendizaje se combina en memoria para no perder la
         sesión — pero decir «el negocio aprendió» sin más afirma algo más
         fuerte de lo que ocurrió, y si la base no vuelve eso se pierde en
         silencio. Quien llama decide cómo contarlo; aquí solo se informa. */
      aprendizajeGuardado = r && r.persistido !== undefined ? !!r.persistido : true;
    } catch (e) {
      aprendizajeGuardado = false;
      // El producto YA está escrito. Aprender es secundario; su fallo se
      // registra y no cambia el resultado de lo que sí ocurrió.
      if (typeof console !== "undefined") console.warn("[INEDIT] No se pudo registrar el aprendizaje:", e && e.message);
    }
  }

  return { guardado: true, item, motivo: "", avisos, aprendio, aprendizajeGuardado };
}
