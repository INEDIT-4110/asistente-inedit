/* ============================================================================
   PRODUCTOS PARECIDOS — avisar antes de crear el gemelo.
   ----------------------------------------------------------------------------
   EL PROBLEMA. «UNIÓN 3/4 PRESIÓN» ya está en el catálogo y va a entrar «UNIÓN
   PRESIÓN PAVCO 3/4». Pueden ser el mismo producto —uno sin marca— o dos
   distintos. Hoy nada lo dice, y el segundo entra sin que nadie mire.

   AVISA, NO BLOQUEA. Quien crea el producto sabe cosas que el catálogo no: si
   son dos, se guarda igual. Bloquear obligaría a inventar un rodeo, y los
   rodeos se acaban usando siempre.

   EL UMBRAL ES LA DECISIÓN DE DISEÑO, NO LA COMPARACIÓN. Un aviso que salta
   siempre se aprende a ignorar en dos días, y entonces no protege nada — la
   misma razón por la que el límite de login se calibró a 20 intentos y no a 3:
   un límite que apaga el negocio se acaba desactivando. Por eso el umbral se
   fija MIDIÉNDOLO contra el catálogo real, no eligiendo un número redondo.

   CORRE EN LOS DOS CAMINOS. Crear uno a uno e importar en masa producen el
   mismo duplicado; que solo avise en el chat sería dejar abierta justo la
   puerta por la que entran cientos de golpe.

   Módulo PURO: sin React, sin red.
   ============================================================================ */
import { claveComparacion } from "./prevuelo.js";

/* Palabras que no distinguen un producto de otro: están en media ferretería. */
const VACIAS = new Set(["DE", "DEL", "LA", "EL", "LOS", "LAS", "Y", "O", "CON", "PARA", "EN", "POR", "A", "X"]);

/* Los trozos que sí dicen algo. Las medidas se conservan —«1/2» frente a «3/4»
   es la diferencia entre dos productos, no ruido— y por eso no se filtran los
   tokens numéricos. */
export function señas(nombre) {
  return claveComparacion(nombre)
    .replace(/["”″]/g, "")
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter((t) => t && !VACIAS.has(t));
}

/* Cuánto se parecen dos nombres, de 0 a 1: cuántas señas comparten sobre el
   total de las que tienen entre los dos (Jaccard). Se eligió por una razón
   concreta: no le importa el ORDEN, y el orden es justo lo que cambia entre
   «UNIÓN 3/4 PRESIÓN» y «UNIÓN PRESIÓN PAVCO 3/4». */
export function parecido(a, b) {
  const sa = new Set(señas(a)), sb = new Set(señas(b));
  if (!sa.size || !sb.size) return 0;
  let comunes = 0;
  for (const t of sa) if (sb.has(t)) comunes++;
  return comunes / (sa.size + sb.size - comunes);
}

/* UNA MEDIDA DISTINTA SON DOS PRODUCTOS. Es la excepción que evita el aviso más
   molesto de todos: «TUBO PVC 1/2» y «TUBO PVC 3/4» comparten casi todas las
   señas y no son el mismo producto ni de lejos. Si los dos declaran medidas y
   NO coinciden, no hay nada que avisar por mucho que se parezcan. */
const RE_MEDIDA = /^\d+(_\d+\/\d+)?(\/\d+)?$|^\d+(\.\d+)?[A-Z]{1,3}$/;
export function medidas(nombre) {
  return señas(nombre).filter((t) => RE_MEDIDA.test(t));
}
export function medidasIncompatibles(a, b) {
  const ma = medidas(a), mb = medidas(b);
  if (!ma.length || !mb.length) return false;
  return !ma.some((x) => mb.includes(x));
}

/* EL UMBRAL, con el número medido y no con uno supuesto.

   Medido contra los 826 productos reales de Ferretería:

     umbral 0,50 → avisa en el 68% · 0,65 → 44% · 0,70 → 30%
     umbral 0,75 → avisa en el 22% · 0,80 → 17% · 0,85 → 6,5%

   Se fija en 0,75 por una razón concreta: el caso que destapó esto —«UNIÓN 3/4
   PRESIÓN» frente a «UNIÓN PRESIÓN PAVCO 3/4»— puntúa exactamente 0,75, así que
   subir más lo dejaría escapar, que es lo único que este aviso tiene que hacer.

   Y UN HALLAZGO QUE NO ESPERABA: ese 22% no es ruido del algoritmo. Al mirar lo
   que avisa son pares reales del mismo producto con marca y sin ella —«LLANA
   LISA 11" ALUMINIO» y «LLANA LISA TRUPER 11" ALUMINIO», «TUBO VENTILACIÓN 4"
   1M» y «TUBO VENTILACIÓN PVC 4" 1M»—. O sea que el catálogo YA tiene esa
   deuda: son ~186 productos con un posible gemelo esperando a que alguien los
   mire. El aviso al crear evita que crezca; limpiarlos es trabajo aparte y sale
   en la vista de «por completar». */
export const UMBRAL = 0.75;

/* ----------------------------------------------------------------------------
   LOS PARECIDOS DE UN PRODUCTO DENTRO DE UN CATÁLOGO.
   Nunca se compara consigo mismo: se excluye por ID permanente, no por nombre
   —que es lo que cambia— ni por posición.
---------------------------------------------------------------------------- */
export function parecidosDe(producto, catalogo, opciones = {}) {
  const { umbral = UMBRAL, tope = 5 } = opciones;
  const nombre = String((producto && producto.nombre) || "").trim();
  if (!nombre) return [];
  const propio = String((producto && producto.idInterno) || "");
  const out = [];
  for (const otro of (catalogo || [])) {
    if (!otro || !otro.nombre) continue;
    if (propio && String(otro.idInterno) === propio) continue;
    if (claveComparacion(otro.nombre) === claveComparacion(nombre)) {
      /* Nombre idéntico: no hace falta medir nada, y es el caso más fuerte. */
      out.push({ producto: otro, parecido: 1, identico: true });
      continue;
    }
    if (medidasIncompatibles(nombre, otro.nombre)) continue;
    const p = parecido(nombre, otro.nombre);
    if (p >= umbral) out.push({ producto: otro, parecido: Math.round(p * 100) / 100, identico: false });
  }
  return out.sort((a, b) => b.parecido - a.parecido).slice(0, tope);
}

/* ----------------------------------------------------------------------------
   EN MASA. Cada fila se compara con el catálogo Y con las filas anteriores de
   la propia tanda: dos líneas gemelas del mismo archivo son el caso que más
   duele, porque entran juntas y nadie las ve.
---------------------------------------------------------------------------- */
export function parecidosEnTanda(entrantes, catalogo, opciones = {}) {
  const base = (catalogo || []).slice();
  const avisos = [];
  for (let i = 0; i < (entrantes || []).length; i++) {
    const p = entrantes[i];
    const hallados = parecidosDe(p, base, opciones);
    if (hallados.length) avisos.push({ linea: i + 1, producto: p, parecidos: hallados });
    base.push(p);
  }
  return { avisos, revisados: (entrantes || []).length, conAviso: avisos.length };
}

/* El texto del aviso. Dice qué se encontró y deja decidir — no recomienda, que
   sería decidir a medias. */
export function legible(hallados, nombre) {
  if (!hallados || !hallados.length) return "";
  const uno = hallados.length === 1;
  return "Antes de guardar: hay " + hallados.length + (uno ? " producto parecido" : " productos parecidos")
    + " a «" + nombre + "». Míralos y decide si es el mismo o uno distinto.";
}
