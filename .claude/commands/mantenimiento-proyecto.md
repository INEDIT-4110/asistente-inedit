---
description: Pone al día las herramientas del proyecto contra la realidad del código — skills, CLAUDE.md, ESTADO_SESION — y confirma que las conexiones siguen vivas. Deliberado, en cualquier punto de control (cerrar trabajo, empezar sesión).
allowed-tools: Bash(git *), Bash(railway *), Bash(ls *), Bash(node *), Read, Edit, Write, Grep, Glob
---

# Mantenimiento del proyecto

Mantener las herramientas al día es una acción **deliberada**, no algo que deba dispararse solo mientras se programa (para eso están las skills). Por eso es un comando. **No está atado a ninguna fase de ningún proyecto puntual:** se invoca en cualquier punto de control natural — al cerrar cualquier trabajo significativo, o al empezar una sesión nueva.

Corre estos cinco pasos y **reporta lo que cambió**, no solo "hecho":

## 1 · Skills al día con el código

Lee cada skill de `.claude/skills/` y contrástala contra el estado **actual** del código. Ejemplo real: `verificacion-pre-merge` decía "3 baterías" cuando ya eran 5. Actualiza lo que esté desactualizado (conteos, rutas de archivo, nombres de función, reglas que cambiaron). Una skill que describe un mundo que ya no existe es peor que no tenerla.

## 2 · Criterio de 8–12 skills — por juicio, no por telemetría

Revisa si sobra o falta alguna skill según el criterio de `CLAUDE.md` (repetición en casi cada sesión + ahorro de tokens).

**Límite honesto, no lo ocultes:** Claude Code **no expone un registro de cuántas veces se disparó cada skill** — ni conteos ni fechas. Así que la regla de "eliminar la que no se dispare en 30 días" **no se puede aplicar con datos**: solo por juicio (¿sigue siendo plausiblemente relevante al trabajo activo?). Por eso este paso **marca candidatas y las deja a decisión del usuario — nunca auto-elimina una skill**. Di explícitamente "esto es estimación, no medición".

## 3 · CLAUDE.md refleja el árbol real

Si la estructura de archivos cambió desde la última vez (módulos `lib/` nuevos, rutas de servidor nuevas, baterías nuevas), actualiza el árbol y el índice de `CLAUDE.md`. No enumeres cada archivo — el índice es curado ("lee SOLO lo que la tarea necesite") — pero que no mienta sobre lo que existe.

## 4 · ESTADO_SESION.md con el estado real

Actualiza (o crea) `docs/registros/ESTADO_SESION.md` con: rama actual, último commit (hash + título), qué se cerró, qué falta, y dónde se retoma. Es el archivo que una sesión nueva lee para saber dónde quedó todo — que sea la verdad, no un recuerdo.

## 5 · Verificación ligera de conexiones

`git status` y `railway status` — **solo confirmar que siguen enlazadas** (rama con upstream, proyecto/servicio Railway vinculados). NO es `/diagnostico` completo; es un pulso, no un chequeo médico. Si algo se desconectó, dilo; no lo arregles a ciegas.

---

**Regla de fondo:** este comando no construye funcionalidad. Solo evita que las herramientas del proyecto envejezcan en silencio mientras el código avanza. Si algo está al día, dilo ("sin cambios") en vez de tocarlo por tocar.
