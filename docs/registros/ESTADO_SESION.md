# Estado de la sesión — Asistente INEDIT

> Lo lee una sesión nueva para saber dónde quedó todo. Lo mantiene al día el comando `/mantenimiento-proyecto`. Es la verdad del momento, no un recuerdo.

**Última actualización:** 2026-07-31
**Último commit:** `c527a6b` — Compuerta de categorías verificada con dato real

## Dónde estamos

- **Rama:** `dev` (upstream `origin/dev`). **Todo se acumula en el PR #2** hacia `main` — una sola rama hasta cerrar las 7 fases; nada se fusiona a `main` sin OK del usuario.
- **Railway:** proyecto `gentle-tenderness`, entorno `production`, servicio `asistente-inedit`. El despliegue se dispara por push a `main` (aún no fusionado); la BD Postgres solo escucha en la red interna. **Nota de entorno (2026-07-27):** en esta máquina `railway ssh`/`railway connect --tunnel-only` enrutan al gateway de gestión (canal SSH no soportado) y la BD no tiene proxy TCP público → no se puede alcanzar la BD de Railway desde aquí. La verificación de SQL concurrente se hizo contra un **Postgres real local** (`embedded-postgres`, motor 18.4): la semántica de `FOR UPDATE`/READ COMMITTED es del motor, idéntica a la de Railway.
  - **⚠ AVISO PENDIENTE (no investigar ahora):** si `railway ssh`/el túnel **siguen sin funcionar** cuando toque **inspeccionar datos reales en producción** (tras el despliegue final), habrá que resolverlo entonces — candidatos: actualizar el CLI (`railway upgrade`), `railway setup agent`, o habilitar temporalmente el proxy TCP de Postgres con consentimiento. Se deja anotado a propósito; se aborda cuando ese momento llegue, no antes.
- **Al cerrar la Fase 7:** búsqueda exhaustiva de errores/huecos/escenarios caóticos sobre el conjunto completo (Ultracode) **antes** de fusionar a `main`.

## Fases (paquete de 7)

| Fase | Estado |
|---|---|
| 1a lectura masiva + escape LIKE · 1b motor de planes + empresaId | ✅ cerradas |
| 2a pre-vuelo · 2b-límites techo diario · 2b-resistencia lote con memoria | ✅ cerradas |
| 3 pieza compartida de guardado | ✅ cerrada |
| 4a calculadora · 4b enganches · 4c refuerzo de prompt + auditoría de clasificación | ✅ cerradas |
| 5 papelera y selección múltiple | ✅ cerrada |
| **6 inventario** | ✅ **cerrada** (cantidad atómica con `FOR UPDATE`, umbral en dos capas, valor de inventario) |
| **6.5 correcciones de importación** | ✅ **cerrada** (tope por tanda retomable, borrador persistente, faltaDiferenciador, plegado de acentos) |
| **7·A identidad** | ✅ **cerrada** (tokens negro/blanco/cian, referencia como firma, modo bodega, móvil, contraste medido) |
| **7·B interfaz** | ✅ **cerrada** (plan, modo de trabajo, consumo honesto, arranque en frío, buscar global) |

## Lo que falta — ORDEN CONFIRMADO (nada se aloja en Railway antes de estos cuatro pasos)

1. ~~Fase 7 — interfaz~~ ✅ **LA TANDA DE SIETE FASES ESTÁ COMPLETA.**
2. **Examen del Excel real de Ferretería (600+ productos, creciendo) en un negocio de PRUEBA** — no el real (48% bajo categorías "cajón" de triage; no contaminar el aprendizaje). **Etapa 1 — solo pre-vuelo, SIN tokens:** detectar los 9 duplicados, **conservar** los 5 con precio distinto (`faltaDiferenciador`), separar *sin precio* (102) de *sin marca* (368/372). `PRECIO_VENTA` = venta, **NUNCA** costo. Categoría/familia **dadas por el dueño** se respetan tal cual. **Etapa 2 — import real** solo si la 1 sale limpia.
3. **Auditoría exhaustiva (Ultracode)** sobre el conjunto completo del PR #2.
4. **Fusión a `main` + despliegue** (el push a `main` dispara el deploy).

**En paralelo (lo hace el usuario):** ajuste de **IN-05-07** para la medida mixta `2"1/2` (hoy `2/1/2`, ambiguo con el rango) + cambio de `RULE_BASE` para que el asistente **pregunte el dato diferenciador** en "mismo nombre, precio distinto". Al llegar, alinear `RULE_BASE` (congelado) + validador inline + `validador_v6.js` (congelado) — coordinado y aprobado.

## Deuda diferida documentada

- `docs/registros/Pendientes_Login_Empresa_Fase2.md` — 5 pendientes atados al login por empresa.
- `docs/registros/Deuda_Catalogo_Electricos.md` — 11 cruces de clasificación + 1 categoría delgada, para corregir producto por producto.
- **Limbo del pendiente abandonado (Fase 6.5):** `resolverPendiente` quita la pregunta de la cola visible antes de guardar; si se abandona el chat, desaparece de la vista sin guardarse. **No es pérdida de dato** (sigue en `estado.pendientes`, reaparece al retomar), pero es inconsistencia de UI. Arreglo limpio difiere: toca el flujo delicado de `confirmar()`.
- **Escáner de código de barras con la cámara (Fase 7B) — DIFERIDO con razón:** `BarcodeDetector` **no existe en Safari ni en ningún navegador de iOS** (todos usan WebKit), así que fallaría en silencio justo en el iPhone de bodega. La alternativa sería un **decodificador WASM** (zxing/zbar): dependencia nueva + permisos de cámara, que no vale la pena introducir antes de congelar para Ultracode y el despliegue. **La necesidad real ya está cubierta:** el buscador global (`/` o Ctrl-K) busca por código de barras, así que un **lector Bluetooth** —que se comporta como un teclado— resuelve el escaneo hoy sin construir nada. Se retoma solo si aparece la necesidad concreta de escanear con la cámara del teléfono.

## Herramientas del proyecto

- **Baterías (`npm test`) — once:** validador 42 · paridad 42 · calculadora 32 · clasificación 39 · papelera 18 · inventario 23 · importación 56 · identidad 25 · modelos 20 · límites 30 · categorías 30. Cada módulo `lib/` nuevo estrena la suya.
- **Skills (2):** `verificacion-pre-merge`, `clasificacion-inedit`. Deliberadamente pocas — el aprendizaje por fase va al Registro, no a skills nuevas. *(Nota de juicio, no de medición: el objetivo "8–12" de CLAUDE.md sigue sin alcanzarse porque pocas cosas cumplen el criterio estricto de creación; no se inventan skills para llenar el rango. Claude Code no expone conteos de disparo, así que esto es estimación.)*
- **Comandos (4):** `/diagnostico`, `/verificar`, `/pr-borrador`, `/mantenimiento-proyecto`.

---

## 2026-08-04 · Ronda de bugs de uso real — estado al agotar contexto

**Rama `dev` en `df7435a`. Producción: 826 productos. 21 baterías, 930 ✓ / 0 ✗.**
Plan de Fase 8 v2 **aprobado** (incluido el punto L de navegación, en la primera
tanda junto a I y K). Nada tocado en `main`.

### Cerrado y verificado

| # | Bug | Causa raíz | Estado |
|---|---|---|---|
| 1 | Panel de aprobación vacío con «33 esperando» | Dos colas distintas: el contador leía `plan.resumen.pendientes`, el panel `lote.resultados.pendientes`. Y al aplicar, las 33 filas se descartaban sin traza | Arreglado: se decide en la vista previa, sin segunda cola. Verificado en interfaz |
| 2 | Referencias con fracción | El caso reportado estaba bien; el bug eran 82 referencias con guion, pegadas o doble barra | 82 reparadas en producción, derivando la forma del nombre |
| 3 | ¿Guion o guion bajo? | No era cambio de criterio: RULE_BASE enseñaba la regla con ejemplos **pegados** (`2"1/2`) y los nombres reales vienen con espacio | Regla reescrita con las dos caras y todas las formas de entrada |
| 4 | Misma palabra, tres abreviaturas | `abreviaturasFijadas` dejaba de reforzar una palabra en cuanto había dos formas → un desliz se volvía permanente. Y el tope de 40 cortaba por posición | Cuenta usos y refuerza la mayoritaria (2/3); tope 200 por frecuencia. 13 tejas unificadas, 3 duplicados a papelera, `TRASPARENTE`→`TRANSPARENTE` |
| 5 | Tanda 26 → reportó 36 | Las pendientes heredadas se contaban contra un total que solo cuenta las líneas de esta tanda. Estado real: `lineas: 6`, `pendientes: 25` | Se informan aparte. **No se creó un cuadre nuevo**: `cuadreDelReporte` ya existía |
| 6 | «Resolver varias» pierde precio/cantidad | Reenvía como texto plano; `datosFila` se reconstruía desde un texto sin columnas | El dato viaja **por línea**, no por posición. 12 casos de batería |
| 7 | No se podía sacar de la cola | Ignorar no servía: la cola se arrastra, así que volvía cada tanda | Botón «Sacar»; pasa a `excluidas` con motivo, sigue en el reporte |
| 8 | Aviso de categoría invisible | Píldora cian entre píldoras cian | Rojo de marca, dice que hay productos esperando, latido lento, respeta `prefers-reduced-motion` |

### NO empezado — sin nada a medias

- **Bug 9** — precios que no se guardaron en la importación de IA. *Pista del
  ciclo:* mismo patrón que el bug 1 (un camino que se salta un paso que el otro
  sí corre). Mirar `aplicarPrecioDeFila` frente a lo que hace `resolverGrupoCategoria`.
- **Bug 10** — verificación de similares también en carga masiva. Es el punto G
  del plan; confirmar que corre en import, no solo en creación interactiva.
- **Revisión de seguridad completa** — incluida la cobertura del límite de
  peticiones sobre las rutas nuevas (resolución de categorías en la vista previa,
  `descartarPendiente`).
- **Fase 8 entera** — orden aprobado: I, K, L → E, H → A, B → F, J → G → C, D.

### Para quien retome

Los scripts de medición y reparación contra producción quedaron en el
scratchpad de la sesión (`repararMixtos.mjs`, `seguridadYHumo.cjs`,
`verificarProd.mjs`, `servidorUI.cjs`). El patrón que funcionó en los ocho bugs:
**medir contra producción antes de tocar, distinguir lo que ya estaba roto de lo
que rompería el arreglo, y comprobar que la corrección no crea el problema que
viene a resolver.**

---

## 2026-08-04 (cont.) · Bugs cerrados y Fase 8 empezada

**Rama `dev`. 22 baterías, 981 ✓ / 0 ✗. `main` sin tocar.**

### Los diez bugs, cerrados

Los ocho de la tanda anterior más:

- **9 · Precio perdido al resolver una pendiente en el chat.** Comparé
  `aplicarPrecioDeFila` contra `resolverGrupoCategoria` como estaba previsto: los
  **dos lo aplican bien**. El que faltaba era un tercero — `resolverPendiente`
  manda la pendiente al chat y `confirmar()` no conocía `datosFila`. Ahora los
  datos viajan con la pendiente; la cantidad se inyecta antes de escribir y el
  precio se aplica después. Y no se ofrece calculadora ni conteo si la fila ya
  traía el dato.
- **10 · Parecidos en carga masiva.** Es el punto G, así que el módulo se
  construyó una vez y se conectó a las dos puertas.

### Revisión de seguridad — completa

Cinco sistemas confirmados contra el bundle desplegado. **Las dos rutas nuevas de
hoy no son endpoints nuevos**: ambas escriben por `/api/kv`, así que heredan
`requireSession` y `limitar("escritura")`. Verificado en vivo — 401 sin sesión
las dos, y las dos vuelven con `X-Limite-Restantes`. Claves fuera de git y del
código.

### Fase 8 — hecho

| Punto | Estado |
|---|---|
| **I** · «Por completar» | Barra de filtros con conteo (sin precio / por revisar / sin marca). Las píldoras en cero no se pintan |
| **K** · Papelera por vencer | Aviso a ≤3 días con enlace directo |
| **L** · Navegación | **Corregí mi propia lectura del plan:** el catálogo YA era colapsable; lo que no hacía era usarlo (`colapsadas` arrancaba vacío). Ahora entra colapsado por familia si pasa de 60 productos, con «Abrir/Cerrar todo». Y buscar o filtrar **ignora el colapso** — sin eso, buscar sobre un catálogo cerrado no enseñaba nada |
| **E** · Historial accionable | Creaciones y exportaciones ya se registran. Botón «Revertir» que pasa por `Edicion.editar`, avisa de cambios posteriores, pide restaurar si está en papelera, y **añade** entrada en vez de borrar la original. Crear y exportar no son revertibles |
| **H** · Qué cambió | Resumen al abrir. La marca se escribe al **salir**, no al entrar |
| **A** (parcial) | Precio editable como campo del formulario, **nace protegido**. Nombre del producto arriba en la calculadora |

**Calibración de G, con dato:** contra los 826 reales, el umbral 0,75 avisa en el
**22%** — no en el <5% que yo había supuesto en el plan. Pero al mirar *qué*
avisa no es ruido: son pares reales con marca / sin marca (`LLANA LISA 11"
ALUMINIO` y `LLANA LISA TRUPER 11" ALUMINIO`). El catálogo ya tiene ~186
productos con posible gemelo. Se fijó en 0,75 porque el caso que lo destapó
puntúa exactamente eso.

### Falta de Fase 8

- **A** (resto): «Editar con el asistente» por ID + antes/después obligatorio en
  los dos caminos + actualización masiva de precio (cruzada con el bloque 9)
- **B**: hallazgos de auditoría accionables
- **F**: productos recién creados / replicado en el ERP
- **J**: exportar «modificado desde…» — **ya tiene de dónde**: las exportaciones
  se registran desde este commit
- **C**: guía permanente + ayuda junto a los botones
- **D**: explicación de los parámetros

Nada a medias: cada punto hecho está construido, probado y en el bundle.

### Fase 8 · segunda tanda (mismo día)

Hecho además: **`<AntesDespues>` compartido**, **precio masivo** con el cruce del
bloque 9, **J** (exportar solo lo cambiado) y **F** (visto del ERP).

**Falta, y nada empezado:**

- **A (resto)** · «Editar con el asistente». Lo que hay que respetar al
  construirlo: abrir el chat con el producto cargado **por `idInterno`**, nunca
  por referencia; **firmar el estado de partida** —si el producto cambia mientras
  el chat piensa, la propuesta es sobre algo que ya no existe, el mismo problema
  que `Edicion.firmar` resuelve en la masiva—; y **descartar la propuesta entera**
  si la IA devuelve un producto sin `idInterno` o con otro. `<AntesDespues>` ya
  está y se usa tal cual. Falta también enganchar `<AntesDespues>` al formulario
  manual (hoy guarda directo).
- **B** · Hallazgos de auditoría accionables. Reutiliza `Edicion.planearMasiva`,
  `firmar`/`aplicar` y `<AntesDespues>`. El caso límite decidido: si la propuesta
  da el **mismo** valor para todos, es masiva; si da uno distinto por producto,
  se muestra la lista completa. El umbral no es de cantidad, es de uniformidad.
- **C** · Guía permanente por tipo de tarea + ayuda corta junto a los botones.
  Decidido: vive en `guia.js` **como datos**, sin estado ni condiciones, para
  corregir el texto sin tocar código.
- **D** · Explicación de los doce parámetros de la calculadora. Decidido: las
  explicaciones van **junto a la definición del campo** en `precio.js` (donde ya
  están `CAMPOS_PORCENTAJE` y `CAMPOS_MONTO`), no sueltas en el JSX — así un
  campo nuevo sin explicación se ve en revisión.

**Estado: `dev` en `a0659f6`. 22 baterías, 996 ✓ / 0 ✗. Build verde. `main` sin
tocar desde `e57a709`.** Producción sigue sirviendo ese commit; todo lo de estas
dos tandas está en `dev` esperando fusión.
