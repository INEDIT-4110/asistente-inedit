# Especificación — Motor de Precio y Rentabilidad (Calculadora INEDIT)

> Documento de decisiones para Claude Code. La matemática ya está construida y probada en `calculadora_margen.js` (32/32 en `test_calculadora.js`, con los 11 casos del Excel v3 como casos dorados). Aquí se explica QUÉ hace y CÓMO se integra, para que ninguna sesión futura tenga que reconstruirlo.

## 1. Principio rector: motor genérico, datos por negocio

El módulo `calculadora_margen.js` es **puro y sin datos de industria**. No sabe qué es "PANELES LED" ni que INEDIT usa 30%. Toda cifra de negocio —margen, gastos operativos, umbrales, merma, rotación, IVA— **entra por parámetro**. INEDIT (Ferretería y Eléctricos) trae sus valores; una carnicería o panadería, los suyos. Esto es lo que permite que el asistente sirva a cualquier negocio sin nada quemado.

**De dónde salen los datos en el asistente:** del aprendizaje por negocio que ya existe (`learn:{negocio}:...`). El margen, la rotación y la merma se guardan **por categoría** dentro de cada negocio. Los gastos operativos y los umbrales viven en la configuración del negocio (los fija el administrador una vez). El módulo solo recibe esos valores y calcula.

## 2. Las TRES vías (mismo motor detrás)

El módulo es la única fuente de la matemática; las tres vías lo llaman:

1. **Pestaña Calculadora** — panel propio, siempre disponible junto a Crear / Catálogo / Negocios. Se usa sin haber creado ningún producto, para tantear un precio suelto. Calculadora completa (gastos, categoría, los tres precios, estudio de mercado, GMROI).
2. **Al terminar un producto** — tras guardar, el asistente ofrece *"¿Calculamos su precio?"*. Si acepta, abre la misma calculadora **con la categoría y el nombre ya precargados**, y al terminar **el precio queda guardado junto al producto**. Ese enlace producto→precio es lo propio de esta vía.
3. **En el chat** — si el usuario pide un precio por texto ("¿a cuánto vendo un panel que me costó 7.500 al 30%?"), la IA extrae los datos y **llama al módulo** para dar el número exacto. La IA conversa; el módulo calcula. Nunca un número "estimado" hablando: siempre calculado, como la validación.

**Regla:** las tres importan `calculadora_margen.js`. Si algún día se corrige una fórmula, se corrige en las tres a la vez.

## 3. Qué hace el motor (funciones públicas)

- `cotizar(entrada, negocio)` — **orquestador de alto nivel**, el que llaman las tres vías. Recibe el producto + los parámetros del negocio y devuelve la ficha completa: costo efectivo, precio final cerrado, resultado real (margen bruto y utilidad neta), los tres precios, descuentos, GMROI y **decisión** con motivo. Un solo punto de entrada.
- `costoEfectivo(...)` — IVA descontable o no + flete directo + merma (división por 1−merma).
- `precioDesdeMargen(...)` — el método protegido: dividir por (1 − margen − retenciones).
- `margenBrutoDesdeNeto(neta, gastos)` — convierte "quiero ganar X neto" en el margen bruto necesario.
- `cerrarPrecio(precio, tramos)` — la escalera: cierra en centena exacta, solo sube.
- `resultadoReal(...)` — recalcula sobre el precio cerrado; da utilidad neta si hay % de gastos.
- `descuentoMaximo`, `rangoDescuento`, `precioMinimo`, `puntoEquilibrio`.
- `gmroi(margen, rotacion)` + `veredictoGmroi`.
- `estudioMercado(...)` — el mercado pone el precio, dice si te sirve; si cae bajo el piso, avisa que es problema de costo, no de precio.

## 4. Las correcciones que trae respecto al Excel original del usuario

1. **IVA del proveedor**: si la empresa es responsable de IVA, ese IVA es descontable, **no costo** (bajaba los precios ~19% frente al Excel viejo).
2. **Retefuente**: va al denominador junto al margen — `C/(1−m−r)`, no `C/((1−m)(1−r))`.
3. **Semáforo de rentabilidad**: era redundante (rentabilidad = margen/(1−margen)). La decisión se toma con el **margen**; la rentabilidad informa.
4. **Decisión contra el objetivo del negocio**, no contra constantes fijas.
5. **Escalera** con escalón menor para productos baratos (no saltar +1.300 en un producto de $500).
6. **Descuento máximo** truncado hacia abajo al mostrarse.
7. **Guardas**: entradas imposibles (margen ≥100%, merma ≥100%, retenciones que sumen de más) devuelven "sin precio", nunca un número negativo.

**Añadidos que no estaban:** gastos operativos → utilidad NETA real; flete directo; merma/perecederos; punto de equilibrio; los tres precios; GMROI y rotación; estudio de mercado; modo dual (fijar margen bruto o utilidad neta).

## 5. Perecederos (para el asistente, no para el Excel)

En el asistente, la merma **solo se pregunta si la categoría está marcada como perecedera** (pilas, selladores, adhesivos en ferretería; y todo en carnicería/panadería el día de mañana). Para el resto de categorías, merma = 0 y cero fricción. La marca "perecedera" es un atributo de la categoría en el aprendizaje del negocio.

## 6. Confidencialidad (enlaza con el login por empresa, Fase 2)

Los **gastos operativos** (nómina, arriendo) son confidenciales: en el asistente deben ser visibles y editables **solo para el rol administrador** de la empresa. Quien cataloga productos ve el precio y el margen, no la nómina. Diseñar el acceso a esa configuración pensando en el rol.

## 7. Lo que hace Code y lo que NO

- Code **integra**: la pestaña, el panel, los campos, el guardado del precio junto al producto, la lectura de los datos del negocio, y el enganche en las tres vías.
- Code **no reescribe** las fórmulas (vienen probadas) ni pone valores de ninguna industria en el código.
- `calculadora_margen.js` y `test_calculadora.js` quedan en la **raíz** (junto a `validador_v6.js` / `test_validador.js`). `npm test` corre las tres baterías.
- Si la integración toca `client/src/App.jsx`, Code muestra el plan y espera OK.

## 8. Orden de despliegue

El asistente base va **primero** a producción (ya está construido y verificado). La calculadora entra como **la siguiente mejora**, no encima del despliegue inicial. Primero se estabiliza el asistente en línea; luego se suma esta función.
