# Estado de la sesión — Asistente INEDIT

> Lo lee una sesión nueva para saber dónde quedó todo. Lo mantiene al día el comando `/mantenimiento-proyecto`. Es la verdad del momento, no un recuerdo.

**Última actualización:** 2026-07-27
**Último commit:** `454a204` — Fase 6 (inventario) + Fase 6.5 (correcciones de importación)

## Dónde estamos

- **Rama:** `dev` (upstream `origin/dev`). **Todo se acumula en el PR #2** hacia `main` — una sola rama hasta cerrar las 7 fases; nada se fusiona a `main` sin OK del usuario.
- **Railway:** proyecto `gentle-tenderness`, entorno `production`, servicio `asistente-inedit`. El despliegue se dispara por push a `main` (aún no fusionado); la BD Postgres solo escucha en la red interna. **Nota de entorno (2026-07-27):** en esta máquina `railway ssh`/`railway connect --tunnel-only` enrutan al gateway de gestión (canal SSH no soportado) y la BD no tiene proxy TCP público → no se puede alcanzar la BD de Railway desde aquí. La verificación de SQL concurrente se hizo contra un **Postgres real local** (`embedded-postgres`, motor 18.4): la semántica de `FOR UPDATE`/READ COMMITTED es del motor, idéntica a la de Railway.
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
| 7 interfaz | ⏳ **siguiente** (no entrar en Plan hasta terminar el examen del Excel real) |

## Lo que falta (en orden)

1. **Examen del Excel real de Ferretería INEDIT (600+ productos, creciendo) en un negocio de PRUEBA** — no en el real, para no contaminar el aprendizaje (48% del archivo está bajo categorías "cajón" de triage). Dos etapas:
   - **Etapa 1 — solo pre-vuelo (SIN gastar tokens):** debe detectar los 9 nombres duplicados, **conservar** los 5 con precio distinto marcándolos `faltaDiferenciador`, y separar bien *sin precio* (102) de *sin marca* (368/372). La columna de precio del archivo es **`PRECIO_VENTA` = precio de venta, NUNCA costo** (no se mapea a `costoSinIva` ni entra a la calculadora como costo). Categoría y familia vienen **dadas por el dueño**: se respetan tal cual, el asistente no propone alternativas ni las marca como nuevas.
   - **Etapa 2 — importación real** solo si la etapa 1 sale limpia.
2. **En paralelo (lo hace el usuario):** ajuste de **IN-05-07** en el Sistema Maestro para la medida mixta `2"1/2` (hoy el estándar produce `2/1/2`, ambiguo con el rango). Cuando esté, alinear `RULE_BASE` (congelado) + validador inline + `validador_v6.js` (congelado) — cambio coordinado y aprobado. También espera el cambio de `RULE_BASE` para que el asistente **pregunte el dato diferenciador** en "mismo nombre, precio distinto".
3. **Fase 7 — interfaz:** pulido (pendiente de detallar). No entrar en Plan hasta cerrar el examen.

## Deuda diferida documentada

- `docs/registros/Pendientes_Login_Empresa_Fase2.md` — 5 pendientes atados al login por empresa.
- `docs/registros/Deuda_Catalogo_Electricos.md` — 11 cruces de clasificación + 1 categoría delgada, para corregir producto por producto.
- **Limbo del pendiente abandonado (Fase 6.5):** `resolverPendiente` quita la pregunta de la cola visible antes de guardar; si se abandona el chat, desaparece de la vista sin guardarse. **No es pérdida de dato** (sigue en `estado.pendientes`, reaparece al retomar), pero es inconsistencia de UI. Arreglo limpio difiere: toca el flujo delicado de `confirmar()`.

## Herramientas del proyecto

- **Baterías (`npm test`) — siete:** validador 36 · paridad 36 · calculadora 32 · clasificación 24 · papelera 18 · inventario 23 · importación 26. Cada módulo `lib/` nuevo estrena la suya.
- **Skills (2):** `verificacion-pre-merge`, `clasificacion-inedit`. Deliberadamente pocas — el aprendizaje por fase va al Registro, no a skills nuevas. *(Nota de juicio, no de medición: el objetivo "8–12" de CLAUDE.md sigue sin alcanzarse porque pocas cosas cumplen el criterio estricto de creación; no se inventan skills para llenar el rango. Claude Code no expone conteos de disparo, así que esto es estimación.)*
- **Comandos (4):** `/diagnostico`, `/verificar`, `/pr-borrador`, `/mantenimiento-proyecto`.
