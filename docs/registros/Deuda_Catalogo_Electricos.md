# Deuda de clasificación — catálogo Eléctricos INEDIT

> **Qué es.** Hallazgos de la auditoría de clasificación (`client/src/lib/clasificacion.js`, señal `duplicadoEntreCategorias`) corrida sobre el catálogo real de Eléctricos (1.441 productos, export del ERP a 2026-07-22). Es **deuda del catálogo para corregir producto por producto** con la edición individual del asistente — no es una tarea de código.
>
> **Cómo leerlo.** Cada caso es un *concepto base* que quedó repartido en varias categorías. El **destino probable** es la categoría mayoritaria (donde vive la mayoría de ese concepto). Las casillas son para ir marcando lo corregido.
>
> **La confianza NO es un veredicto.** `alta` = la categoría de origen es genérica o de material (ELÉCTRICOS, EMT, PVC, NAVIDAD…), que no clasifica — casi seguro mal archivado. `revisar` = ambas categorías parecen tipos legítimos (p. ej. `LÁMPARAS LED` vs `LÁMPARAS SOLARES`): la señal dispara igual, pero **puede ser una distinción real** y la decides tú. Presentar los `revisar` como bugs sería el mismo "número creíble y falso" que evitamos en todo el proyecto.
>
> **Total:** 11 conceptos cruzados (48 productos) + 1 categoría delgada. Pendiente: correr la misma señal contra el export de Ferretería (donde vive la BROCHA original) cuando esté disponible.

## Cruces de alta confianza (categoría de origen genérica/material)

### 1. Concepto «BOMBILLO LED» → destino probable: **BOMBILLOS LED**

- [ ] mover de **[NAVIDAD]** — BOMBILLO LED PROYECTOR NAVIDEÑO E27 5W RGB
- [ ] mover de **[NAVIDAD]** — BOMBILLO LED ROTATIVO E27 3W MULTICOLOR
- [ ] mover de **[ELECTRÓNICA]** — BOMBILLO LED 5V-12V MULTICOLOR

### 2. Concepto «REGLETA ELÉCTRICA» → destino probable: **DUCHA ELÉCTRICA**

- [ ] mover de **[ELÉCTRICOS]** — REGLETA ELÉCTRICA 20A 12UND PLÁSTICA TRANSPARENTE
- [ ] mover de **[ELÉCTRICOS]** — REGLETA ELÉCTRICA 15A 12UND PLÁSTICA TRANSPARENTE
- [ ] mover de **[ELÉCTRICOS]** — REGLETA ELÉCTRICA 15A 2UND PLÁSTICA TRANSPARENTE

> Nota: «DUCHA ELÉCTRICA» sale como destino solo por conteo; probablemente estas regletas merezcan su propia categoría (`REGLETAS`). El punto firme es que **`ELÉCTRICOS` no clasifica** — hay que sacarlas de ahí.

### 3. Concepto «TUBO CONDUIT» → destino probable: **EMT**

- [ ] mover de **[PVC]** — TUBO CONDUIT PVC TIPO LIVIANO 1/2 PLÁSTICO
- [ ] mover de **[PVC]** — TUBO CONDUIT PVC TIPO PESADO 1/2 PLÁSTICO
- [ ] mover de **[PVC]** — TUBO CONDUIT PVC TIPO SEMI-PESADO 1/2 PLÁSTICO
- [ ] mover de **[PVC]** — TUBO CONDUIT PVC TIPO SEMI-PESADO 3/4 PLÁSTICO
- [ ] mover de **[PVC]** — TUBO CONDUIT PVC TIPO PESADO 3/4 PLÁSTICO
- [ ] mover de **[PVC]** — TUBO CONDUIT PVC TIPO PESADO 1" 1/2 PLÁSTICO
- [ ] mover de **[PVC]** — TUBO CONDUIT PVC TIPO SEMI-PESADO 1" PLÁSTICO
- [ ] mover de **[PVC]** — TUBO CONDUIT PVC TIPO PESADO 1" PLÁSTICO
- [ ] mover de **[PVC]** — TUBO CONDUIT PVC TIPO PESADO SCH40 1/2 PLÁSTICO
- [ ] mover de **[PVC]** — TUBO CONDUIT PVC TIPO PESADO SCH40 3/4 PLÁSTICO
- [ ] mover de **[PVC]** — TUBO CONDUIT PVC TIPO PESADO SCH40 1" PLÁSTICO

> `EMT` y `PVC` son **materiales, no categorías** (bug documentado de material-como-categoría). La categoría correcta es `TUBERÍA CONDUIT` (o similar) y el material va al nombre. El destino "EMT" es solo la mayoritaria de ese concepto.

### 4. Concepto «UNIÓN CONDUIT» → destino probable: **EMT**

- [ ] mover de **[PVC]** — UNIÓN CONDUIT PVC SCH40 1/2 PLÁSTICA
- [ ] mover de **[PVC]** — UNIÓN CONDUIT PVC SCH40 3/4 PLÁSTICA
- [ ] mover de **[PVC]** — UNIÓN CONDUIT PVC SCH40 1" PLÁSTICA

### 5. Concepto «CONECTOR TERMINAL» → destino probable: **PVC**

- [ ] mover de **[EMT]** — CONECTOR (TERMINAL) CONDUIT EMT 1" 1/4 GALVANIZADO
- [ ] mover de **[EMT]** — CONECTOR (TERMINAL) CONDUIT EMT 2" GALVANIZADO
- [ ] mover de **[EMT]** — CONECTOR (TERMINAL) CONDUIT EMT 1/2 GALVANIZADO
- [ ] mover de **[EMT]** — CONECTOR (TERMINAL) CONDUIT EMT 3/4 GALVANIZADO
- [ ] mover de **[EMT]** — CONECTOR (TERMINAL) CONDUIT EMT 1" 1/2 GALVANIZADO
- [ ] mover de **[EMT]** — CONECTOR (TERMINAL) CONDUIT EMT 1" GALVANIZADO

### 6. Concepto «CURVA CONDUIT» → destino probable: **EMT**

- [ ] mover de **[PVC]** — CURVA CONDUIT PVC TIPO SEMI-PESADO 1/2 PLÁSTICA
- [ ] mover de **[PVC]** — CURVA CONDUIT PVC TIPO SEMI-PESADO 3/4 PLÁSTICA
- [ ] mover de **[PVC]** — CURVA CONDUIT PVC TIPO SEMI-PESADO 1" PLÁSTICA
- [ ] mover de **[PVC]** — CURVA CONDUIT PVC TIPO PESADO SCH40 3/4 PLÁSTICA
- [ ] mover de **[PVC]** — CURVA CONDUIT PVC TIPO PESADO SCH40 1/2 PLÁSTICA
- [ ] mover de **[PVC]** — CURVA CONDUIT PVC TIPO PESADO SCH40 1" PLÁSTICA

> Casos 3–6: los cuatro son el mismo problema de fondo — `EMT`/`PVC` como categoría. Conviene resolverlos juntos definiendo `TUBERÍA CONDUIT`, `UNIONES CONDUIT`, `CONECTORES CONDUIT`, `CURVAS CONDUIT`.

## Cruces a revisar (ambas categorías parecen legítimas — decides tú)

### 7. Concepto «TEE ELÉCTRICA» → destino probable: **CLAVIJAS**  ·  *revisar*

- [ ] ¿mover de **[MULTITOMA]** a CLAVIJAS? — TEE ELÉCTRICA ESCUALIZABLE CON POLO 3 SALIDAS 15A GRIS
- [ ] ¿mover de **[MULTITOMA]** a CLAVIJAS? — TEE ELÉCTRICA ESCUALIZABLE 3 SALIDAS 15A BLANCA

### 8. Concepto «TOMA INTERRUPTOR» → destino probable: **INTERRUPTORES**  ·  *revisar*

- [ ] ¿mover de **[TOMACORRIENTE]** a INTERRUPTORES? — TOMA + INTERRUPTOR NEGRO - SERENA

### 9. Concepto «PLAFÓN LED» → destino probable: **LÁMPARAS DECORATIVAS**  ·  *revisar*

- [ ] ¿mover de **[PANELES LED]** a LÁMPARAS DECORATIVAS? — PLAFÓN LED REDONDO SOBREPONER SMART HOME LEXMANA 18W

### 10. Concepto «LÁMPARA LED» → destino probable: **LÁMPARAS LED**  ·  *revisar*

- [ ] ¿solar es un tipo propio? — LÁMPARA LED SOLAR ALUMBRADO PÚBLICO BESTER IP65 180W 6500K  *(en LÁMPARAS SOLARES)*
- [ ] LÁMPARA LED SOLAR ALUMBRADO PÚBLICO BESTER IP65 150W 6500K  *(en LÁMPARAS SOLARES)*
- [ ] LÁMPARA LED SOLAR ALUMBRADO PÚBLICO LEXMANA IP65 400W 6500K  *(en LÁMPARAS SOLARES)*
- [ ] LÁMPARA LED SOLAR ALUMBRADO PÚBLICO LEXMANA IP65 200W 6500K  *(en LÁMPARAS SOLARES)*
- [ ] LÁMPARA LED COLGANTE TRIPLE CON BASE LINEAL NEGRA  *(en LÁMPARAS DECORATIVAS)*
- [ ] LÁMPARA LED DECORATIVA SOBREPONER CUADRADOS CONCÉNTRICOS 3 TONOS  *(en LÁMPARAS DECORATIVAS)*
- [ ] LÁMPARA LED DECORATIVA SOBREPONER REDONDOS CONCÉNTRICOS 3 TONOS  *(en LÁMPARAS DECORATIVAS)*

> Probable **falso positivo** de la señal: `SOLAR` y `DECORATIVA` son distinciones de tipo, no variantes. Aquí lo más seguro es **dejar como está**.

### 11. Concepto «REFLECTOR LED» → destino probable: **REFLECTORES LED**  ·  *revisar*

- [ ] ¿solar es un tipo propio? — REFLECTOR LED SOLAR LEXMANA IP65 400W 6500K  *(en REFLECTORES SOLARES)*
- [ ] REFLECTOR LED SOLAR LEXMANA IP65 100W 6500K  *(en REFLECTORES SOLARES)*
- [ ] REFLECTOR LED SOLAR IP65 400W 6500K  *(en REFLECTORES SOLARES)*
- [ ] REFLECTOR LED SOLAR LEXMANA IP65 200W 6500K  *(en REFLECTORES SOLARES)*
- [ ] REFLECTOR LED SOLAR IP65 100W 6500K  *(en REFLECTORES SOLARES)*

> Mismo caso que el 10: `SOLAR` vs no-solar es casi seguro una distinción legítima. Probablemente **dejar como está**.

## Categoría delgada (pocos productos → ¿categoría real?)

- **[PROGRAMADORES]** (2 productos): PROGRAMADOR DIGITAL SEMANAL 30A 80-250V, PROGRAMADOR DIGITAL 24/7 15A 125V

> Dos productos no es necesariamente un error; solo vale la pena confirmar que `PROGRAMADORES` es una categoría que se quiere mantener y no algo que encaje en `CONTROL` o similar.
