# Registro de Mejoras — Sistema INEDIT · v6

*Versión del registro (una por feedback/entrega). El sistema, el proyecto y el asistente siguen en **V1**.*
*Esta versión documenta la **aplicación completa del lote v6 al asistente**: corrección de la Ñ y de los sinónimos, calibración del diccionario y del validador contra el **catálogo real (1.441 productos)** y contra **productos reales buscados en internet**, tres funciones nuevas, y el rediseño de la interfaz. Todo lo aplicado fue verificado con una batería de **36 pruebas automatizadas (36 ✓ / 0 ✗)** y con la **auditoría del catálogo real**.*

---

## 1. Correcciones de fondo aplicadas (las 3 pendientes + 2 halladas en esta ronda)

| # | Corrección | Estado | Cómo quedó implementada |
|---|---|---|---|
| 1 | **Ñ conservada** (revertir Ñ→N) | ✅ Aplicada | La regla canónica del sistema es **conservar la Ñ** (UÑA→**UÑ**); el asistente hacía lo contrario en cuatro puntos y todos se corrigieron: el segundo ejemplo canónico (ahora **MA-UÑ-16-MD**, "UÑ uña con la Ñ CONSERVADA"), la regla de caracteres ("A-Z **CON LA Ñ CONSERVADA**, sin tildes"), el comentario del validador y el chequeo mismo (ahora solo las **tildes** advierten; la Ñ pasa y el patrón de abreviaturas acepta `[A-ZÑ]`). **Nota de trazabilidad:** los ítems 9 y 10 del Registro v5 documentaban el criterio contrario (Ñ→N); esta versión los **deroga**. Verificado: el catálogo real de Eléctricos tiene 0 referencias con Ñ, así que la corrección aplica hacia adelante sin tocar dato vivo. |
| 2 | **Sinónimos de BOMBILLO depurados** | ✅ Aplicada | Se eliminaron **"lámpara E27"** y **"luz"** de la línea de sinónimos. Quedan solo **foco/bombilla → BOMBILLO**. LÁMPARA es producto propio (LÁMPARAS LED ×47, DE MESA ×8, DECORATIVAS ×7, SOLARES ×4 en el catálogo real; códigos LL/LD/LM del propio diccionario), y "luz" sola nunca identifica un producto. |
| 3 | **Bala LED integrada** | ✅ Aplicada | **BA = Bala LED** y **MB = Mini bala LED** entran al diccionario de producto base, con la regla explícita de que bala y mini bala **jamás** son sinónimo de bombillo (categoría propia: de piso, cuadrada, redonda, mini). La **colisión BL** del catálogo real (11 referencias de bala usan `BL-`, que es Bombillo LED) queda documentada como hallazgo de migración en §8: hacia adelante, bala = BA. |
| 4 | **"multitoma/extensión/zapatilla → REGLETA" (invertido)** — *hallazgo nuevo de esta ronda* | ✅ Aplicada | El sinónimo estaba **al revés**: MULTITOMA es la categoría real (29 productos, referencias `MT-`, y "MT Multitoma" ya estaba en el diccionario), mientras que **REGLETA en Eléctricos es una luminaria** (p. ej. `RG-110-1,20-AR-65` = REGLETA LED). Además **EXTENSIÓN es producto propio** (8 referencias reales `ET-`: cable largo con toma en el extremo). Corrección: **zapatilla → MULTITOMA**; "regleta" pasa a **término ambiguo** con pregunta (¿multitoma o regleta LED?); **ET Extensión** entra al diccionario. |
| 5 | **"alambre/conductor/cordón → CABLE" eliminado** — *hallazgo nuevo de esta ronda* | ✅ Aplicada | **ALAMBRE** (conductor **sólido**, 52 productos reales, `AL-`) y **CABLE** (conductor **trenzado/flexible**, 129 productos, `CB-`) son productos distintos — el propio diccionario ya los separaba (AL/CB) y el sinónimo lo contradecía. Corrección: queda **cordón/dúplex → CABLE**; "conductor" pasa a **término ambiguo** con pregunta (¿alambre o cable?). |

## 2. Regla nueva embebida: "un producto propio nunca es sinónimo de otro" + términos ambiguos

Se añadió a la base de reglas un bloque explícito que generaliza el patrón de errores 2–5: **LÁMPARA ≠ BOMBILLO ≠ BALA LED**; **ALAMBRE ≠ CABLE**; **MULTITOMA ≠ EXTENSIÓN ≠ REGLETA LED**; **TOMACORRIENTE (hembra, de pared) ≠ CLAVIJA (macho, del cable)**; **INTERRUPTOR (suiche de pared) ≠ BREAKER (protección) ≠ SWITCH (componente electrónico de pines)**. Y una lista de **términos ambiguos que disparan pregunta con botones, nunca adivinanza**: "lámpara" con atributos de foco (E27, 9W), "enchufe", "regleta", "switch", "conductor", "luz". También se retiró "enchufe" y "switch" de los mapeos directos por esta razón (el catálogo real tiene CLAVIJAS ×44 y SWITCH de electrónica ×25 como productos propios).

## 3. Diccionario calibrado con el catálogo real

Las entradas nuevas no se inventaron: se extrajeron los **prefijos ya en uso** en las 1.441 referencias reales y se desambiguó donde había choque **dentro del mismo tipo** (la regla de posición solo permite repetir entre tipos distintos):

| Nueva entrada | Criterio |
|---|---|
| **BA** Bala LED · **MB** Mini bala LED | MB ya se usa (×4); BL estaba tomado por Bombillo LED → bala pasa a BA hacia adelante. |
| **CV** Clavija · **CU** Curva conduit | El catálogo real usa CV para clavijas (×11); la Curva (que tenía CV en el diccionario) pasa a CU. |
| **TA** Tablero | El catálogo usa TB (×21) pero TB es Tubo conduit (colisión real activa) → tablero = TA hacia adelante. |
| **PR** Portalámparas · **PI** Pila | Ambos usaban PL en el catálogo (×18 y ×2), que es Panel LED (×153) → PR y PI hacia adelante. |
| **AP** Aplique LED | El catálogo usa AL (×17), tomado por Alambre (×52) → AP. |
| **CA** Canaleta | CN estaba tomado por Conector. |
| **MD** Medidor | Ya en uso real (×5); convive por posición con MD Madera (material, otro negocio). |
| **CT** Cinta aislante | Ya en uso real (×8); convive por posición con CT Centelsa (marca) — ejemplo añadido a la regla de posición. |
| **ET** Extensión · **SW** Switch (componente) · **PY** Proyector | Ya en uso real (×8, ×25, ×1). |

**Familias del negocio Eléctricos ampliadas** con lo que el catálogo real necesita: **ELECTRÓNICA Y COMPONENTES**, **ENERGÍA Y PILAS**, **ILUMINACIÓN DECORATIVA**; y la regla anti-genéricos se reforzó: la familia tampoco puede ser de **material** (PVC, EMT) ni de **temporada** (NAVIDAD → es iluminación decorativa).

## 4. Huecos nuevos de valores y formatos (encontrados con productos reales)

| Hueco | Evidencia real | Regla v6 aplicada |
|---|---|---|
| **Kelvin fuera de la lista** | Bombillo llama Lexmana LB307: **1500K** (búsqueda web) | Regla general: **todo Kelvin va a 2 dígitos**, esté o no en la lista (1500K→**15**). El validador advierte cualquier Kelvin de 4 dígitos como último segmento (1500–6500), sin confundir códigos de chip (2835/5050). |
| **Potencias/valores decimales** | Bombillo pera Lexmana LB2065: **1.5W** (web); `PS-RD-2P-0.5A` (catálogo real) | La **coma nunca** va en la referencia; si hay unidad menor razonable se sintetiza (**1,20M→120CM→120**); si **no** la hay, el decimal se conserva con **punto** como excepción técnica (**1.5W→1.5**; 0.5A→0.5). |
| **Unidad PCS (y otras)** | `LUCES LED ESTRELLA 66PCS…` (catálogo real, NAVIDAD) | 66PCS→**66**; el detector de unidades pegadas suma PCS, KW, MAH y LM. |
| **Rangos en milímetros** | Tubería **Pavco Novafort S4 (160mm a 400mm)** (búsqueda web) | La regla de rango y el chequeo del validador se **generalizaron a cualquier unidad**: nombre `160MM-400MM`, referencia **160/400** (antes solo se detectaban pulgadas). |
| **Fracciones mixtas** | 18 referencias reales EMT: `1/1/2` (= 1½") | Patrón **permitido y documentado**: la barra también expresa la mixta (1/1/2), además de fracción (1/2) y rango (4/20). |
| **Calibres compuestos con "+"** | 7 referencias reales de CABLE: `3x8+8`, `3x4/0+2/0` | El **+** se conserva como notación técnica de calibres compuestos, junto a la x de medidas compuestas. |
| **ref = código de barras recalibrado** | **1.090 productos reales** tienen código de barras idéntico a su referencia INEDIT | Ese es el **diseño del sistema** ("si no hay código real, el código de barras refleja la referencia INEDIT", Partes VI/XIII): el chequeo heredado de v5 los habría marcado a todos en falso. Ahora solo bloquea cuando ambos son un **número largo tipo barcode** (83 casos reales, que son justamente el error). |

## 5. Funciones nuevas del asistente

1. **Auditoría del catálogo** (vista Catálogo → "Auditar catálogo"): aplica todas las verificaciones de calidad (Parte XI) al catálogo completo del negocio — código de barras en la referencia, duplicados de referencia/código/nombre, campos vacíos y formato de referencia — y presenta: **salud del catálogo (%)**, resumen **por tipo con filtros**, lista de hallazgos y **exportación del informe a Excel**. No modifica nada (corrección hacia adelante, Parte XVI); los productos con código del proveedor (nivel 3) solo se revisan por unicidad y campos.
2. **Buscador del catálogo**: filtra en vivo por nombre, referencia, categoría, familia, marca o código de barras, con contador de resultados — indispensable con catálogos de más de mil productos.
3. **Gestión del aprendizaje** (vista Negocios): panel del negocio activo con sus **abreviaturas y sinónimos aprendidos**, cada uno eliminable. Cierra el ciclo de gobernanza: el asistente propone, el negocio aprende al guardar, y el **Supervisor puede depurar** lo aprendido (Parte XVI).
4. **Lote con avisos**: los productos guardados en lote que traen avisos de formato ahora se **cuentan** en el resumen y remiten a la Auditoría.
5. **Capacidad de respuesta**: `max_tokens` 1400 → **2000** para productos con muchos atributos; el patrón de aprendizaje de abreviaturas acepta la Ñ.

## 6. Interfaz rediseñada

- **Identidad alineada con el Sistema Maestro**: encabezado **navy #1B2A4A** con trama técnica de puntos cian, el **cian #07C7E7 se mantiene como color principal** de acción, y tipografías **IBM Plex Sans / IBM Plex Mono** (con respaldo del sistema) — la app y los documentos ahora hablan el mismo lenguaje visual.
- **Firma visual**: en la ficha en vivo, la **referencia inteligente se desglosa en sus segmentos** — chips monoespaciados unidos por guiones cian — haciendo visible el "espejo del nombre" (Parte V), el corazón del sistema.
- Fila de **estadísticas del catálogo** (productos, familias, categorías, salud), **estados vacíos** con icono y guía, **atributos como tabla de especificaciones** con cebra, indicador "Aplicando la base de reglas" con **puntos animados**, pestañas píldora sobre el navy, avisos de formato visibles también **al editar** un producto, foco visible en todos los campos y animaciones que respetan `prefers-reduced-motion`.

## 7. Pruebas realizadas (prueba y error de esta ronda)

- **Batería de 36 pruebas** automatizadas en Node sobre el validador (Ñ y tildes, unidades pegadas, coma/punto decimal, Kelvin, rangos en pulgadas y en mm, mixtas, calibres con +, formas de segmento, EAN, duplicados, niveles): **36 ✓ / 0 ✗**, corridas dos veces — sobre el módulo de desarrollo (`validador_v6.js`) y sobre las **funciones extraídas del JSX final**, con resultados idénticos.
- **Auditoría sobre el catálogo real** (1.441 productos): **111 hallazgos en 110 productos** — 84 código-de-barras-en-referencia (41 LEXMANA, 36 sin marca, 5 CODELCA, 2 LEDVANCE) y 27 de formato reales (la coma de `RG-110-1,20-AR-65`, el guion doble de `BL-RD-IC-EC--5-B-65`, unidades pegadas `100CM`/`2A`, el segmento `AMRR`, `B/R/V`, etc.). Los **falsos positivos se iteraron hasta 0**: mixtas 1/1/2, calibres 3x8+8 y los 1.090 códigos-reflejo salieron del informe en la recalibración.
- **Productos reales de internet** usados como casos de prueba: reflector Lexmana **SKU FL1-10W** IP65 6500K (identidad de proveedor), bombillo llama **LB307** 3W E27 **1500K**, bombillo pera **LB2065 1.5W**, tubería **Pavco Novafort S4 (160mm–400mm)** y Novafort de tramos 6 m.
- **Sintaxis del JSX** verificada con Babel y esbuild; sin `localStorage` (persistencia en el almacén por negocio); ERP-neutral verificado (0 menciones de plataformas).

## 8. Hallazgos de migración del catálogo real (no se tocan solos; insumo del plan de limpieza)

- **84 productos con el código de barras en el campo de referencia** — exportables directamente desde la nueva Auditoría para ejecutar la corrección aprobada (Apéndice C de la Parte XVI) hacia adelante.
- **40 referencias alfanuméricas tipo SKU** en marcas de Nivel 2 (`GL025NL`, `CAB53214`, serie `FC/FT…`) → candidatas a referencia INEDIT según el roster vigente (las ~189 numéricas cortas de VATIO son Nivel 3 y quedan como están).
- **Colisiones activas de prefijo** en referencias existentes: **BL** (bombillo/bala), **TB** (tubo/tablero), **PL** (panel/portalámparas/pila), **CV** (clavija/curva). El diccionario v6 desambigua **hacia adelante** (BA/TA/PR/PI/CU); lo existente se decide en la migración.
- **~289 productos (20%) en categorías genéricas o de material**: ELECTRÓNICA 48, HERRAMIENTAS 44, ELÉCTRICOS 39, EMT 36, PVC 33, CINTAS 23, FERRETERIA 21 + FERRETERIA 2 8, NAVIDAD 20, COPPERWELD 12, TERMOENCOGIBLE 5 → reclasificación pendiente. Llama la atención la existencia de **FERRETERIA dentro del catálogo de Eléctricos** (posible cruce entre submarcas).
- Integridad confirmada: **0 referencias duplicadas, 0 códigos de barras duplicados, 0 referencias o categorías vacías**.

## 9. Decisiones propuestas — pendientes de elevarse al estándar (gobernanza, Parte XVI)

Para la próxima fase de partes, documentar con fecha: la **Ñ conservada** en la regla de caracteres (Parte V, y derogación del criterio del Registro v5); la **excepción del decimal técnico con punto** y el **Kelvin general a 2 dígitos** (Parte V); el **rango en cualquier unidad** (Parte X); **fracciones mixtas y el + de calibres** (Partes V y VII); la política explícita **"el código de barras refleja la referencia INEDIT"** como caso válido frente al error EAN-en-referencia (Partes VI y XI); las **abreviaturas nuevas** BA/MB/CV/CU/TA/PI/PR/AP/CA/MD/CT/ET/SW/PY (Parte VII); las **familias nuevas** y el anti-genéricos ampliado a material y temporada (Parte III); y las **correcciones de sinónimos + regla "un producto propio nunca es sinónimo" + términos ambiguos** (Parte XVII).

## 10. Acumulado vigente (rondas v1–v5: se mantiene todo lo no derogado)

Rangos = un producto (guion en nombre, barra en referencia) · modelo tras la marca · series técnicas universales · categoría clasifica, no describe · robustez JSON con reintento · importación de lista al chat con cola de pendientes · jerarquía Empresa → Submarcas/Puntos · aprendizaje independiente por negocio · valores sin unidad en la referencia · unidades normalizadas en el nombre · identidad en lenguaje simple · seguridad de enlaces · Excel estructurado + plantillas · cantidad inicial 0 · cian #07C7E7 principal. **Única derogación:** el criterio Ñ→N de los ítems 9–10 del v5 (ver §1.1). El **roadmap de partes** del Registro v5 §3 sigue vigente para la fase de partes.

## 11. Fase 2b-límites — techo de gasto (decisiones que hay que recordar)

- **Dónde se puede limitar de verdad.** El cliente manda **una llamada por línea**, así que el servidor nunca ve el tamaño del lote. Consecuencia: `lote_max` es un corte de **experiencia de usuario** en el navegador, sin garantía ninguna, y el **techo diario** es el único control real, porque cuenta hechos ya ocurridos (`uso_ia`) en vez de promesas del cliente. Está escrito como comentario en `server/routes/asistente.js` y en `procesarLote` para que no se confundan.
- **El plan lo lee el servidor, la empresa la afirma el cliente.** `techo.js` lee `config:plan:{empresaId}` de la base; si el plan viniera en la petición, el techo sería decorativo. La identidad de empresa sí llega del navegador — deuda del login, anotada como pendiente 4.
- **Fallo cerrado en el plan, fallo abierto en la medición.** Plan desconocido → Básico. Contador que no responde → **se deja pasar**. Negar el producto entero porque el contador está dormido es peor que el sobrepaso pequeño que eso permite: es una guarda de costo, no un control de acceso.
- **Pero el aviso previo no inventa números.** Fallar abierto en el rechazo no autoriza a mostrar un "te quedan 480" que nadie midió: un número falso con pinta de fiable es peor que no dar número, porque el usuario lanza un lote grande confiando en él. `/api/uso/hoy` responde `no_verificable` y la interfaz lo dice tal cual.
- **El día es el de Colombia, declarado por NOMBRE de zona** (`America/Bogota`), nunca como un desplazamiento de −5 h. Con un `-5` a mano el cálculo sería correcto hoy y fallaría en silencio el día que eso cambiara; hay una prueba que busca explícitamente ese desplazamiento colado.
- **Techo con dos segundos de tope propio.** Medido: con Postgres dormido la comprobación tardaba **12,9 s**, y esa espera se pagaba en cada línea del lote. Con tope: **2,0 s**. Despertar la base es trabajo de la consulta real, no de una guarda.
- **Si un negocio cambia de empresa, su consumo NO se arrastra.** `uso_ia` es solo-añadir: cada fila guarda la empresa a la que se le cobró en ese momento y no se reescribe. Si se reatribuyera el pasado, **renombrar la empresa reiniciaría el techo**, y un límite que se salta editando un campo de texto no es un límite. El día del cambio ambas empresas muestran consumo parcial: es correcto, no un error. No "simplificar" la consulta uniendo `uso_ia` con la lista de negocios.
- **Una fuente de los números, con guarda.** El servidor es CommonJS y el motor de planes del cliente es ESM: no se puede compartir el módulo. `server/planes.js` copia **solo** `techo_diario`, y una prueba compara ambos lados **y se comprueba que esa prueba falla si se rompe la copia a propósito** — una guarda que nunca se vio fallar no está verificada.
- **Hallazgo colateral (bug preexistente).** Si algo fallaba al registrar el aprendizaje **después** de guardar un producto, la excepción caía en el `catch` del bucle y la **misma línea** salía a la vez en «✓ guardados» y en «✕ error»: un resumen que se contradice a sí mismo. Se detectó porque un `propuestas` con forma de objeto rompe el `for...of`. Corregido en dos capas: `registrarAprendizaje` exige lista de verdad, y el bucle aísla el aprendizaje para que su fallo no degrade un producto ya escrito.

## 12. Fase 2b-resistencia — un lote interrumpido no se pierde ni se paga dos veces

- **El principio, ascendido de anécdota a regla.** El bug de la 2b-límites (un fallo del aprendizaje marcaba como error una línea ya guardada) no era un caso aislado sino una forma de fallar: **todo efecto secundario posterior a una escritura exitosa debe estar aislado de esa escritura**. Esta fase añade cuatro efectos secundarios nuevos —latido, guardado de progreso, liberación del reclamo y el aprendizaje ya aislado— y los cuatro se tragan su propio fallo. Consecuencia de diseño: la marca de «hecha» se escribe **en el mismo punto donde se escribe el producto**, nunca después.
- **La asimetría con el techo, escrita en el código.** El techo diario protege **dinero** y falla **abierto** (si el contador no responde, se deja pasar). El reclamo del lote protege **integridad** y falla **cerrado** (si la base no responde, nadie lo obtiene): conceder un reclamo que no se pudo escribir es exactamente lo que dejaría a dos pestañas creyéndose dueñas. Distinto bien protegido, distinta forma de fallar; no copiar el criterio de uno al otro.
- **Ganar o perder el lote es un código de estado, no un campo.** 200 gana, 409 pierde. Así «¿quién se quedó el lote?» se responde contando códigos y no interpretando cuerpos, que es lo que hace la prueba de concurrencia inequívoca.
- **Un reclamo sin caducidad convierte una pestaña cerrada en un lote bloqueado para siempre.** TTL de 90 s y latido cada 30 s: tres oportunidades de renovar antes de vencer, para que un tropiezo de red no le quite el lote a quien sigue trabajando. Si el dueño muere, vence solo.
- **Una fila corrupta tampoco puede bloquear.** El `CASE` sobre `jsonb_typeof` trata como vencido cualquier valor sin `expira` o con algo que no sea número: sin él, el cast reventaría o daría NULL —y NULL nunca es «menor que ahora»—, y esa clave quedaría inservible para siempre.
- **Retomar se ofrece, nunca se hace solo,** porque gasta dinero. Lo guardado y lo pendiente **no vuelven a enviarse** (ya se pagaron); los errores se reintentan solo si el usuario lo pide.
- **El cortacircuitos explica con cinco datos obligatorios,** igual que el 429 dice plan/techo/usadas: cuántas fallaron seguidas, cuál es el umbral, el último motivo, cuánto se salvó y cuánto queda. Sin ellos el usuario relanza el lote entero, que es el gasto que todo esto evita.
- **El reporte no puede filtrar entre negocios por construcción,** no por promesa: `hojasDelReporte()` es una función pura que solo ve lo que se le pasa y `lote.js` no importa `storage` ni hace `fetch` — no tiene forma de leer nada persistido de otro negocio.

## 13. Fase 3 — una sola forma de guardar un producto

- **El bug que motivó la fase: un fallo del aprendizaje producía un producto DUPLICADO.** En `confirmar()` la escritura y el aprendizaje compartían un `try`. Si el aprendizaje lanzaba, el producto ya estaba escrito y ya aparecía en el catálogo, pero el banner decía «No pude guardar el producto» y `nuevaConversacion` no llegaba a ejecutarse: la ficha seguía en pantalla, el usuario volvía a confirmar y —como `validacion` se había calculado contra el catálogo viejo— la referencia repetida ya no se comprobaba. El coste de no aislar un efecto secundario no es cosmético.
- **La frontera de lo compartido, escrita a propósito.** `claveProducto()` la usan las **cinco** puertas (chat, lote, importación, edición y borrado); `guardarProducto()` **solo las tres que crean**. Edición y borrado conservan su escritura, sus errores y sus mensajes: la corrección de que *el borrado no puede mentir* funciona y no había nada que arreglar ahí. **Se comparte cómo se deletrea la clave, no lo que cada puerta hace con ella.**
- **Ocho sitios construían la clave a mano, no cinco.** Al medirlo aparecieron tres más que arman el **prefijo** (`listFull`, los conteos) y un borrado extra en `vaciarCatalogo`. Todos pasan por `claveProducto` / `PREFIJO_PRODUCTOS`, y una prueba compara el resultado contra las literales anteriores: unificar **no puede cambiar ni un byte** de las claves ya escritas en producción, porque una migración accidental sería peor que el bug.
- **La importación no aprende porque no hay nada que aprender.** Iba a proponerse «llamar a `registrarAprendizaje` también aquí», pero esa función aprende de las propuestas de la IA y de los sinónimos detectados, y **una fila de hoja de cálculo no tiene ninguna de las dos**: la llamada sería un no-op. Queda dicho para no vender como mejora algo que no ocurriría.
- **El `try` de la importación se acota a la lectura.** Antes envolvía también las escrituras: si algo fallaba después de guardar N productos, el usuario leía «No pude leer el archivo» con N productos ya en la base. Misma familia que el bug del chat.
- **«Aprendió» dejó de afirmar más de lo que ocurrió.** Con la base caída, el aprendizaje se combina en memoria para no perder la sesión, pero antes se reportaba `cambio: true` igual y el chat anunciaba «el negocio aprendió» aunque no se hubiera guardado nada. Ahora se distingue *aprendido* de *guardado*, y el mensaje lo dice. Es el mismo criterio del techo diario: no afirmar lo que no se sabe.
- **Una guarda que deja de aplicar se reexpresa, no se borra.** La guarda de 2b-resistencia vigilaba la forma del bucle viejo y dejó de encontrarla al mover el código a la pieza; la propiedad seguía cumpliéndose. Se reescribió contra la forma nueva: eliminarla habría perdido la protección en silencio.

## 14. Fase 4a — la calculadora entra: el peligro no era la matemática, era lo que le llega

- **El punto de miles colombiano daba precios 129 veces menores.** `num()` del motor hace `parseFloat(x.replace(",", "."))`, así que `"7.500"` se lee **7,5**. Medido de punta a punta: el panel de 7.500 al 30% —el caso dorado del Excel, que debe dar **12.900**— salía en **100 pesos**, con decisión «LISTO» y **sin un solo error**. No es que fallara: es que devolvía un número creíble y falso. Esa es la peor forma de fallar y la que motivó toda la capa.
- **Solo dos de las seis formas peligrosas fallaban ruidosamente.** Silenciosas: punto de miles, coma de miles, `7.500,50`, merma negativa, flete negativo, margen negativo y **`ivaVenta: 19` en vez de `0,19` (precio 214.286 en lugar de 12.750)**. Ruidosas: `$7.500` y margen `30` sin convertir.
- **Los negativos se atrapan en la capa, no en el motor.** El motor **acepta hoy** flete −500 y margen −0,3 (precio por debajo del costo). Que el costo negativo sí dé error es **suerte de cómo está escrito** un archivo congelado, no una garantía de la integración: si alguien lo tocara por error, la defensa seguiría en pie.
- **Notación científica: la enfermedad del código de barras, ahora en precios.** `"7,5E+06"` se interpreta hoy sin avisar como 7.500.000, así que un costo real de 7.543.210 abreviado por Excel entra perdiendo 43.210 en silencio. Se **rechaza**: el problema no es convertirla, es que la cifra exacta ya no está.
- **No adivinar es una decisión, y el mensaje tiene que ser accionable.** `"7,500"` es genuinamente ambiguo entre siete mil quinientos y siete con medio. Se rechaza **diciendo qué escribir** («usa el punto de miles o pon los dos decimales»), porque un rechazo que no enseña a corregir sería peor que adivinar.
- **La conversión ocurre exactamente una vez, y se prueba siendo idempotente.** Normalizar dos veces el mismo objeto da lo mismo — la prueba directa contra el error simétrico, dividir dos veces y obtener 0,003.
- **Una sola fuente de la matemática, sin copia.** El motor se importa del archivo **congelado de la raíz** vía alias de Vite (`commonjsOptions`), no se duplica en el cliente. A diferencia del validador —que sí vive en dos sitios y necesita `test_paridad.js`—, aquí no hay nada que pueda divergir. Se comprobó que las fórmulas están en el bundle, no se supuso.
- **`config:precio:{negocio}` es por NEGOCIO, apartándose a propósito del patrón de 2b-límites** (donde plan y techo cuelgan de la empresa): el plan es una relación comercial de la empresa, pero arriendo, nómina, merma y rotación son de **cada local**. Escrito en el código para que nadie lo deduzca comparando fases.
- **La regla de las guardas, versionada.** Entró como punto 5 de `verificacion-pre-merge`: cuando una fase mueve código cubierto por guardas anteriores, no basta con que pasen — hay que confirmar que siguen vigilando la **propiedad** y no una forma desaparecida. Una afirmación negativa pasa sola cuando su anclaje se esfumó.

## 15. Fase 4b — el precio se engancha a las tres vías

- **Dos huecos de la propia capa de 4a, cerrados.** (a) **Margen ausente:** *ausente* y *cero* eran indistinguibles tras normalizar, así que un margen vacío pasaba como 0 y salía un precio de 9.100 para un costo de 7.500 sobre un margen que nadie pidió; en una lista de 300 filas serían 300 precios BLOQUEAR enterrando los problemas reales. (b) **Márgenes de configuración sin techo:** `revisarRangos` nunca miraba `margenPiso` ni `margenOptimo`. Medido: con piso 1,5 **todo salía BLOQUEAR**; con óptimo −0,2 **todo salía ÓPTIMO**. Un veredicto siempre igual es la misma familia de «número creíble y falso», disfrazada de decisión. El techo del margen *objetivo* (130, 300, −5) sí existía desde 4a: se deja constancia en la prueba de qué era nuevo y qué no.
- **El chat no toca `RULE_BASE`.** El contrato de salida vive dentro del estándar, que está congelado **y** es el prefijo cacheado del proxy: añadirle campos de precio rompería las dos cosas a la vez. La vía 3 es una **intención aparte**, con bloque estático propio. Medido en el navegador: la pregunta de precio viaja con **626 caracteres** de bloque estático y la descripción de un producto con **14.161** — 22 veces menos, y `RULE_BASE` intacto byte a byte.
- **La detección de intención es determinista y gratis**, como el pre-vuelo: no se paga una llamada para descubrir de qué hablaba el usuario. Un `$` suelto en una descripción no la dispara; hace falta también un verbo de venta.
- **El precio en su propia clave (`precio:{negocio}:{id}`), nunca dentro del producto.** No es preferencia de esquema: si viviera dentro, guardarlo obligaría a reescribir un producto que ya estaba bien. Aislamiento **por diseño de datos**, no por `try`.
- **La guarda de estructura encontró el patrón resucitado antes de producción.** El bloque del precio del lote vivía dentro del `try` del bucle: una excepción en la normalización o en el motor habría caído en su `catch` y **la misma línea habría salido a la vez como guardada y como error** — el bug de 2b-límites otra vez. Ahora tiene `try` propio cuyo `catch` solo marca `estadoPrecio`.
- **El margen se resuelve en orden explícito** —fila → categoría → sin precio con motivo— y nunca se supone. Verificado de punta a punta: de 4 filas, 2 con precio (una con el margen de la fila, otra heredado de la categoría) y 2 sin él (`sin costo`, `sin margen`), con las **4 contadas como guardadas** y **0 llamadas extra a la IA**: la matemática es local.
- **El reporte gana `PRECIO` y `ESTADO_PRECIO`** en GUARDADOS. Se decidió cambiarlo en vez de dejar el precio en una consulta aparte porque el reporte existe para revisar el lote de un vistazo; obligar a cruzarlo con otra fuente lo haría inútil para lo que se creó.

## 16. Refuerzo de prompt — prevención en el origen + red de auditoría

- **El bug BROCHA en su versión completa.** "BROCHA" clasificada en dos familias tenía tres frentes: prevenirlo en el origen, afilar la regla, y una red que cace lo colado. Los tres se atacan aquí.
- **Dos booleanos livianos en el contrato de la IA** (`categoriaNueva`, `familiaNueva`): la IA marca honestamente cuándo propone algo que NO existe ya en el negocio. En el **chat** eso dispara "preguntar antes de crear" con las 2–3 categorías/familias existentes más parecidas (similitud calculada contra el catálogo del **negocio activo**, nunca de la empresa entera — separación de la 1b); cubre **las dos** cuando ambas vienen marcadas. En **lote** no se pregunta: se anota en dos columnas del reporte que ya existe (`CATEGORIA_NUEVA`/`FAMILIA_NUEVA`) y en el resumen ("N propusieron clasificación nueva"), sin UI nueva.
- **Calibre de la categoría, afilado en `RULE_BASE`.** Antes solo prohibía lo genérico; ahora también lo demasiado específico: la categoría no lleva medida, marca ni variante (`PANELES LED 18W`, `PANELES LEXMANA`, `BROCHA 1/2` son categorías mal calibradas). Dos productos que solo difieren en medida/marca/color/potencia van en la MISMA categoría. **Cambio deliberado de `RULE_BASE`** (el prefijo cacheado): invalida la caché una vez, se rellena sola. Diff revisado, solo tres ediciones.
- **La señal que caza BROCHA no era ninguna de las dos pedidas.** «Pocos productos» y «recientes» no la cazan; «recientes» además no es computable (no hay timestamp de categoría — ver hallazgo). Lo que la caza es el **concepto base**: mismo producto base (2 primeras palabras significativas, sin medidas) en categorías distintas. Vive en `client/src/lib/clasificacion.js` (puro, aparte de `auditarCatalogo` que está congelado y duplicado). Es **advisory**: sugiere, el humano confirma.
- **La confianza tiene efecto visible:** cruces cuya categoría es genérica/material (ELÉCTRICOS, EMT, PVC, NAVIDAD…) salen `alta` y **primero**; los borderline (SOLAR vs no-solar), `revisar`, después. En empate, la genérica **nunca** es el destino (bug hallado probando: señalaba el producto bien archivado como el sospechoso — corregido y con caso dorado).
- **Deuda real del catálogo, no solo prueba:** la señal sobre el catálogo real de Eléctricos (1.441) arroja **11 cruces** (BOMBILLO LED en NAVIDAD, TUBO/UNIÓN/CURVA/CONECTOR CONDUIT partidos entre EMT y PVC, REGLETA en ELÉCTRICOS, etc.) + 1 categoría delgada (PROGRAMADORES) — entregados aparte para corregir producto por producto.
- **Primera batería committeada para un módulo `lib/`:** `test_clasificacion.js` (añadida a `npm test`), con el par BROCHA reconstruido como caso dorado permanente — lo que a BROCHA le faltó.

---

## Hallazgos probando el asistente desplegado

> **Para qué.** Los bugs que aparecen **usando el asistente en vivo** (no leyendo el código) deben quedar aquí, no solo en capturas o en el chat de análisis. El caso BROCHA vivió meses solo en pantallazos; esta sección existe para que eso no se repita. Cada hallazgo: **fecha · input verbatim · observado · esperado · estado**. Si es reducible a regla determinista, además se vuelve caso dorado en la batería que corresponda.

| Fecha | Input (verbatim) | Observado | Esperado | Estado |
|---|---|---|---|---|
| (histórico) | `BROCHA SINTÉTICA GOYA 1"` y `BROCHA SINTÉTICA 1/2"` en negocios/momentos distintos | La misma brocha quedó en dos familias: `HERRAMIENTAS DE PINTURA` y `PINTURAS Y ACABADOS` | Reutilizar la categoría existente; no crear una gemela | **Capturado** como caso dorado en `test_clasificacion.js`; la señal `duplicadoEntreCategorias` lo detecta. Prevención en el origen añadida (booleanos + preguntar antes de crear). |
| 2026-07-22 | Auditoría con un cruce 1-1: `PANEL LED REDONDO 18W` en `PANELES LED` y `PANEL LED CUADRADO 24W` en `ELÉCTRICOS` (genérica) | La señal eligió `ELÉCTRICOS` como destino (empate de conteo) y marcó como sospechoso el producto **bien** archivado en `PANELES LED` — al revés | En empate, la categoría genérica/material nunca es el destino: el sospechoso es el de la genérica | **Corregido** (desempate por no-genérica en `duplicadoEntreCategorias`) y fijado como **caso dorado** en `test_clasificacion.js`. Hallado probando en navegador durante la Fase 4c. |

## 17. Fase 5 — papelera y selección múltiple

- **Borrar dejó de ser irreversible.** Todo lo que se borra va a `trash:{negocio}:{id}` con su `borradoEn` y se puede restaurar **15 días**; pasado eso, se purga solo al cargar. El único borrado irreversible es vaciar la papelera, que hereda la confirmación fuerte (teclear el nombre del negocio) que antes tenía "Vaciar". "Vaciar" se eliminó: mandar todo es "seleccionar todo → enviar a la papelera".
- **Tres niveles de confirmación, calibrados:** enviar a la papelera (individual o bloque) → **ligera** (reversible); eliminar definitivamente **uno** → media (dos toques); eliminar definitivamente **en bloque** → media, **listando cuántos y sus nombres** (truncado a 10 + "y N más"); **vaciar la papelera** → fuerte (teclear el nombre). Individual y bloque **conviven**: quien se equivocó con un solo producto lo arregla de a uno.
- **Mover no puede perder** (principio de aislamiento otra vez): enviar son dos escrituras y el orden importa — **trash primero, cat después**. Si la segunda falla, el producto queda visible en ambos lados (corregible), nunca perdido. Restaurar es el orden inverso.
- **Restaurar re-valida.** No es un re-insert ciego: se corre el validador contra el catálogo actual. Si la referencia ahora choca (se creó otra mientras estaba en la papelera), **no se restaura en silencio** — el estándar prohíbe referencias duplicadas. Verificado en navegador: la colisión se rechaza con el mensaje del validador.
- **Los tres caminos de borrado definitivo limpian también `precio:`** (no solo vaciar): un `purgarUno` compartido borra la clave `trash:` y la `precio:`, así el precio nunca queda huérfano — mismo cuidado que con `lote:`. Verificado.
- **Auto-purgado por tandas y con tope por carga:** un rezago enorme no se vacía de un golpe — máximo 5 tandas (100 ítems) por carga de página, el resto espera a la siguiente. Aislado: un fallo no tumba la vista. Verificado: un ítem de 16 días se purga al cargar, uno de 10 días permanece.
- **La papelera tiene su propio buscador y su propio "seleccionar todo" que respeta ese filtro** — puede tener 200 productos, como el catálogo. Ordenada por urgencia (menos días primero, rojo si ≤ 2). Botón **Ver** (ficha completa) por producto, accesible antes de confirmar un borrado en bloque.
- **Idempotente por construcción:** borrar una clave ausente afecta 0 filas y responde ok; dos pestañas o un doble clic terminan en "ya no existe", sin error. Restaurar dos veces → un solo resultado.
- **El escape de `LIKE` se reutiliza, no se reimplementa:** `trash:` se lee por el mismo `GET ?prefix=` que ya pasa por `escaparLike()` (Fase 1a). Se verificó, no se dio por hecho.
- Módulo puro `client/src/lib/papelera.js` con su batería committeada `test_papelera.js` (5.ª batería en `npm test`).

---

## 18. Fase 6 — inventario

- **Cantidad por producto, con incremento/decremento ATÓMICO.** El +/- y el "fijar" no reescriben el JSON del producto (lectura-modificación-escritura, que dos ventas simultáneas se pisarían): van por un endpoint que hace la aritmética en **una sola sentencia** de Postgres, con `GREATEST(0, …)` para no bajar de cero. Cliente refresca con el valor que devuelve el servidor, no con una copia local.
- **BUG REAL hallado en mi propio SQL — el que la fase existía para evitar.** La primera versión de `ajustarInventario`/`fijarInventario` usaba un CTE con `SELECT` **sin `FOR UPDATE`**. En READ COMMITTED eso lee el valor del snapshot al inicio del statement: **dos decrementos simultáneos leen el mismo valor viejo y uno se pierde** (lost-update). Corregido añadiendo `FOR UPDATE` al CTE: el segundo statement espera el lock del primero y **relee** el valor ya actualizado, encadenando la aritmética.
  - **Medido contra Postgres real** (motor 18.4; la semántica de `FOR UPDATE`/READ COMMITTED es propiedad del motor, idéntica a la instancia de Railway): dos decrementos simultáneos `-3` y `-4` sobre 10 → **3** (ninguno perdido); 20 decrementos `-1` en paralelo sobre 100 → **80** (0 perdidos); clamp a 0 correcto; `fijar` aplica el mismo `GREATEST`.
  - **Control negativo** en el mismo motor: sin `FOR UPDATE`, **6 de 8** corridas pierden un update (final ≠ 3); con `FOR UPDATE`, **8 de 8** correctas. Prueba de que el `FOR UPDATE` es **necesario y suficiente**.
- **"Sin dato" ≠ "confirmado en cero".** `undefined` (nunca se contó) se distingue de `0` (contado, agotado). El badge lo refleja: *sin conteo* (gris) vs *0 · sin existencias* (rojo) vs *N · stock bajo* (ámbar) vs *N en stock*.
- **Umbral de stock en dos capas:** override por producto → parámetro de categoría → default 5. Editable en la tabla de parámetros por categoría (que además completa la 4a: margen/rotación/merma/perecedera ya se guardaban sin editor).
- **Conexión con la calculadora:** "valor actual del inventario" (Σ stock × costo efectivo, **mismo** `costoEfectivo` que el resto) como sugerencia editable en GASTOS — etiquetado "valor actual", no "promedio": es una foto. Nota "sin existencias" en la ficha de precio **solo con 0 confirmado**.
- **Sexta batería committeada** `test_inventario.js` (23 pruebas) en `npm test`.

## 19. Fase 6.5 — correcciones de importación (robustez del lote)

> Motivadas por un ejercicio real: 367 productos subidos a la versión vieja → procesó 80, guardó 5, ~280 **desaparecieron**. Auditamos el código de PR #2 contra ese fallo y corregimos en cinco frentes.

- **La fuga del excedente (la más grave).** `procesarLote` hacía `lineas.slice(0, LIM)`: lo que pasaba del tope del plan se **evaporaba** con solo un aviso pasajero. Ahora el tope es **POR TANDA**, no un recorte: la lista **completa** entra al estado persistido, `correrLote` procesa hasta `LIM` por corrida (`Lote.proximaTanda`, helper puro y probado con 650 líneas) y el resto queda **retomable** con la maquinaria existente. Nada se descarta. Con 600+ y tope 300, las líneas 301+ se retoman, no se pierden.
- **La lista cruda sobrevive a una recarga.** Antes `lote.filas`/`lote.texto` vivían solo en memoria de React. Ahora se persisten en `lote:{ws}:borrador` (al cargar Excel y al salir del textarea) y se cargan por negocio en `cargarNegocio`. Aislado como `guardarProgreso`.
- **"Mismo nombre, precio distinto" NO es un duplicado a fusionar.** Es un producto sin profundizar (le falta la cédula/material/marca). El pre-vuelo lo detectaba solo por nombre y lo **excluía en silencio**. Ahora, si el precio difiere, se marca `faltaDiferenciador` (aviso, **nunca** se excluye) y se conservan ambos. Lee la columna **`PRECIO_VENTA`** (precio de venta, **jamás** mapeado a costo ni a la calculadora); compara solo dígitos, así "16.800" == "16800". Ejemplo real: `BUJE 2"x1"1/2` a $2.000 y a $16.800 son dos productos. *(La parte de comportamiento del asistente —preguntar el diferenciador— toca `RULE_BASE`, congelado, y espera el ajuste de IN-05-07 en el Sistema Maestro.)*
- **Limpiar la lista tras procesar**, coordinado con lo anterior: cuando el proceso toma posesión de la lista (pasa a `estado`), se limpia el borrador y la lista en pantalla — no invita a reprocesar y gastar tokens. El excedente no se pierde: vive en `estado`, retomable.
- **Plegado de acentos + regex endurecido.** `conocimientoNegocio`/`agrupar` deduplican familias/categorías **sin acentos** (misma clave que el pre-vuelo), para que "ILUMINACIÓN" e "ILUMINACION" no se le presenten a la IA como dos. El regex de diacríticos de `prevuelo.js` pasó de caracteres combinantes **literales** (fragilidad latente: se rompen en silencio si se corrompe la codificación) a un rango construido con `String.fromCharCode(0x300..0x36f)` — fuente 100% ASCII, robusto a movimientos de archivo.
- **`PRECIO_VENTA` importado tal cual** como precio del producto (marcado "IMPORTADO"); si no viene, el producto se importa **sin precio** (no se inventa). La calculadora vinculada (Fase 4) es la prueba real en el uso diario.
- **Séptima batería committeada** `test_importacion.js` (26 pruebas: los dos casos dorados de `faltaDiferenciador` + `proximaTanda` con volumen real de 650) en `npm test`.

### Deuda durable de la Fase 6.5
- **Limbo del pendiente abandonado.** `resolverPendiente` quita la pregunta de la cola visible **antes** de guardar: si el usuario abandona el chat, desaparece de la vista sin haberse guardado. **No es pérdida de dato** (sigue en `estado.pendientes` persistido y reaparece al retomar el lote), pero es una inconsistencia de UI. El arreglo limpio (quitar de la cola solo tras confirmar el guardado) toca el flujo delicado de `confirmar()` con su aislamiento cuidado; se **difiere** para no ensuciar esta fase corta. Anotado aquí y en `ESTADO_SESION.md`.

---

## 20. Fase 7 — identidad e interfaz

### 7·A — identidad propia (no un pulido de la anterior)

- **Colores REALES de la marca:** negro `#000000`, blanco `#FFFFFF`, cian `#07C7E7`. Fuera el navy `#1B2A4A` y el papel cálido; una guarda falla si reaparecen.
- **Tokens de diseño, no colores sueltos.** El objeto `C` pasa a apuntar a variables CSS (`:root` + `:root[data-tema="bodega"]`), así los ~500 usos existentes de `C.x` se volvieron conscientes del tema sin tocarlos uno a uno.
- **Contraste MEDIDO (WCAG 2.1), nunca estimado.** El cian sobre blanco da **2.03:1** y no sirve como texto: se separan sus dos papeles — **superficie** (cian de fondo + texto negro, **10.33:1**) y **texto sobre claro** (`#077E92`, **4.76:1**). El ámbar de texto se oscureció a **`#9E6600` (4.82:1)** porque `#C07A00` daba 3.49. Dos fondos de badge que no pasaban se corrigieron midiendo (4.43→4.60 y 4.33→4.55).
- **La REFERENCIA como elemento firma.** Componente `<Referencia>`: monoespaciada, segmentos separables, la **medida final** (el dato que decide) destacada en cian, y **copiado de un toque** — su destino real es pegarse en el ERP y en WhatsApp.
- **Modo bodega (oscuro) real**, recordado y respetando `prefers-color-scheme`. En bodega mal iluminada el blanco total deslumbra: es una condición de trabajo, no un gusto.
- **Móvil como MODO DE USO**, no ancho reducido: filas → **tarjetas**, **+/- de 44px** usables con una mano, teclado numérico en cantidad, **sin scroll horizontal**.
- **Lenguaje de estados unificado** (ámbar=revisar, rojo=bloqueo, verde=confirmado) y **copy con eco de acción**: "Enviar a la papelera" → "**Enviado** a la papelera: *nombre*" con **DESHACER** al lado. Vacíos que invitan a actuar. Se quitó el `restaurado(s)`.
- **Ayuda contextual descartable** (`<Consejo>`) en el momento de decidir; nunca un tour.

**Tres bugs encontrados al re-skinear** (solo aparecen pensando, no con find-and-replace):
1. **`C.cyanbg` se usaba 9 veces sin estar definida** → fondos `undefined` en silencio, arrastrado de fases anteriores.
2. **Componentes auxiliares con hex de la paleta vieja hardcodeados** → no habrían cambiado de tema nunca.
3. **`C.white`/`C.navy` tenían doble papel** (superficie vs texto): un reemplazo ciego habría dejado la barra de marca con texto casi invisible en modo bodega. Se separaron en constantes de marca (`marca`, `sobreMarca`, `sobreCian`, `sobreSenal`).

### 7·B — plan, modo de trabajo, consumo y arranque en frío

- **Modo de trabajo en lenguaje de negocio:** Económico / Equilibrado / Máxima precisión. La traducción a modelo y esfuerzo vive en **`server/modelos.js`** (puro y probado); nadie ve nombres de modelos porque a quien atiende un mostrador no le dicen nada.
- **El selector cambia el modelo DE VERDAD — verificado, no supuesto.** Con un Anthropic simulado y Postgres real: `económico → claude-haiku-4-5`; `equilibrado → claude-sonnet-5 + effort low`; `máxima → claude-sonnet-5 + effort medium`; y **`lote` ignora el perfil** (siempre Haiku), para que nadie multiplique la factura de 600 líneas sin enterarse. Las cuatro filas quedaron en `uso_ia` con el modelo correspondiente.
- **Consumo honesto:** contador de **sesión** (cliente) + **cuota del día** (servidor). Con la base dormida muestra **"consumo no verificable ahora"**, **nunca un 0** — mismo principio que "sin dato ≠ confirmado en cero" del inventario. Verificado tumbando Postgres: el endpoint devuelve `{ok:false, motivo:"no_verificable"}` y la interfaz lo dice con palabras.
- **Arranque en frío:** la base de Railway duerme. Antes eso dejaba un catálogo vacío sin explicación (se lee como "perdí mis datos", siendo falso). Ahora se explica qué pasa, se dice que **los productos están a salvo**, se **reintenta solo** con espera creciente y, agotados los intentos, queda un botón de reintento. **Hueco encontrado probando:** al recuperarse, el consumo se quedaba pegado en "no verificable" — corregido refrescándolo cuando el arranque pasa a listo.
- **Panel de plan** (solo lectura): qué incluye el plan actual y qué desbloquearía el siguiente (`loQueDesbloquea`/`siguientePlan`), con sus límites reales.
- **Buscar desde cualquier pantalla** con `/` o `Ctrl/⌘-K`: nombre, referencia, marca, categoría y **código de barras**.
- **Guardado instantáneo con confirmación visible** (`<PulsoGuardado>`): sin botón "Guardar"; el fallo sí es ruidoso.
- **Contador de caracteres** en la descripción, con el mismo `MAX_DESCRIPCION` del pre-vuelo (una sola fuente).

### Diferido con razón: escáner de código de barras con la cámara
**No se construye.** `BarcodeDetector` **no existe en Safari ni en ningún navegador de iOS** (todos usan WebKit), así que fallaría en silencio en iPhone — justo donde se usaría, en bodega. La alternativa sería un **decodificador WASM** (zxing/zbar): dependencia nueva + permisos de cámara, que no vale la pena introducir justo antes de congelar para la auditoría y el despliegue. **La necesidad real ya está cubierta hoy**: el buscador global busca por código de barras, así que un **lector Bluetooth** (que se comporta como un teclado) funciona sin construir nada. Se retoma si aparece la necesidad de escanear con la cámara del teléfono.

### Baterías nuevas
- **`test_identidad.js` (25):** guarda de **tokens fantasma** (compara `C.x` usado contra definido) + **recálculo del contraste** desde los valores reales del `<style>`. Probada **inyectando fallos a propósito**: detecta el token inexistente (salida ≠ 0) y el contraste roto (1.64:1).
- **`test_modelos.js` (20):** que el perfil cambie modelo/esfuerzo, que el **lote ignore el perfil**, fallo cerrado al perfil intermedio ante valores manipulados, y que el escalado suba un escalón sin puja infinita.

---

## 21. Examen del catálogo real de Ferretería (728) — Etapa 1: pre-vuelo

> El examen se corrió con los **módulos reales** del asistente sobre el archivo real, **sin gastar un token**. Encontró **dos huecos de fondo**, los dos contra el requisito de aceptación *"ninguno puede perderse, descartarse en silencio, ni quedar fuera del reporte"*. Ese requisito queda como **principio permanente para cualquier lista**, no solo para este archivo.

**Contenido verificado de forma independiente y cuadra:** 728 productos · suma de precios **$9.474.550 exacta** · 10 familias · 38 categorías · 256 sin precio · 669 sin SKU · 703 sin marca · 0 nombres >80 · 87 POR CLASIFICAR · 0 descripciones vacías.

### Hueco 1 — "la ausencia de un dato no es prueba de igualdad"
`revisar()` solo marcaba `faltaDiferenciador` cuando **ambas** líneas traían precio y diferían. Con **una con precio y la otra sin**, caía a `duplicada` y se **excluía por defecto**: un producto real descartado en silencio.

Caso que lo destapó: **`copa cerda metal truper 1/4 x 3/4`** → `$10.900` frente a **sin precio**, y además con **SKU 11591 frente a vacío**. Con el hueco abierto la partición del archivo daba 6+5; cerrado da **11 repetidos = 7 falta-diferenciador + 4 duplicados exactos**, que es la partición correcta.

**`porQueDifieren()`** decide ahora con señales **ordenadas por fuerza** — y con cualquiera de ellas se **conserva**; la fuerza solo prioriza qué revisar primero:
1. **Precio** (fuerza 3): presentes y distintos, **o** uno presente y otro ausente (no comparable).
2. **SKU del proveedor** (fuerza 2): distintos, o uno presente y otro ausente. Caso observado en el archivo.
3. **Categoría** (fuerza 1, la más débil): en las listas reales esa columna suele venir de una **clasificación automática por palabra clave**, no de una decisión deliberada del negocio. Por eso el motivo **pregunta** — *"figuran hoy en categorías distintas: confirma si es un error de clasificación o si son dos productos reales"* — en vez de afirmar una intención que nadie verificó.

**Marca: 0 casos** en las 728, así que **no se añadió** una señal que ningún dato respalda. Queda anotado: el día que aparezca un par que difiera en marca, es una línea más con la misma lógica del SKU.

El mismo criterio se aplicó a la comparación **contra el catálogo** (antes solo mirable por precio): un producto con SKU distinto o archivado en otra categoría ya no se marca "ya existe" ni se excluye.

### Hueco 2 — las líneas excluidas no llegaban al reporte
`procesarLote` filtraba las excluidas **antes** de `estadoNuevo`, y el reporte solo tenía GUARDADOS/PENDIENTES/ERRORES. Se veían en el panel de pre-vuelo (desmarcables), pero **el archivo descargado no las mencionaba** — una línea de la lista podía no aparecer en ningún sitio.

- `estadoNuevo(lineas, excluidas)` registra las excluidas **sin meterlas en `lineas`**: no se procesan ni se pagan, pero existen.
- Reporte a **cinco hojas**: + **`EXCLUIDAS`** (línea y motivo) y + **`CUADRE`**, que hace el requisito un número comprobable de un vistazo: `guardados + pendientes + errores + excluidas + por procesar = total de la lista`, con un "CUADRA / NO CUADRA" explícito.

### Resultado
**Etapa 1: 32 ✓ / 0 ✗.** Las 728 entran (ninguna se cae antes de empezar) · `PRECIO_VENTA` en su campo y **nunca** como costo · los 87 POR CLASIFICAR se leen y **no** se excluyen · sin-precio (256) y sin-marca (703) bien separados · la falta de precio **nunca** es por sí sola motivo de exclusión · cuadre 724 a procesar + 4 excluidas = 728. `test_importacion.js` pasa de 26 a **44** pruebas con los casos dorados nuevos.

---

## 22. Compuerta de aprobación de categorías (Partes XVI y XVIII)

**La regla:** cuando no existe una categoría que sirva, el asistente **propone** —con familia y ejemplos— y queda **pendiente de aprobación**. Nunca se crea sola, y ningún producto se guarda bajo una categoría no aprobada. Vale en chat y en lote, en todos los negocios.

**Por qué, con evidencia medida:** la **misma** tanda de 50 productos, corrida **dos veces** sobre el **mismo** archivo, produjo vocabularios distintos — `SIERRAS Y SIERRAS DE ARCO` vs `HERRAMIENTAS DE CORTE`, y `CEPILLOS Y CERDAS` vs `HERRAMIENTAS DE LIMPIEZA Y CEPILLADO`. Sin compuerta, el idioma del catálogo lo decide el azar de cada corrida. Y en la corrida de verificación el modelo propuso, **en la misma tanda**, `ARGOLLAS Y ACCESORIOS PARA CORTINA` **y** `ARGOLLAS Y ACCESORIOS DE CORTINA`.

- Módulo puro `client/src/lib/categorias.js` + batería `test_categorias.js` (30 pruebas).
- Vocabulario aprobado por negocio en `config:categorias:{negocio}`.
- Se revisan **categorías, no productos**: 20 productos con la misma propuesta son **una** decisión. Tres salidas: **aprobar / renombrar / fusionar con una existente**.
- Aprobar **no gasta créditos**: el producto ya viene construido dentro de la pendiente.
- `sonGemelas` no se pierde: se convierte en la ayuda al aprobar («se parece mucho a X; si son lo mismo, fusiónala»).
- **Verificado con corrida real:** tras procesar 50 líneas en Ferretería INEDIT, **productos en la base: 0** y 12 categorías esperando aprobación. Tras aprobar una en el negocio de prueba: catálogo **0 → 1**.

**Dos bugs propios encontrados al probar** (no leyendo el código):
1. `resolverGrupoCategoria` guardaba **sin validar** — `guardarProducto` no valida, eso es de quien llama —, así que aprobar una categoría podía escribir dos referencias iguales saltándose la unicidad (IN-05-09). Ahora valida contra el catálogo que crece, y cuando el choque es por identidad repetida la línea **no se pierde ni se marca error**: vuelve a la cola como la pregunta del diferenciador.
2. El panel de aprobación leía de la memoria de React y **se veía vacío tras recargar** aunque las propuestas seguían guardadas: la compuerta retendría productos sin dar forma de aprobarlos. Ahora `cargarNegocio` rehidrata pendientes, guardados y errores desde el estado persistido.

---

*Gobernanza (Parte XVI): al integrar estos cambios al estándar (fase de partes que sigue), se documentan como normas o apéndice con fecha. El asistente queda congelado en V1 con este lote aplicado, hasta previo aviso.*
