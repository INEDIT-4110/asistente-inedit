---
name: clasificacion-inedit
description: Reglas de clasificación (familia/categoría), disciplina de sinónimos y construcción de referencia del Sistema INEDIT. Úsala cuando trabajes en algo que decide en qué familia o categoría entra un producto, cuando toques el diccionario/sinónimos de App.jsx, cuando construyas la lógica de "reutilizar antes de inventar", cuando agrupes pendientes para resolución masiva, o cuando trabajes en auditarCatalogo(). NO es el prompt del asistente en producción (eso es RULE_BASE en App.jsx, no se toca desde aquí) — es la guía para que TÚ, programando, no reintroduzcas los bugs que ya conocemos.
---

# Clasificación INEDIT — guía operativa para Code

Destilado de `docs/SISTEMA_MAESTRO_V1.md` (documento fuente, V1, vivo — partes IV, V, VII, IX, X, XVIII y XIX están en reforma activa a la fecha de esta skill). Esta skill NO reemplaza al documento fuente: da lo estable para actuar sin abrirlo, y te dice exactamente cuándo sí tienes que abrirlo.

## Cómo está organizada esta skill (léelo antes de usar el resto)

El propio Sistema Maestro separa sus reglas en dos categorías, y esta skill respeta esa misma separación:

- **§1 — Estables (Parte I, III, XVII).** Estas partes NO están en la lista de reforma activa. Además, la Parte I las declara **principios fundacionales "intocables"**: ningún cambio al estándar puede contradecirlas. Aplícalas directo, sin releer el documento fuente cada vez.
- **§2 — En reforma (Parte IV, VI/VII, X).** Estas SÍ están en revisión activa ahora mismo. Los detalles finos pueden cambiar. Para cualquier caso límite en estos temas, **verifica contra `docs/SISTEMA_MAESTRO_V1.md` antes de aplicar** — no confíes en un resumen memorizado de esta skill para el detalle fino.
- **§3 — Ya implementado y probado.** Lo que hoy vive en `RULE_BASE` (`client/src/App.jsx`) y pasó las 36 pruebas de `validador_v6.js`. Es la verdad operativa de lo que el asistente hace en producción, distinta del texto narrativo del documento.

> **Nota (Fase 4c):** la higiene de clasificación —detectar el mismo concepto base en categorías distintas (el cazador del bug BROCHA), categorías genéricas/material, categorías delgadas— vive en `client/src/lib/clasificacion.js` (`auditarClasificacion`), **aparte** de `auditarCatalogo` (que es higiene de FORMATO y está congelada). La prevención en el origen (booleanos `categoriaNueva`/`familiaNueva` + preguntar antes de crear) también es de esa fase. Casos dorados en `test_clasificacion.js`.

**Si algo de §1/§2 contradice lo que ves en §3 (el código real), o el documento fuente cambió y esta skill quedó vieja: dilo explícitamente en tu respuesta, no lo resuelvas solo.** El Sistema Maestro lo mantiene Sebastián en el chat de análisis; tú avisas la discrepancia, él decide.

---

## §1 · Reglas estables — aplícalas directo

**El flujo nunca cambia de orden:** clasificar → nombrar → codificar (IN-01-07). Ningún paso se salta.

**La categoría clasifica, NO describe (IN-03-03).** Nombra un *tema* (`TUBERÍA SANITARIA`, `PANELES LED`), nunca un rasgo del producto. Un adjetivo (`corrugada`, `universal`, `frameless`) va en el **nombre** del producto, jamás en el nombre de la categoría. Si ves una categoría con un adjetivo colgando, es un bug de clasificación, no una categoría legítima nueva.

**Cada producto vive en una única categoría; cada categoría en una única familia (IN-03-01, IN-03-02).** Sin excepciones, sin "un poco en cada una".

**Las familias agrupan por naturaleza, nunca de forma genérica (norma de Parte III).** `ELÉCTRICOS` o `FERRETERÍA` como nombre de familia es inválido — no agrupa nada útil. Si el código alguna vez sugiere una familia así de amplia, es el mismo error que ya se corrigió una vez en el catálogo real.

**Cada submarca tiene su propio conjunto de familias y categorías, bajo la misma gobernanza (norma de Parte III).** Nunca mezclar el catálogo de una submarca con el de otra al proponer o buscar clasificación.

**Una variante o un rango NUNCA crean categoría nueva (IN-03-07).** Un panel de 12W y uno de 24W son la misma categoría; una tubería de 4" a 20" es un solo producto, no una familia de tamaños. (El detalle fino de variante-discreta-vs-rango vive en la Parte X, que **está en reforma** — para casos límite, ver §2.)

**Regla de oro contra el bug real que ya vivimos (BROCHA en dos familias):** antes de proponer una familia o categoría nueva, **busca primero si ya existe una que sirva** en ese negocio. Si existe, se reutiliza — no se crea una gemela. Si hay duda genuina entre reutilizar y crear, se pregunta; nunca se decide en silencio. Esto no es una sugerencia de estilo: es la aplicación directa de IN-03-01 + IN-03-04 (no categorías duplicadas ni equivalentes con nombre distinto).

### Disciplina de sinónimos (Parte XVII — estable, no está en reforma)

- **El reconocimiento va antes de clasificar (Regla 4):** todo término coloquial se traduce a su forma canónica primero; solo el canónico se almacena. El sinónimo nunca se guarda como categoría ni como nombre.
- **Un producto propio NUNCA es sinónimo de otro producto propio.** Esta es la regla que ya rompió el asistente varias veces antes de v6 (`LÁMPARA` ≠ `BOMBILLO` ≠ `BALA LED`; `ALAMBRE` ≠ `CABLE`; `MULTITOMA` ≠ `EXTENSIÓN` ≠ `REGLETA LED`; `TOMACORRIENTE` ≠ `CLAVIJA`; `INTERRUPTOR` ≠ `BREAKER` ≠ `SWITCH`). Si vas a tocar el mapeo de sinónimos, contrasta contra esta lista antes de mover algo.
- **Ante ambigüedad real, se pregunta — nunca se adivina (Regla 6).** "lámpara" con atributos de foco, "enchufe", "regleta", "switch", "conductor", "luz" sola: todos disparan pregunta, no clasificación automática.
- **Un sinónimo mapea a un solo canónico.** Si una palabra podría servir para dos, es término ambiguo, no sinónimo de ambos.
- **Sinónimos nuevos se aprueban por gobernanza (Regla 5), no se agregan sin más.** Igual que una abreviatura nueva.
- **El mapa de sinónimos es propio de cada submarca** (igual que familias/categorías) — el vocabulario de Ferretería no es el de Eléctricos.

---

## §2 · En reforma activa — verifica en vivo, no confíes en un resumen

Estas partes están siendo reescritas ahora mismo. Lo que sigue es solo orientación de dónde mirar, **no la regla final**:

- **Parte IV — orden de segmentos del nombre.** El orden documentado hoy va del atributo más fijo al más variable (categoría/producto base → tipo/descriptor → forma → instalación → marca → modelo → medida/rango → potencia/voltaje → serie → material → color → tono de luz), pero **está en reforma** — antes de programar algo que dependa del orden exacto, confirma contra `docs/SISTEMA_MAESTRO_V1.md` que sigue vigente.
- **Parte VII (diccionario/abreviaturas) y Parte VI (referencia).** La tabla de traducción segmento→abreviatura (2 letras por fonética, siglas ≤3 se conservan, números sin unidad, Kelvin a 2 dígitos, Ñ conservada) **ya está implementada y probada** en `RULE_BASE` — para el código, trátala como estable vía §3. Pero si el documento fuente cambia esta lógica, prevalece lo que Sebastián confirme, no lo que quedó escrito aquí.
- **Parte X — variante discreta vs. rango.** La distinción fina (cuándo algo es "un producto que abarca un rango" vs. "productos separados") está en reforma. Para casos límite, no la resuelvas solo con la regla general de §1 — confirma.

---

## §3 · Ya implementado y probado — la verdad operativa

Esto vive en `RULE_BASE` (`client/src/App.jsx`) y pasa las 36 pruebas de `validador_v6.js`. Es lo que el asistente hace hoy en producción, no una aspiración:

- **Referencia = espejo del nombre**, mismo orden, guiones, sin espacios. Abreviatura estándar: 2 letras por fonética; siglas ya cortas (≤3 letras: `PVC`, `EMT`, `ECO`) se conservan tal cual.
- **Valores numéricos sin unidad en la referencia** (`18W`→`18`, `6M`→`6`); la unidad vive en el nombre. Kelvin siempre a 2 dígitos (`1500K`→`15`). Fracciones (`1/2`), rangos con barra (`4"-20"`→`4/20`) y medidas compuestas (`6x1`, `3x8+8`) se conservan tal cual.
- **La Ñ se conserva** en la referencia (`UÑA`→`UÑ`); solo se quitan tildes.
- **Regla de posición del diccionario:** una misma abreviatura puede repetirse entre *tipos* distintos de segmento (`AL` = Alambre al inicio, Adler en marca, Aluminio en material), pero nunca dentro del *mismo* tipo — de ahí que Bala LED sea `BA` (no `BL`, que ya es Bombillo LED).
- **Diccionario calibrado contra el catálogo real de 1.441 productos** — antes de proponer una abreviatura nueva, revisa si ya existe una convención real que la use.

---

## §4 · Conocimiento de dominio fijo — verificado contra el catálogo real

Hechos del producto, no del código. Se registran aquí porque un chequeo de coherencia
que los ignore da falsos positivos, y porque quien clasifique sin saberlos inventará
distinciones que el mostrador no usa.

- **CODO = 90° · SEMICODO = 45°.** No son variantes del mismo accesorio ni sinónimos:
  son ángulos distintos y piezas distintas. Aplica a **las dos** categorías de tubería
  PVC —`ACCESORIOS TUBERÍA PVC PRESIÓN` y `ACCESORIOS TUBERÍA PVC SANITARIO`—, verificado
  en el archivo real; si aparecen en ventilación, rige igual. Consecuencia práctica: un
  chequeo que los trate como duplicados por parecerse en el nombre está equivocado, y
  fusionar sus categorías perdería el ángulo, que es justo lo que el cliente pide.
- **Abreviaturas fijadas de estos dos:** `CODO = CD`, `SEMICODO = SM`. La `SM` costó una
  corrección: el catálogo tenía 7 referencias con `SC` frente a 2 con `SM`, y el archivo
  del ERP 11 con `SM` frente a 2 con `SC` — la misma palabra con dos abreviaturas en las
  dos bases, que es exactamente lo que IN-05-05 prohíbe. Unificado a `SM` (2026-08-03).
- **Canal de aguas lluvias ≠ tubería sanitaria.** La canaleta recoge lluvia en cubierta;
  la sanitaria conduce aguas residuales dentro de la edificación. Subsistemas distintos,
  góndolas distintas. Las marcas reales en Colombia son **Amazonas** (línea PAVCO) y
  **Raingo** — ojo: en las listas de proveedor aparece escrito «Raygo», que es errata.
- **Accesorio de baño ≠ accesorio de tubería.** El accesorio de tubería empalma red
  (codo, yee, unión). El de baño es pieza del aparato: árbol de llenado o descarga,
  acople sanitario, asiento de cisterna. Un plomero los compra en momentos distintos.
  La grifería (mezcladores, llaves de mesa, registros) es una tercera cosa.

---

## Checklist rápido — antes de tocar algo de clasificación

1. ¿Estoy por crear una familia/categoría nueva? → Busca primero si ya existe una que sirva en ESTE negocio. Si hay duda, pregunta; no decidas en silencio.
2. ¿El nombre que estoy por poner en una categoría tiene un adjetivo (corrugada, universal...)? → Va en el producto, no en la categoría.
3. ¿Estoy tocando el mapa de sinónimos? → Verifica contra la lista de "producto propio nunca es sinónimo de otro" antes de mover algo.
4. ¿El caso toca orden del nombre, tabla de abreviaturas fina, o variante-vs-rango? → Eso está en reforma (§2): confirma contra el documento fuente, no apliques de memoria.
5. ¿Encontraste una discrepancia entre esta skill y el documento fuente o el código real? → Repórtalo explícitamente, no lo resuelvas por tu cuenta.
