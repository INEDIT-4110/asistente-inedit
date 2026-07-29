/* ============================================================================
   PLANTILLAS DE LISTA (v2) — generación y lectura.
   ----------------------------------------------------------------------------
   Una sola fuente para las dos puntas: lo que se ENTREGA al usuario y lo que se
   LEE cuando lo devuelve. Si mañana cambian las columnas o los ejemplos, cambian
   en los dos lados a la vez y el detector de ejemplos no se queda viejo.
   ============================================================================ */

export const HOJA_LISTA = "LISTA";
export const HOJA_INSTRUCCIONES = "INSTRUCCIONES";

/* Columnas base y las 5 de precio (solo en el plan con calculadora). */
export const COLUMNAS_BASE = [
  "DESCRIPCION", "CATEGORIA", "FAMILIA", "MARCA", "MODELO",
  "USO_APLICACION", "SKU_PROVEEDOR", "CODIGO_BARRAS", "ENLACE", "CANTIDAD_INICIAL",
];
export const COLUMNAS_PRECIO = [
  "COSTO_SIN_IVA", "IVA_PROVEEDOR_%", "FLETE_UNIDAD", "MERMA_%", "MARGEN_OBJETIVO_%",
];

/* Sinónimos de cada columna: se aceptan los nombres v2 Y los antiguos, para que
   un archivo viejo siga leyéndose. */
const ALIAS = {
  descripcion: ["DESCRIPCION", "Descripcion", "descripción", "Descripción", "descripcion"],
  categoria: ["CATEGORIA", "Categoria", "Categoría", "CATEGORÍA"],
  familia: ["FAMILIA", "Familia"],
  marca: ["MARCA", "Marca"],
  modelo: ["MODELO", "Modelo"],
  uso: ["USO_APLICACION", "USO", "Uso"],
  sku: ["SKU_PROVEEDOR", "SKU", "Sku"],
  codigoBarras: ["CODIGO_BARRAS", "CodigoBarras", "CÓDIGO_BARRAS", "CodigoDeBarras"],
  enlace: ["ENLACE", "Enlace", "URL", "Url"],
  cantidadInicial: ["CANTIDAD_INICIAL", "CANTIDAD", "Cantidad", "STOCK", "Stock", "EXISTENCIAS", "Existencias"],
  costoSinIva: ["COSTO_SIN_IVA", "COSTO", "Costo"],
  /* Fase 6.5: PRECIO DE VENTA — SEPARADO del costo a propósito. Es precio al
     público, NUNCA un costo: no se mapea a `costoSinIva` ni entra a la
     calculadora como costo (daría márgenes equivocados). Se lee para (a)
     detectar "mismo nombre, precio distinto" en el pre-vuelo y (b) guardarse
     tal cual como precio del producto en la importación. */
  precioVenta: ["PRECIO_VENTA", "PrecioVenta", "PRECIO_DE_VENTA", "PRECIO VENTA", "PRECIO", "Precio", "PVP"],
  ivaProveedor: ["IVA_PROVEEDOR_%", "IVA_PROVEEDOR", "IVA"],
  fleteUnidad: ["FLETE_UNIDAD", "FLETE", "Flete"],
  merma: ["MERMA_%", "MERMA", "Merma"],
  margenObjetivo: ["MARGEN_OBJETIVO_%", "MARGEN", "Margen"],
};

function celda(fila, campo) {
  for (const nombre of ALIAS[campo] || []) {
    if (Object.prototype.hasOwnProperty.call(fila, nombre)) {
      const v = fila[nombre];
      if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
    }
  }
  return "";
}

/* Fila de pistas y nota al pie de la plantilla: son estructura, no productos. */
function esFilaEstructural(desc) {
  const d = String(desc || "").trim();
  return d.startsWith("★") || d.startsWith("↑") || d.startsWith("→");
}

/* ---------------------------------------------------------------------------
   EJEMPLOS DE LA PLANTILLA — una sola constante.
   La usan el generador (para escribirlos) y el pre-vuelo (para detectarlos si
   el usuario no los borró). El bug que evita: son productos con pinta
   perfectamente real, así que NINGÚN patrón los distingue de los legítimos.
--------------------------------------------------------------------------- */
export const EJEMPLOS = [
  { DESCRIPCION: 'Tubería Novafort S8 6m PVC PAVCO 4"-20"', CATEGORIA: "TUBERÍA SANITARIA", FAMILIA: "PLOMERÍA Y TUBERÍA", MARCA: "PAVCO", MODELO: "NOVAFORT S8", USO_APLICACION: "Alcantarillado", COSTO_SIN_IVA: 7500, "MARGEN_OBJETIVO_%": 30 },
  { DESCRIPCION: 'Codo campana x campana 4" PVC', CATEGORIA: "CODOS", FAMILIA: "PLOMERÍA Y TUBERÍA", MARCA: "", MODELO: "", USO_APLICACION: "", COSTO_SIN_IVA: 3200, "MARGEN_OBJETIVO_%": 35 },
  { DESCRIPCION: 'Brocha Goya 2" cerda natural', CATEGORIA: "BROCHAS", FAMILIA: "PINTURAS", MARCA: "GOYA", MODELO: "", USO_APLICACION: "Pintura", COSTO_SIN_IVA: 4800, "MARGEN_OBJETIVO_%": 40 },
  { DESCRIPCION: "Válvula llenado universal Plus Grival", CATEGORIA: "VÁLVULAS", FAMILIA: "PLOMERÍA Y TUBERÍA", MARCA: "GRIVAL", MODELO: "PLUS", USO_APLICACION: "Sanitario", COSTO_SIN_IVA: 18000, "MARGEN_OBJETIVO_%": 30 },
  { DESCRIPCION: "Panel LED redondo incrustar 18W 6500K", CATEGORIA: "PANELES LED", FAMILIA: "ILUMINACIÓN", MARCA: "", MODELO: "", USO_APLICACION: "", COSTO_SIN_IVA: 7500, "MARGEN_OBJETIVO_%": 30 },
  { DESCRIPCION: "Bombillo LED E27 9W 6500K Lexmana", CATEGORIA: "BOMBILLOS LED", FAMILIA: "ILUMINACIÓN", MARCA: "LEXMANA", MODELO: "", USO_APLICACION: "", COSTO_SIN_IVA: 6900, "MARGEN_OBJETIVO_%": 30 },
];

export const DESCRIPCIONES_EJEMPLO = EJEMPLOS.map((e) => e.DESCRIPCION);

/* ---------------------------------------------------------------------------
   ELEGIR HOJA — regla explícita. "La primera hoja" es exactamente lo que hacía
   que se leyera INSTRUCCIONES en vez de LISTA.
     1) una hoja llamada LISTA
     2) la primera con una columna de descripción reconocible
     3) si solo hay una hoja, esa
     4) si no, error claro — nunca adivinar
   INSTRUCCIONES no se elige automáticamente en ningún caso.
--------------------------------------------------------------------------- */
export function elegirHoja(libro, XLSX) {
  const nombres = (libro && libro.SheetNames) || [];
  if (!nombres.length) return { error: "El archivo no tiene ninguna hoja." };

  const porNombre = nombres.find((n) => n.trim().toUpperCase() === HOJA_LISTA);
  if (porNombre) return { hoja: porNombre };

  const candidatas = nombres.filter((n) => n.trim().toUpperCase() !== HOJA_INSTRUCCIONES);
  for (const n of candidatas) {
    const filas = XLSX.utils.sheet_to_json(libro.Sheets[n], { defval: "" });
    if (filas.length && ALIAS.descripcion.some((a) => Object.prototype.hasOwnProperty.call(filas[0], a))) {
      return { hoja: n };
    }
  }
  /* La regla 3 mira el TOTAL de hojas del archivo, no las candidatas: si se
     contaran las candidatas, un archivo de dos hojas (INSTRUCCIONES + basura)
     parecería de una sola y se acabaría leyendo la basura. Con una única hoja
     no hay nada que elegir y se intenta; el pre-vuelo avisará si sale vacía. */
  if (nombres.length === 1) return { hoja: nombres[0] };
  return { error: "No encontré una hoja «LISTA» ni ninguna con columna DESCRIPCION. Usa la plantilla de lista." };
}

/* Lee el libro y devuelve filas estructuradas. Las columnas se conservan vivas:
   las de clasificación se pasarán a la IA como datos ya dados (Fase 2b) y las de
   precio alimentarán la calculadora (Fase 4). */
export function leerLibro(libro, XLSX) {
  const elegida = elegirHoja(libro, XLSX);
  if (elegida.error) return { error: elegida.error };
  const crudas = XLSX.utils.sheet_to_json(libro.Sheets[elegida.hoja], { defval: "" });
  const filas = [];
  for (const r of crudas) {
    const descripcion = celda(r, "descripcion");
    if (esFilaEstructural(descripcion)) continue; // pistas y nota al pie
    if (!descripcion && !Object.values(r).some((v) => String(v).trim())) continue; // fila en blanco
    filas.push({
      descripcion,
      categoria: celda(r, "categoria"), familia: celda(r, "familia"),
      marca: celda(r, "marca"), modelo: celda(r, "modelo"), uso: celda(r, "uso"),
      sku: celda(r, "sku"), codigoBarras: celda(r, "codigoBarras"), enlace: celda(r, "enlace"),
      cantidadInicial: celda(r, "cantidadInicial"), // Fase 6: conteo inicial opcional
      precioVenta: celda(r, "precioVenta"),         // Fase 6.5: precio de venta (NO costo)
      precio: {
        costoSinIva: celda(r, "costoSinIva"), ivaProveedor: celda(r, "ivaProveedor"),
        fleteUnidad: celda(r, "fleteUnidad"), merma: celda(r, "merma"),
        margenObjetivo: celda(r, "margenObjetivo"),
      },
      origen: "excel",
    });
  }
  return { hoja: elegida.hoja, filas };
}

/* Una línea escrita a mano en el área de texto es una fila mínima: así el
   pre-vuelo y el bucle ven UNA sola lista, venga de donde venga. */
export function filaDesdeTexto(linea) {
  return {
    descripcion: String(linea || "").trim(),
    categoria: "", familia: "", marca: "", modelo: "", uso: "",
    sku: "", codigoBarras: "", enlace: "", cantidadInicial: "", precioVenta: "",
    precio: { costoSinIva: "", ivaProveedor: "", fleteUnidad: "", merma: "", margenObjetivo: "" },
    origen: "texto",
  };
}

/* Contenido de la hoja INSTRUCCIONES, según el plan (con o sin precio). */
export function instrucciones(conPrecio) {
  const l = [
    ["SISTEMA INEDIT — PLANTILLA DE LISTA PARA LA IA" + (conPrecio ? " (plan con calculadora)" : "")],
    [],
    ["Entre más columnas llenes, MENOS adivina la IA — y MENOS créditos gastas."],
    [],
    ["Cómo funciona"],
    ["Cada fila es UN producto. La única columna obligatoria es DESCRIPCION. Lo demás es opcional, pero cada dato evita una pregunta de la IA."],
    ["Escribe en la hoja «LISTA». Los ejemplos son reales: bórralos y pon los tuyos, o úsalos de guía."],
    [],
    ["La regla del texto breve"],
    ["DESCRIPCION tiene un MÁXIMO de 80 caracteres. Un texto claro y corto se procesa mejor, más rápido y más barato."],
    ['Muy corto → «BROCHA» (la IA pregunta 5 cosas).'],
    ['Bien → «Brocha Goya 2" cerda natural» + categoría BROCHAS + familia PINTURAS (la IA no pregunta nada).'],
    ['Demasiado → «brocha marca goya de dos pulgadas con cerda natural ideal para pintar paredes y…» (gasta de más).'],
  ];
  if (conPrecio) {
    l.push([], ["Las columnas de precio"],
      ["Al final hay 5 columnas de PRECIO, todas opcionales. Si pones costo y margen, la calculadora saca el precio en el mismo lote. Si las dejas vacías, el producto se crea sin precio."]);
  }
  return l;
}

/* Fila de pistas que encabeza la hoja LISTA. */
export function filaPistas(conPrecio) {
  const f = {
    DESCRIPCION: "★ obligatoria · máx 80", CATEGORIA: "recomendada", FAMILIA: "recomendada",
    MARCA: "opcional", MODELO: "opcional", USO_APLICACION: "opcional",
    SKU_PROVEEDOR: "opcional", CODIGO_BARRAS: "opcional", ENLACE: "opcional",
  };
  if (conPrecio) for (const c of COLUMNAS_PRECIO) f[c] = "precio · opcional";
  return f;
}

export function columnasDe(conPrecio) {
  return conPrecio ? [...COLUMNAS_BASE, ...COLUMNAS_PRECIO] : COLUMNAS_BASE;
}

/* Filas de la hoja LISTA: pistas + ejemplos + nota al pie. */
export function filasListaPlantilla(conPrecio) {
  const cols = columnasDe(conPrecio);
  const limpiar = (e) => { const o = {}; for (const c of cols) o[c] = e[c] !== undefined ? e[c] : ""; return o; };
  const pie = {}; for (const c of cols) pie[c] = "";
  pie.DESCRIPCION = "↑ EJEMPLOS reales: bórralos y escribe tu lista. Solo DESCRIPCION es obligatoria.";
  return [filaPistas(conPrecio), ...EJEMPLOS.map(limpiar), pie];
}
