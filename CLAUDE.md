# CLAUDE.md — Archivo madre · Proyecto Asistente INEDIT

> Este archivo es el **índice y las reglas** del proyecto. **Léelo primero.** No leas los demás archivos por defecto: la tabla de abajo dice qué contiene cada uno y **CUÁNDO** leerlo. Para la tarea actual (desplegar el asistente) **NO** necesitas el Sistema Maestro completo.

## Qué es el proyecto
El **Asistente INEDIT** estandariza productos (nombre oficial + referencia inteligente + validación) para INEDIT SAS. Está en **V1**; las mejoras van por bitácora versionada (vamos en la **v6**). Este repositorio convierte ese asistente en una **web desplegable en Railway**, privada por login, con base de datos **Postgres**. Todo en **español** y **ERP-neutral**.

## Estructura del repositorio
```
CLAUDE.md                 ← este archivo (raíz, en MAYÚSCULAS)
package.json · .gitignore · .env.example · README.md
validador_v6.js · test_validador.js        ← el estándar ejecutable (no se tocan)
client/src/App.jsx · client/src/lib/       ← la app React (storage.js · asistente.js)
server/index.js · server/db.js · server/routes/   ← auth.js · kv.js · asistente.js
docs/                                      ← documentación (ARRANQUE, SISTEMA_MAESTRO_V1, registros/)
```
**Raíz = lo ejecutable · `docs/` = lo que se lee.** Los archivos nuevos siguen esa lógica: código a su carpeta, documentos a `docs/`, bitácoras a `docs/registros/`.

## Reglas permanentes (NO se rompen)
- **Español** en todo (código, comentarios, UI, documentos).
- **ERP-neutral:** en el código y los documentos del sistema nunca se nombra la plataforma contable; siempre se dice "ERP". El `grep -ri` del nombre de esa plataforma sobre `client/` y `server/` debe dar **0**.
- **No romper el validador:** `node test_validador.js` = **36 ✓ / 0 ✗**. No se modifica `validador_v6.js` ni `test_validador.js`.
- **No tocar la lógica del estándar** (Ñ conservada en la referencia, valores sin unidad, Kelvin a 2 dígitos, rango con `/`, sinónimos, diccionario, orden del nombre). El despliegue **envuelve** la app; no reescribe el estándar.
- **Secretos solo en variables de Railway**, nunca en el repo. `.env` va en `.gitignore`; verificar con `git status` que nunca aparezca.
- **Una sola fuente de verdad:** tras el port, el asistente vive **solo** en `client/src/App.jsx`. No mantener copias paralelas del mismo código.
- **Asistente congelado en V1.** Disciplina: **muestra el plan y espera el OK antes de construir**.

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
