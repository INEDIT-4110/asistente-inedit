---
name: verificacion-pre-merge
description: Checklist obligatorio antes de commitear, subir o fusionar cualquier cambio del Asistente INEDIT. Úsala antes de un push, antes de abrir o fusionar un PR, o cuando termines un bloque de trabajo y creas que está listo. Verifica las baterías de pruebas (hoy veintiuna: validador, paridad, calculadora, clasificación, papelera, inventario, importación, identidad, modelos, límites, categorías, procedencia, precio faltante, ID permanente, bitácora, plantilla ERP, upsert, revisión, edición, precio fijado, estreno), la neutralidad ERP y que ningún secreto se cuele al repo. Si algo falla, NO se sube: se arregla primero.
---

# Verificación previa a fusionar

Tres cosas que nunca se rompen en este proyecto. Se comprueban **siempre**, no cuando parezca necesario. Un fallo aquí bloquea el push; no se negocia.

## El comando

```bash
npm test && grep -ri "alegra" client/ server/ ; git status --short
```

## Qué debe salir

**1 · Las baterías — `npm test`, código de salida 0** (hoy veintiuna; la lista crece por fase)

| Batería | Esperado | Qué protege |
|---|---|---|
| `test_validador.js` | **36 ✓ / 0 ✗** | El estándar (referencia, Ñ, Kelvin, rangos) |
| `test_paridad.js` | **36 ✓ / 0 ✗** | Que el validador inline de `App.jsx` no divergió del estándar |
| `test_calculadora.js` | **32 ✓ / 0 ✗** | El motor de precio (11 casos dorados del Excel) |
| `test_clasificacion.js` | **≥24 ✓ / 0 ✗** | Higiene de clasificación (duplicado entre categorías, el caso BROCHA) |
| `test_papelera.js` | **18 ✓ / 0 ✗** | La papelera (frontera de 15 días, tandas, tope por carga) |
| `test_inventario.js` | **≥23 ✓ / 0 ✗** | Inventario (sin-dato ≠ cero, umbral en dos capas, valor de inventario) |
| `test_importacion.js` | **≥26 ✓ / 0 ✗** | Importación (faltaDiferenciador por precio distinto, tope por tanda) |
| `test_identidad.js` | **≥25 ✓ / 0 ✗** | Identidad (tokens fantasma + contraste WCAG recalculado) |
| `test_modelos.js` | **≥20 ✓ / 0 ✗** | Modo de trabajo (perfil→modelo; el lote ignora el perfil) |
| `test_limites.js` | **≥30 ✓ / 0 ✗** | Límite de peticiones (corta el bucle, no el lote) + guardas del arranque del servidor |
| `test_categorias.js` | **≥30 ✓ / 0 ✗** | Compuerta: ninguna categoría entra sin aprobación |

Los conteos exactos suben cuando se añaden casos; lo que no se negocia es **0 ✗** en todas. Cada módulo `lib/` nuevo estrena su batería y se suma aquí (convención desde la 4c).

Si `test_paridad` falla pero `test_validador` pasa, el bug está en la copia inline de `client/src/App.jsx`, no en `validador_v6.js`. Es exactamente el hueco que ese test existe para cerrar.

**2 · Neutralidad ERP — 0 coincidencias**

El `grep` sobre `client/` y `server/` debe salir **vacío**. En el código nunca se nombra la plataforma contable; siempre se dice "ERP". (Sale con código 1 cuando no encuentra nada: eso es lo correcto.)

**3 · Secretos fuera del repo**

En `git status` **nunca** puede aparecer `.env`. `.env.example` sí va (es la plantilla sin valores). Ante la duda: `git ls-files | grep -x ".env"` debe salir vacío.

**4 · `RULE_BASE` intacto**

```bash
git diff client/src/App.jsx | grep -E "^[+-].*(RULE_BASE|TÉRMINOS AMBIGUOS|DICCIONARIO BASE|SINÓNIMOS BASE)"
```

Debe salir **vacío**. `RULE_BASE` es el prompt del estándar y está congelado por `CLAUDE.md`, pero hay una segunda razón que se olvida: **es el prefijo cacheado** del proxy (`systemStatic`). Cambiar un solo byte invalida la caché de prompts para todos y encarece cada llamada hasta que se vuelva a llenar. Si un cambio necesita tocarlo, se dice explícitamente y se decide aparte — nunca de refilón dentro de otro trabajo.

**5 · Las guardas de fases anteriores siguen vigilando algo**

Cuando un cambio **mueve o reestructura** código que ya tenía guardas —pruebas que comprueban una propiedad mirando la forma del código—, **no basta con que esas guardas pasen**. Hay que confirmar que siguen vigilando la **propiedad real** y no una forma que ya no existe.

Una guarda escrita contra `storage.set("cat:" + wsId ...)` deja de encontrar nada el día que esa concatenación se sustituye por una función. Entonces pasa por vacía —o alguien la borra por «obsoleta»— y **la protección se pierde en silencio**, justo cuando el código acaba de cambiar y más falta hacía.

Ocurrió de verdad en la Fase 3: dos guardas de 2b-resistencia dejaron de aplicar al mover la escritura a la pieza compartida. La propiedad seguía siendo cierta, así que se **reexpresaron contra la forma nueva**; borrarlas habría sido perder la vigilancia sin enterarse.

Regla: si tu cambio toca código cubierto por una guarda vieja, **léela** y decide entre reexpresarla o justificar por escrito que la propiedad ya no aplica. Nunca la tercera opción, que es no mirar.

## Si tocaste el cliente

Añade `npm run build`. Que las pruebas pasen no garantiza que el bundle compile — un import roto en `App.jsx` solo se ve al construir.

## Si tocaste el servidor

Añade una prueba con la base caída: arranca con `DATABASE_URL` apuntando a un puerto muerto y confirma que el servidor **levanta igual**, que `/api/kv` responde **503** (no 500) y que el proceso sigue vivo. En Railway la base duerme; ese camino se recorre de verdad, no es hipotético.

## Regla de fondo

Verificar no es correr el comando: es **leer la salida**. Un `npm test` que imprime 35 ✓ y no lo notas es peor que no haberlo corrido. Y no reportes como verificado lo que no ejecutaste en esta sesión — el estado de hace tres turnos no es el estado presente.
