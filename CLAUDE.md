# CLAUDE.md — Archivo madre · Proyecto Asistente INEDIT

> Este archivo es el **índice y las reglas** del proyecto. **Léelo primero.** No leas los demás archivos por defecto: la tabla de abajo dice qué contiene cada uno y **CUÁNDO** leerlo. Para la tarea actual (desplegar el asistente) **NO** necesitas el Sistema Maestro completo.

## Qué es el proyecto
El **Asistente INEDIT** estandariza productos (nombre oficial + referencia inteligente + validación) para INEDIT SAS. Está en **V1**; las mejoras van por bitácora versionada (vamos en la **v6**). Este repositorio convierte ese asistente en una **web desplegable en Railway**, privada por login, con base de datos **Postgres**. Todo en **español** y **ERP-neutral**.

## Estructura del repositorio
```
CLAUDE.md                 ← este archivo (raíz, en MAYÚSCULAS)
package.json · .gitignore · .env.example · README.md
validador_v6.js · test_validador.js        ← el estándar ejecutable (no se tocan)
calculadora_margen.js · test_calculadora.js ← el motor de precio (no se tocan)
test_paridad.js · test_clasificacion.js · test_papelera.js · test_inventario.js · test_importacion.js · test_identidad.js · test_modelos.js · test_limites.js · test_categorias.js
test_procedencia.js · test_precio_faltante.js · test_identidad_producto.js · test_bitacora.js · test_plantilla_erp.js
test_upsert.js · test_revision.js · test_edicion.js · test_precio_fijado.js · test_estreno.js  ← baterías que sí crecen por fase (21 hoy)
client/src/App.jsx · client/src/lib/       ← la app React. lib/: storage · asistente · planes · prevuelo · plantillas · producto · precio · clasificacion · lote · papelera · inventario · categorias · procedencia · precioFaltante · identidad · upsert · revision · edicion · bitacora · precioFijado · estreno
server/index.js · server/db.js · server/planes.js · server/techo.js · server/modelos.js · server/limites.js · server/routes/  ← routes: auth · kv · asistente · uso · salud
docs/                                      ← documentación (ARRANQUE, SISTEMA_MAESTRO, ESPECIFICACION_CALCULADORA, registros/)
.claude/skills/ · .claude/commands/        ← herramientas del equipo (SÍ van a git)
```
**Raíz = lo ejecutable · `docs/` = lo que se lee.** Los archivos nuevos siguen esa lógica: código a su carpeta, documentos a `docs/`, bitácoras a `docs/registros/`.

### Las dos carpetas `.claude` — no confundirlas
| Carpeta | Qué es | ¿Va a git? |
|---|---|---|
| **`.claude/`** (con punto, **dentro del repo**) | Herramientas **compartidas por el equipo**: `skills/` (guías que Code activa solo) y `commands/` (atajos `/diagnostico`, `/verificar`, `/pr-borrador`, `/mantenimiento-proyecto`). Quien clone el repo las tiene. | **Sí.** Se versiona y se revisa como el código. *(Excepción: `.claude/settings.local.json` está en `.gitignore` — son preferencias de cada máquina.)* |
| **`~/.claude/`** (en la carpeta de usuario) | La **memoria automática personal** de cada máquina y su configuración local. | **Nunca.** Está fuera del repo; no se sube ni se comparte. |

**Criterio para crear una skill nueva** (no es libre): solo se justifica si (a) se va a repetir en casi **cada** sesión futura, y (b) ahorra más tokens extraída que escrita en prosa. Si no cumple **ambas**, va como línea en el Registro de Mejoras, no como skill. Mantener el total entre **8 y 12**. La auditoría periódica la corre el comando `/mantenimiento-proyecto` — y **por juicio, no por telemetría**: Claude Code no expone cuántas veces se disparó cada skill, así que la regla de "eliminar la no usada en 30 días" se estima y se **marca para decisión**, nunca se auto-elimina. (Mantener una skill al día es una acción deliberada; por eso es comando, no skill.)

## Reglas permanentes (NO se rompen)
- **Español** en todo (código, comentarios, UI, documentos).
- **ERP-neutral:** en el código y los documentos del sistema nunca se nombra la plataforma contable; siempre se dice "ERP". El `grep -ri` del nombre de esa plataforma sobre `client/` y `server/` debe dar **0**.
- **No romper el validador:** `node test_validador.js` = **42 ✓ / 0 ✗** (eran 36 hasta IN-05-07). `validador_v6.js` y `test_validador.js` siguen **congelados**: no se tocan dentro de otro trabajo, nunca de refilón. Se abren **solo** con autorización explícita del dueño, y entonces el cambio es **aditivo** (nunca deja de reconocer lo que ya reconocía, porque hay referencias reales en producción), se muestra el **diff y el MD5 antes/después**, se añade al menos un **caso dorado negativo** (que lo mal formado siga rechazado), y se corre `test_paridad.js` **explícitamente** para confirmar que el gemelo inline de `App.jsx` no divergió. Ocurrió una vez: el número mixto `2_1/2` (IN-05-07), 2026-07-30.
- **No tocar la lógica del estándar** (Ñ conservada en la referencia, valores sin unidad, Kelvin a 2 dígitos, rango con `/`, sinónimos, diccionario, orden del nombre). El despliegue **envuelve** la app; no reescribe el estándar.
- **Secretos solo en variables de Railway**, nunca en el repo. `.env` va en `.gitignore`; verificar con `git status` que nunca aparezca.
- **Una sola fuente de verdad:** tras el port, el asistente vive **solo** en `client/src/App.jsx`. No mantener copias paralelas del mismo código.
- **Asistente congelado en V1.** Disciplina: **muestra el plan y espera el OK antes de construir**.
- **Ninguna categoría entra sin aprobación (COMPUERTA, Partes XVI y XVIII).** Cuando el asistente propone una categoría que no existe, el producto **NO se guarda**: queda pendiente hasta que el dueño la apruebe, renombre o fusione. Vale en chat y en lote, en todos los negocios. Medido: la misma tanda corrida dos veces daba vocabularios distintos — sin compuerta el idioma del catálogo lo decide el azar.
- **La identidad de un producto es su ID permanente, nunca su nombre ni su referencia.** Las dos cosas cambian —el dueño corrige una referencia, el asistente reescribe un nombre al estandarizar, `SEMICODO` pasó de `SC` a `SM` en nueve productos— y cualquiera de ellas como llave falla en las dos direcciones: no reconocer lo que existe (lo duplica) o reconocer mal (sobrescribe otro producto). Medido: 152 de 728 líneas no se pudieron ligar con su producto porque el nombre ya no era el del archivo. El ID (`identidad.js`) se genera **una sola vez**, en `guardarProducto` —el único punto por el que pasan las tres puertas— y **jamás se regenera**. Viaja en la columna `ID` de la plantilla: vacía = producto nuevo, con valor = actualiza ESE. Emparejar por referencia solo se permitió **una vez**, como puente explícito para la primera carga del archivo del ERP (que nació sin columna ID), con el cruce comprobado 1 a 1 y sin ambigüedad; no es regla del upsert y no se repite.
- **Una celda vacía significa "no la toco", jamás "bórrala".** Vale en la plantilla y en toda fusión. Sin esto, quien exporte, edite una columna y reimporte vacía el resto del producto sin enterarse. Borrar a propósito se pide con `null`, nunca con una casilla en blanco.
- **Nada masivo se aplica en caliente.** Importar y editar por grupo **planean y muestran**; se aplica solo con la **firma** de lo que se mostró (`edicion.js`), así que si el catálogo cambió entre mirar y confirmar, se niega. Todo cambio deja **bitácora** con los valores en las dos direcciones —revertir es leerla al revés— y la tanda comparte instante para deshacerse junta.
- **No todo hallazgo cuesta el producto.** El validador sigue detectando lo mismo; lo que cambia es qué se hace con cada cosa (`revision.js`): **bloquea** solo lo que rompe el catálogo si entra (nombre vacío, referencia repetida, código de barras repetido); lo demás **entra observado**. Un mensaje que la tabla no reconozca **bloquea** —falla hacia el lado seguro—, y la batería comprueba, invocando al validador real, que ninguno de sus mensajes queda sin clasificar.
- **Escritura segura — "mover no puede perder".** Principio permanente con **tres sabores**, ya repetido en aprendizaje, papelera e inventario; regla para toda escritura nueva:
  1. **Mover entre dos claves:** cuando un dato se traslada (`cat:`→`trash:` al borrar, `trash:`→`cat:` al restaurar, o cualquier mover futuro), se **escribe en el destino seguro ANTES de borrar del origen**. Si el segundo paso falla, el dato queda visible en ambos lados (corregible), nunca perdido.
  2. **Efecto secundario aislado:** todo lo que ocurre DESPUÉS de una escritura exitosa (aprender, calcular precio, guardar progreso del lote, guardar borrador) va **aislado** — su fallo no puede deshacer ni negar la escritura que sí ocurrió, ni marcar como error una línea ya guardada.
  3. **Contador concurrente atómico:** un valor que dos sesiones pueden mover a la vez (inventario) se ajusta en **una sola sentencia** de Postgres con `FOR UPDATE` y `GREATEST(0,…)`, **nunca** leer-modificar-escribir — que pierde el update de la otra sesión. Medido: sin `FOR UPDATE`, 6/8 corridas concurrentes pierden un decremento; con él, 8/8 correctas.
  - Aplicado en las Fases 2b, 3, 4b, 5 y 6; y en la 6.5 (borrador del lote, excedente retomable).

## Índice de archivos — lee SOLO lo que la tarea necesite
| Ruta | Qué contiene | Cuándo leerlo |
|---|---|---|
| `client/src/App.jsx` | **El asistente** ya portado: base de reglas del estándar, validador inline, motor de IA, aprendizaje por negocio, importación de listas, auditoría, UI. **Fuente única de verdad** del comportamiento una vez hecho el port. | **Siempre** para editar la app. |
| `docs/ARRANQUE_Claude_Code_Despliegue_INEDIT.md` | Especificación del despliegue: los 2 cambios críticos (proxy de la clave; `kv` sobre Postgres), stack, estructura, variables, esquema SQL, login, flujo seguro de actualizaciones. | **Guía maestra del build.** Para todo lo de infraestructura y despliegue. |
| `validador_v6.js` *(raíz)* | El validador determinístico como módulo puro (`limpiarNombre`, `advertenciasRef`, `validar`, `auditarCatalogo`). | Como referencia. **No modificar.** |
| `test_validador.js` *(raíz)* | Batería de 36 pruebas del validador. | Correr antes de cada push (`npm test`). **No modificar.** |
| `calculadora_margen.js` *(raíz)* | **Motor de precio y rentabilidad** como módulo puro, sin datos de negocio: costo efectivo, precio protegido, escalera de cierre, utilidad neta, descuentos, GMROI, estudio de mercado y `cotizar()`. Lo usan las 3 vías. | Para integrar o entender la calculadora. **No reescribir las fórmulas.** |
| `test_calculadora.js` *(raíz)* | Batería del motor (32 pruebas) con los 11 casos del Excel como casos dorados. | Correr antes de cada push (`npm test`). **No modificar.** |
| `docs/ESPECIFICACION_CALCULADORA.md` | Decisiones de la calculadora: las 3 vías, qué hace cada función, correcciones vs el Excel, perecederos y confidencialidad. | Antes de integrar la calculadora al asistente. |
| `docs/registros/Registro_Mejoras_Sistema_INEDIT_v6.md` | Bitácora de la v6: qué se corrigió, calibraciones, decisiones, hallazgos de migración. Aquí crecen v7, v8… | Para entender el **porqué** de una decisión, o al versionar. |
| `docs/SISTEMA_MAESTRO_V1.md` | El estándar corporativo completo: las 19 partes (clasificación, nombre, referencia, identidad, normas). **Documento muy largo.** | **SOLO** para el detalle de una parte o regla puntual — busca la parte concreta. **No leer entero. No se necesita para el despliegue.** |
| `.claude/skills/verificacion-pre-merge/` | Checklist obligatorio antes de subir: tres baterías, neutralidad ERP, `.env` fuera. | Code la activa solo antes de un push o un PR. |
| `.claude/skills/clasificacion-inedit/` | Reglas de familia/categoría, sinónimos y referencia, separadas entre **estables** (aplicar directo) y **en reforma** (Partes IV, VI/VII, X — verificar contra el Sistema Maestro antes de aplicar en un caso límite). | Code la activa sola al tocar clasificación, sinónimos, reutilización antes de inventar, o `auditarCatalogo()`. |
| `.claude/commands/` | Atajos: `/diagnostico` (estado real antes de tocar nada), `/verificar` (las tres baterías + neutralidad + `.env`), `/pr-borrador` (commit + push de `dev` + PR en borrador). | Al empezar, al terminar un bloque, y al cerrar trabajo. |
| `docs/` (otros) · catálogo `.xlsx` | Documentación de apoyo · catálogo real (~1.441 productos). | Solo si la tarea lo pide explícitamente, o para **probar** con datos reales. |

## Despliegue (resumen; el detalle vive en el ARRANQUE)
Vite + React (`client/`) + Express (`server/` con `/api/asistente`, `/api/kv`, `/api/login`) + Postgres en Railway, **un solo servicio**. Login **Fase 1 = contraseña de equipo** (`TEAM_PASSWORD`), aislado en `server/routes/auth.js` para escalar luego a **cuentas por persona** (administradores de empresa) sin rehacer nada. La base `kv` (JSONB) no cambia entre versiones de la app → evita migraciones.

**Variables de entorno (en Railway, nunca en el repo):** `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_MODEL_LOTE`, `DATABASE_URL`, `TEAM_PASSWORD`, `SESSION_SECRET`.

## Modelos y tokens (lo aprendido — aplica en el proxy)
- **Modelo por defecto: `claude-sonnet-5`** (Sonnet 4.6 quedó superado el 30-jun-2026). Precio introductorio **$2/$10** por millón hasta el **31-ago-2026**, luego **$3/$15**. Tokenizer nuevo: el español produce ~**1,33×** tokens — presupuestar con eso desde septiembre.
- **Cambio de modelo por contexto** (optimización de tokens): interactivo / producto complejo → `ANTHROPIC_MODEL` (**Sonnet 5**, calidad en lo ambiguo); importación de listas (lote) → `ANTHROPIC_MODEL_LOTE` (**`claude-haiku-4-5`**, $1/$5, para líneas simples en volumen). El proxy elige según un `mode` que envía el cliente (el asistente ya distingue el modo lote).
- **Caché de prompts (mayor palanca de costo):** el prompt del sistema (~4.700 tokens) se repite en cada llamada. Marcarlo con `cache_control` (ephemeral) en el proxy, sobre la parte **estática** (las reglas); las referencias inyectadas que cambian van **después** del punto de caché. Las lecturas de caché cuestan ~10% del precio de entrada.
- **Batch API** (50% de descuento, asíncrono hasta 24 h): solo para migraciones grandes **offline**, no para el flujo interactivo.

## Calculadora de precio (motor genérico, datos por negocio)
`calculadora_margen.js` es a la calculadora lo que `validador_v6.js` al estándar: **una sola fuente de la matemática**. Es puro y **sin datos de industria** — margen, gastos, umbrales, merma y rotación entran por parámetro (INEDIT trae los suyos; otro negocio, los suyos, desde `learn:{negocio}:...`). Se integra por **tres vías, un solo motor**: (1) pestaña Calculadora independiente; (2) ofrecimiento al terminar un producto, con la categoría precargada y el precio guardado junto al producto; (3) cálculo dentro del chat (la IA conversa, el módulo calcula — nunca un número estimado hablando). El detalle está en `docs/ESPECIFICACION_CALCULADORA.md`. **Orden:** el asistente base va primero a producción; la calculadora entra como la siguiente mejora.

## Cómo trabajar (disciplina)
1. **Muestra el plan** (estructura de carpetas, dependencias, pasos) y **espera el OK** antes de escribir código.
2. **Antes de cada push:** `node test_validador.js` (36/36) · `grep -ri "<plataforma contable>" client/ server/` = 0 · `git status` (que `.env` no aparezca).
3. **Versiona atado a la bitácora** (etiquetas git v6, v7…), para que la versión desplegada coincida con el Registro de Mejoras.

*(Convención de nombres: sin espacios ni tildes en archivos y carpetas —usa `_` o `-`— para evitar fricción en git y en la terminal.)*
