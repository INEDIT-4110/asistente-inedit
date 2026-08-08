# Plan · Fase 8 — Editar con criterio, y ver lo que pasó

> **Estado: PROPUESTA. No se ha construido nada.** Este documento existe para
> que Sebastián lo revise antes de que se escriba una línea.

## La idea que une los once puntos

Los nueve bloques hicieron que el catálogo se pueda **corregir sin
reconstruirlo**. Esta fase resuelve las dos cosas que quedaron destapadas:

1. **Corregir todavía obliga a saber qué escribir.** Editar es un formulario:
   quien no sabe cómo se llama un producto según el estándar, no puede
   arreglarlo. El asistente sabe hacerlo y no está disponible ahí.
2. **La bitácora registra todo y no la ve nadie.** Guardamos 804 entradas con el
   valor anterior de cada cambio, y la única forma de leerlas es una lista
   cronológica. El valor anterior está ahí: revertir es leerlo al revés, y no
   hay botón.

Y una tercera, que aparece ahora que el ERP y el asistente son **dos sistemas
separados**: nada avisa cuando se desalinean.

---

## A · Editar un producto — dos caminos

**Hoy:** el botón «Editar» abre un formulario con los campos. Se guarda con
`Edicion.editar`, que valida, revisa y deja bitácora.

**Se añade** un segundo botón al lado: **«Editar con el asistente»**.

- Abre el chat con el producto cargado **por su `idInterno`**, nunca por
  referencia ni por nombre. Es la regla del bloque 3 llevada al chat: si el
  asistente decide reescribir la referencia —que es exactamente para lo que
  sirve—, emparejar por referencia perdería el vínculo con el producto que se
  está editando. El ID viaja en el estado de la conversación, no en el texto.
- El chat recibe el producto actual como contexto y devuelve una propuesta
  completa; **no escribe**.

**Vista de antes/después obligatoria en los DOS caminos.** Hoy el formulario
manual guarda directo. Pasa a mostrar la misma tabla campo a campo —`de` → `a`—
que ya produce `Edicion.editar` en su lista `cambios`. Un solo componente,
`<AntesDespues cambios={...} />`, para los dos caminos y para la edición masiva.

**Casos límite que hay que resolver, no descubrir después:**

| Situación | Qué debe pasar |
|---|---|
| El asistente propone una categoría que no existe | Pasa por la compuerta como cualquier otra. Se muestra en el antes/después marcada como «categoría nueva: hay que aprobarla» |
| El asistente propone una referencia que ya usa otro producto | `revisar` la bloquea. Se muestra el conflicto **con el nombre del otro producto**, no solo el mensaje |
| El producto cambió en otra pestaña mientras el chat pensaba | Se firma el estado de partida (como `Edicion.firmar`) y al confirmar se compara. Si cambió, se rehace la propuesta |
| El asistente devuelve un producto sin `idInterno` o con otro | Se descarta la propuesta entera. Nunca se acepta una respuesta de la IA que toque la identidad |

**Módulo:** extender `edicion.js` con `planearEdicionAsistida(producto,
propuesta, opciones)`. Batería: `test_edicion.js`.

---

## B · Hallazgos de auditoría — la misma elección

**Hoy:** `Auditar catálogo` produce hallazgos de formato (`auditarCatalogo`,
congelado) y de clasificación (`auditarClasificacion`). Son una lista que se lee
y no se puede accionar.

**Se añade** a cada hallazgo dos botones: **«Corregir aquí»** (edición manual del
producto, con antes/después) y **«Que lo arregle el asistente»**.

**Lo que reutiliza, sin duplicar nada:**

- `Edicion.planearMasiva` para agrupar hallazgos del mismo tipo
- `Edicion.firmar` / `Edicion.aplicar` para la confirmación
- El mismo `<AntesDespues>` del punto A
- `Bitacora.anotar` con `origen: "asistente"`

**El aviso explícito que pediste**, antes de aplicar y nunca en silencio:

> El asistente propone cambiar **familia** de «PLOMERIA» a «PLOMERÍA Y TUBERÍA»
> en **23 productos** de la categoría TUBERÍA DE PRESIÓN.
> [Ver los 23] · [Aplicar] · [Cancelar]

**Caso límite crítico:** un hallazgo de auditoría puede afectar a productos que
el asistente **no debería tocar todos igual**. Si la propuesta produce el mismo
valor para todos, es masiva; si produce uno distinto por producto, se muestra la
lista completa antes de aplicar, no un resumen. El umbral no es de cantidad: es
de si el cambio es uniforme.

---

## C · Recorrido de inicio — permanente

**Hoy:** `estreno.js` deduce el estado de los datos y muestra el siguiente paso.
Desaparece cuando el negocio está listo. Eso está bien para el arranque, y es
justo lo que **no** sirve para alguien nuevo del equipo que entra al sexto mes.

**Se separa en dos cosas:**

1. **El estreno** (lo que ya existe): estado del negocio, se apaga solo.
2. **La guía**, nueva y permanente: accesible siempre desde un botón «¿Por dónde
   empiezo?», con el orden recomendado **por tipo de tarea**:

| Quiero… | El orden |
|---|---|
| **Crear** un producto | Descríbelo en el chat → revisa nombre y referencia → aprueba la categoría si es nueva → ponle precio |
| **Editar** uno | Búscalo → «Editar» si sabes qué cambiar, «Editar con el asistente» si no → mira el antes/después → confirma |
| **Auditar** | Auditar catálogo → agrupa por tipo de hallazgo → corrige en bloque los uniformes → uno a uno el resto |
| **Importar** | Descarga la plantilla (o exporta lo que ya tienes) → llena → sube → **mira la vista previa** → aprueba categorías nuevas → aplica |

**Decisión de diseño:** la guía es **contenido, no lógica**. Vive en un módulo
`guia.js` como datos, sin estado y sin condiciones. Así se corrige el texto sin
tocar código que pueda romperse, y se traduce a otro negocio cambiando datos.

---

## D · «Parámetros de Ferretería INEDIT» — que se entienda

**Primero hay que mirar qué hay.** Hoy la pestaña Calculadora pide, sin
explicación: `responsableIva`, `ivaVenta`, `retefuente`, `reteica`,
`gastosOperativos`, `margenPiso`, `margenOptimo`, `limiteBajo`, `limiteMedio`,
`rotacion`, `merma`, `perecedera`.

Son doce campos y **ninguno dice qué pasa si te equivocas**.

**Se añade** a cada uno: qué es, por qué importa y qué pasa si está mal. En
lenguaje de mostrador, no de contabilidad. Ejemplos del tono buscado:

- **Gastos operativos (%)** — Lo que te cuesta tener la tienda abierta (arriendo,
  servicios, sueldos), como porcentaje de lo que vendes. *Por qué importa:* sin
  esto el precio parece que deja ganancia y en realidad no alcanza a pagar el
  local. *Si lo dejas en cero,* el asistente calculará márgenes que no existen.
- **Margen piso (%)** — Por debajo de esto no vendes, aunque el cliente
  presione. *Por qué importa:* es el número que te protege en una negociación.
- **Rotación** — Cuántas veces al año vendes todo lo que tienes de ese producto.
  *Por qué importa:* algo que rota una vez al año necesita más margen que algo
  que rota doce.

**Decisión:** las explicaciones viven junto a la definición del campo (en
`precio.js`, donde ya están `CAMPOS_PORCENTAJE` y `CAMPOS_MONTO`), no sueltas en
el JSX. Un campo nuevo sin explicación debe ser visible en revisión, no
descubrirse en producción.

---

## E · Historial visible **y accionable**

**Hoy:** el modal «Historial» lista las entradas. Se ve, no se puede hacer nada.

**Se añade:**

1. **Filtros** por tipo: producto · precios · creaciones · exportaciones · todo.
   *Ojo:* hoy la bitácora **no registra creaciones ni exportaciones** — solo
   ediciones. Hay que empezar a anotarlas (`origen: "creacion"` y
   `origen: "exportacion"`), y decir claramente que el historial arranca desde
   este cambio: no se puede inventar el pasado.
2. **Revertir esa acción puntual**, que es lo que falta. `Bitacora.cambiosInversos`
   ya devuelve los cambios al revés; el botón los pasa por `Edicion.editar` con
   `origen: "sistema"` y motivo «revertido desde el historial».

**Los casos límite que hacen que esto sea correcto y no peligroso:**

| Situación | Qué debe pasar |
|---|---|
| El producto cambió otras 3 veces después | Se avisa: «este producto cambió 3 veces después; revertir esto deshace solo ESTE cambio». Se muestra el valor actual, no el de entonces |
| El producto ya no existe (está en la papelera) | Se ofrece restaurarlo primero. Revertir sobre algo borrado no se hace en silencio |
| Revertir crearía un duplicado de referencia | `revisar` lo bloquea, como cualquier edición. El historial no es una puerta trasera |
| Revertir una tanda masiva completa | `Bitacora.lotesDe` ya las agrupa por instante. Se ofrece «revertir las 23 juntas», con su propia vista previa |
| Revertir un revertido | Es un cambio como otro: deja su entrada. La bitácora nunca se edita ni se borra, solo crece |

**Regla que no se negocia:** revertir **no borra la entrada original**. Añade una
nueva. Una bitácora que se puede editar no sirve para nada.

---

## F · Productos recién creados

**Por qué importa ahora:** el ERP y el asistente son dos sistemas separados. Lo
que se crea aquí hay que replicarlo allá, y hoy nada dice qué falta.

**Se añade** una vista «Recién agregados» con los últimos N productos por
`guardadoEn`, con familia, categoría, referencia y precio; y un marcador
**«replicado en el ERP»** que el usuario tilda a mano.

**Decisión:** el marcador es un dato del producto (`replicadoEn: <fecha>`), no
una lista aparte. Una lista aparte se desincroniza; un campo viaja con el
producto y sale en el export.

**Caso límite:** un producto editado después de replicarse vuelve a estar
pendiente. Se compara `guardadoEn` con `replicadoEn` — si es posterior, se
muestra como «cambió después de replicarse».

---

## G · Detección de productos parecidos al crear

**Hoy:** `sonGemelas` compara categorías plegando acentos y detecta la misma
palabra base. La compuerta la usa para no crear categorías gemelas.

**Se añade** el mismo criterio aplicado a **productos**, antes de guardar uno
nuevo: se comparan nombre normalizado, categoría y atributos clave.

**Avisa, no bloquea** — como pediste:

> Antes de guardar: hay 2 productos parecidos.
> · TUBO PVC PRESIÓN 1" · TB-PVC-PR-1 · $12.400
> · TUBO PVC PRESIÓN 1 PULGADA · TB-PVC-PR-1-PL · $12.400
> [Guardar igual] · [Ver el parecido] · [Cancelar]

**Decisión de diseño, y es la que hace que esto no moleste:** el umbral de
parecido tiene que ser **alto**. Un aviso que salta siempre se aprende a ignorar
en dos días, y entonces no protege nada — es el mismo razonamiento que calibró el
límite de login a 20 intentos. Se mide contra los 737 reales antes de fijar el
umbral: si avisara en más del 5% de las creaciones, está mal calibrado.

**Módulo nuevo:** `parecidos.js`, puro, con batería propia y **casos dorados
sacados de los 24 nombres repetidos que ya tenemos en producción**.

---

## H · «Qué cambió desde la última vez que entré»

**Se añade** un panel corto al abrir el catálogo: productos nuevos, ediciones y
exportaciones desde la sesión anterior. Sale del mismo dato de la bitácora.

**El detalle que decide si esto funciona:** ¿qué es «la última vez que entré»?

- **No** la última sesión de este navegador (se pierde al limpiar caché y miente
  entre dispositivos).
- **Sí** una marca por negocio: `config:ultimaVisita:{ws}`, que se escribe al
  **salir** del catálogo, no al entrar. Si se escribiera al entrar, el panel se
  vaciaría antes de que nadie lo leyera.

**Casos límite:** primera visita (no hay marca → no se muestra el panel, no se
inventa un «0 cambios»); sin cambios (no se muestra nada, el silencio también es
información); más de 200 cambios (se resume por tipo, no se lista).

---

## I · Vista filtrada «sin precio» *(propuesta de Sebastián)*

**Dato de hoy: 247 de 737 productos no tienen precio.** Eso es un tercio del
catálogo, y para saberlo hay que preguntar.

**Se añade** un filtro «sin precio» en el catálogo y un contador visible en las
estadísticas de arriba, junto a PRODUCTOS / FAMILIAS / CATEGORÍAS. Cada fila con
enlace directo a la calculadora con la categoría precargada — la vía 2 que ya
existe (`calcularPrecioDe`).

**Se suma, porque es el mismo problema:** «sin precio» no es lo único que falta.
Se propone un filtro **«por completar»** con tres pestañas: sin precio (247), con
observaciones (61), sin marca. Un solo sitio para el trabajo pendiente.

**Evaluación honesta:** de los once puntos, este es el de **mejor relación entre
esfuerzo y valor**. Es un filtro sobre datos que ya están cargados, no necesita
módulo nuevo ni batería nueva, y resuelve un tercio del catálogo.

---

## J · Exportar «modificado desde…» *(propuesta de Sebastián)*

**Se añade** al exportador un selector de fecha: solo productos con
`guardadoEn` posterior. Y un atajo «desde la última exportación», que sale de la
bitácora si se registran las exportaciones (punto E).

**Decisión:** la columna `ID` ya viaja en el export, así que un archivo parcial
reimporta sin problema — cada fila encuentra su producto. Esto **solo funciona
porque el bloque 3 existe**; sin ID, un export parcial reimportado habría creado
737 duplicados.

**Caso límite:** un producto borrado después de la última exportación no aparece
en un export por fecha, y el ERP no se enteraría. Se añade una hoja
«BORRADOS DESDE» con lo que pasó a la papelera en ese periodo.

---

## K · Aviso de papelera por vencer *(propuesta de Sebastián)*

**Hoy:** la papelera se auto-purga a los 15 días. `Papelera.diasRestantes` ya
calcula lo que falta y `ordenarPorUrgencia` ya los ordena. **Producción tiene 266
productos en papelera ahora mismo**, y nada avisa.

**Se añade** un aviso en el catálogo cuando algo vence en ≤3 días, con enlace a
la papelera filtrada por urgencia.

**Decisión:** el aviso es **descartable pero vuelve** al día siguiente si sigue
habiendo algo por vencer. Un aviso que se puede apagar para siempre no es un
aviso, es un adorno.

---

## Mi lectura del orden

No es una recomendación de qué recortar: es en qué orden construirlo para que
cada pieza se apoye en la anterior.

| Orden | Puntos | Por qué van juntos |
|---|---|---|
| **1** | **I, K** | Filtros y avisos sobre datos que ya existen. Sin módulo nuevo, sin batería nueva, valor inmediato (247 sin precio, 266 en papelera) |
| **2** | **E, H** | Las dos necesitan que la bitácora registre creaciones y exportaciones. Hacer ese cambio una vez y construir las dos encima |
| **3** | **A, B** | Comparten el `<AntesDespues>` y el patrón de confirmación. B es A aplicado a los hallazgos: construir A primero hace B casi gratis |
| **4** | **F, J** | Las dos son «no desalinearse con el ERP». J necesita que E registre exportaciones |
| **5** | **G** | Módulo nuevo con calibración contra datos reales; es el que más puede molestar si se hace rápido |
| **6** | **C, D** | Contenido, no lógica. Se pueden escribir mientras se construye lo demás y se corrigen sin riesgo |

**Lo que sugiero adelantar aunque no lo hayas pedido:** que la bitácora empiece a
registrar **creaciones y exportaciones desde ya**, aunque las pantallas E y H
lleguen después. Cada día que pasa sin registrarlo es historial que no se puede
recuperar — y a diferencia del código, el pasado no se puede construir luego.

---

## Lo que NO propongo hacer

- **Revertir automáticamente** nada. Todo revertido pasa por vista previa.
- **Un panel de métricas.** `/api/salud` ya contesta lo que hay que saber.
- **Sincronización automática con el ERP.** F y J dan visibilidad para que una
  persona decida. Sincronizar dos sistemas sin que nadie mire es cómo se pierden
  catálogos.

## Verificación

Cada punto con módulo nuevo lleva batería propia (`parecidos.js`, `guia.js`) y
los que extienden módulos existentes amplían la suya. **Las 21 baterías actuales
(897 ✓) siguen en verde antes de cualquier push**, y los tres puntos que tocan
datos —E revertir, F replicado, J export parcial— se prueban contra el catálogo
real de 737 antes de tocar producción.

---
---

# Actualización · lo que cambió tras el ciclo de bugs de uso real

> Añadido después de que Sebastián usara la app de verdad y aparecieran diez
> bugs. **Esta sección manda sobre lo escrito arriba** donde se contradigan.

## Tus ajustes, incorporados

### A · El precio, editable como un campo más
El formulario de edición manual gana **PRECIO_VENTA como campo normal**. La
calculadora deja de ser el único camino: es para **recalcular con margen**, no
para corregir un número que ya está decidido.

Cuidado con una cosa: `precioFijado.js` distingue de dónde salió cada precio, y
un precio escrito a mano **debe nacer protegido** (`origen: "dueño"`) — si no, la
siguiente recalculada se lo lleva por delante. La función ya existe
(`registroDelDueno`); solo hay que llamarla desde el formulario.

### A-bis · Actualización masiva de precio
Función aparte, para cuando un proveedor sube costos. Reutiliza el patrón del
bloque 6 —planear, firmar, aplicar, bitácora— con dos modos:

- **por porcentaje**: «sube 8% todo lo de la familia X»
- **por valor fijo**: «pon 12.400 a estos productos»

**Y aquí se cruza con el bloque 9:** si entre los seleccionados hay precios
puestos por el dueño, se listan aparte y se confirman uno a uno, no en bloque.
Subir un 8% a 200 productos es rutina; pisar 12 precios negociados sin decirlo
es lo que el bloque 9 vino a impedir.

### Calculadora · el nombre arriba
El producto que se está editando va en la **cabecera del modal**, no al pie.

### C · Ayuda en el momento, no solo en una pantalla aparte
«Cambiar un grupo», «Historial», «Importar estructurado» y «Auditar» llevan una
línea corta debajo del botón que dice qué hacen. La guía permanente se queda,
pero **nadie va a buscar ayuda para algo que no sabe que existe**.

## Lo que el ciclo de bugs enseñó, y cambia cómo construir lo demás

### 1 · Una función nueva sin su fuente única es una fuente que se desincroniza
El bug crítico —«33 esperando» con el panel vacío— no fue un error de cálculo:
fue que el contador leía una fuente y el panel otra. La cura no fue
sincronizarlas, fue **eliminar la segunda**.

**Aplicado al plan:** los puntos **E** (historial), **F** (recién creados),
**H** (qué cambió) y **I** (sin precio) son todos *vistas sobre datos que ya
existen*. Ninguno debe guardar su propio estado derivado. Si una vista necesita
un dato que no está, se añade **al dato**, no a una lista paralela.

### 2 · Lo retenido no se cierra
Al aplicar, las 33 filas se descartaban sin traza. **Regla nueva:** ninguna
pantalla que retenga trabajo puede cerrarse perdiéndolo. Aplica al punto **B**
(hallazgos sin corregir) y al **G** (parecidos sin decidir).

### 3 · Un desliz no puede apagar la regla
`abreviaturasFijadas` dejaba de reforzar una palabra en cuanto había dos formas
—por no elegir por el dueño—, y eso convertía un desliz en permanente: toda la
tanda seguía divergiendo. Con 29 usos de `LE` y 1 de `LC` no hay dos criterios,
hay uno y un error.

**Aplicado al punto G (parecidos):** el umbral no debe apagarse cuando hay ruido.
Y al **D**: un parámetro mal puesto una vez no debe volverse el valor de
referencia.

### 4 · El ejemplo enseña más que la regla
RULE_BASE decía la regla correcta del número mixto, pero sus dos ejemplos eran
`2"1/2` **pegados**, y los nombres reales vienen con espacio: solo acertaba en 8
de 83 casos.

**Aplicado a todo el plan:** cada regla nueva que se le enseñe al asistente lleva
ejemplos de **las formas de entrada reales**, no de la forma ideal. Y donde haya
regla nueva, hay que medir contra los 826 antes de darla por buena.

### 5 · Medir antes de reparar, siempre
El caso reportado (`TAPÓN ROSCADO PAVCO 1/2`) estaba **correcto**; el bug real
eran otras 82 referencias que nadie había mirado. Si hubiera «arreglado» lo
reportado, habría tocado lo que funcionaba y dejado lo roto.

**Regla:** ningún punto del plan que toque datos se construye sin medir primero
el alcance real contra producción.

### 6 · El orden de las reparaciones importa
Corregir las tejas antes de sacar los duplicados habría hecho que dos productos
aterrizaran en la misma referencia — arreglar una cosa creando otra. **Toda
reparación masiva comprueba, antes de escribir, que su resultado no colisiona**;
y distingue lo que ya estaba roto de lo que rompería ella.

## Sobre la navegación del catálogo — mi lectura

**Sí vale la pena, y va antes que construir más.** Tres razones con dato:

1. **826 productos en una lista plana.** Las estadísticas dicen 13 familias y 42
   categorías, pero la lista no usa esa jerarquía para navegar: hay que
   desplazarse.
2. **Ya construimos funciones que nadie encontraría.** «Cambiar un grupo»,
   «Historial» y el filtro de observaciones existen y están enterrados en una
   barra de herramientas. El punto C nació de eso.
3. **Los bugs de hoy se veían a simple vista** —tejas con tres abreviaturas, una
   al lado de otra— y nadie los vio hasta importar de nuevo. Un catálogo
   navegable por familia y categoría **es también una herramienta de auditoría**.

**Mi recomendación:** meterlo como punto **L**, y ponerlo **junto a I y K en la
primera tanda** — las tres son sobre datos ya cargados, sin módulo nuevo. En
concreto: familias colapsables con su conteo, categorías dentro, y los productos
solo al abrir una categoría. Es el árbol que el estándar ya define; hoy la
pantalla no lo aprovecha.

**Lo que NO recomiendo:** rediseñar la ficha de producto ni el chat. El problema
medido es de *navegación entre muchos*, no de cómo se ve uno.
