/* ============================================================================
   LA GUÍA — por dónde empezar, según lo que quieras hacer.
   ----------------------------------------------------------------------------
   Distinta del ESTRENO, y a propósito: el estreno se deduce del estado del
   negocio y desaparece cuando ya no hace falta. Esto es permanente, porque a
   los seis meses entra alguien nuevo al mostrador y necesita lo mismo que
   necesitó el primero.

   ES CONTENIDO, NO LÓGICA. Sin estado, sin condiciones, sin nada que pueda
   romperse: así se corrige el texto sin tocar código que se pueda romper, y se
   traduce a otro negocio cambiando datos. Si algún día una entrada necesita un
   `if`, esa entrada está mal escrita.
   ============================================================================ */

export const TAREAS = [
  {
    id: "crear",
    titulo: "Crear un producto",
    cuando: "Llegó algo nuevo y hay que meterlo al catálogo.",
    pasos: [
      "Descríbelo en el chat como se lo dirías a un compañero: «tubo pvc presión de media».",
      "Mira el nombre y la referencia que propone. Si algo no cuadra, díselo ahí mismo.",
      "Si la categoría es nueva, apruébala, renómbrala o fúndela con una que ya tengas.",
      "Ponle precio con la calculadora, o escríbelo directo si ya lo tienes decidido.",
    ],
    ojo: "Si el asistente avisa de que hay un producto parecido, míralo antes de guardar: puede ser el mismo con otra marca.",
  },
  {
    id: "editar",
    titulo: "Corregir un producto",
    cuando: "Está mal escrito, le falta la marca, o el precio cambió.",
    pasos: [
      "Búscalo por nombre, referencia o código de barras.",
      "«Editar» si sabes exactamente qué cambiar; «Editar con el asistente» si quieres que lo reconstruya con el estándar.",
      "Mira el antes/después: dice campo por campo qué se mueve.",
      "Confirma. Queda en el historial y se puede revertir.",
    ],
    ojo: "El precio se edita como un campo más. La calculadora es para recalcular con margen, no para corregir un número que ya sabes.",
  },
  {
    id: "auditar",
    titulo: "Revisar el catálogo",
    cuando: "Cada tanto, o cuando algo se ve raro.",
    pasos: [
      "Pulsa «Auditar catálogo» y espera a que termine de revisarlo entero.",
      "Agrupa por tipo de hallazgo: los del mismo tipo suelen tener la misma causa.",
      "Lo que sea uniforme —la misma familia mal escrita en veinte productos— se corrige de una vez.",
      "Lo que sea distinto en cada uno, uno a uno, con los dos botones de cada fila.",
    ],
    ojo: "«Por completar» arriba del catálogo enseña lo que falta sin tener que auditar: sin precio, sin marca, con algo que revisar.",
  },
  {
    id: "importar",
    titulo: "Subir una lista",
    cuando: "Tienes un Excel del proveedor o del ERP.",
    pasos: [
      "Descarga la plantilla, o exporta lo que ya tienes si vas a corregir algo existente.",
      "Llena las columnas. La de ID se deja VACÍA para productos nuevos.",
      "Sube el archivo y LEE LA VISTA PREVIA: dice cuántos entran, cuántos se actualizan y cuáles esperan.",
      "Aprueba ahí mismo las categorías nuevas que traiga.",
      "Aplica: solo entonces se escribe algo en el catálogo.",
    ],
    ojo: "Si exportas y vuelves a subir, la columna ID hace que cada fila encuentre su producto en vez de duplicarlo. No la borres.",
  },
];

/* Ayuda corta, la que va JUNTO al botón. Nadie busca ayuda de algo que no sabe
   que existe, así que la explicación tiene que estar donde está la función. */
export const AYUDAS = {
  "importar-estructurado": "Sube un Excel. Antes de escribir nada te enseña qué va a pasar.",
  "plantilla": "Baja el archivo vacío con las columnas correctas.",
  "exportar-todo": "Baja tu catálogo. Lleva el ID, así que lo puedes volver a subir corregido.",
  "solo-cambiado": "Solo lo que cambió desde la última vez que exportaste — para actualizar el ERP sin comparar todo.",
  "historial": "Quién cambió qué y cuándo. Cada cambio se puede deshacer.",
  "cambiar-grupo": "Corrige el mismo campo en muchos productos a la vez. Te enseña cuáles antes de tocarlos.",
  "auditar": "Busca errores de formato y de clasificación en todo el catálogo.",
  "papelera": "Lo borrado se guarda 15 días por si te arrepientes.",
};

export function tarea(id) { return TAREAS.find((t) => t.id === id) || null; }
