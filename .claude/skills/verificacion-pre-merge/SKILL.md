---
name: verificacion-pre-merge
description: Checklist obligatorio antes de commitear, subir o fusionar cualquier cambio del Asistente INEDIT. Úsala antes de un push, antes de abrir o fusionar un PR, o cuando termines un bloque de trabajo y creas que está listo. Verifica las tres baterías de pruebas (validador, paridad, calculadora), la neutralidad ERP y que ningún secreto se cuele al repo. Si algo falla, NO se sube: se arregla primero.
---

# Verificación previa a fusionar

Tres cosas que nunca se rompen en este proyecto. Se comprueban **siempre**, no cuando parezca necesario. Un fallo aquí bloquea el push; no se negocia.

## El comando

```bash
npm test && grep -ri "alegra" client/ server/ ; git status --short
```

## Qué debe salir

**1 · Las tres baterías — `npm test`, código de salida 0**

| Batería | Esperado | Qué protege |
|---|---|---|
| `test_validador.js` | **36 ✓ / 0 ✗** | El estándar (referencia, Ñ, Kelvin, rangos) |
| `test_paridad.js` | **36 ✓ / 0 ✗** | Que el validador inline de `App.jsx` no divergió del estándar |
| `test_calculadora.js` | **32 ✓ / 0 ✗** | El motor de precio (11 casos dorados del Excel) |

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

## Si tocaste el cliente

Añade `npm run build`. Que las pruebas pasen no garantiza que el bundle compile — un import roto en `App.jsx` solo se ve al construir.

## Si tocaste el servidor

Añade una prueba con la base caída: arranca con `DATABASE_URL` apuntando a un puerto muerto y confirma que el servidor **levanta igual**, que `/api/kv` responde **503** (no 500) y que el proceso sigue vivo. En Railway la base duerme; ese camino se recorre de verdad, no es hipotético.

## Regla de fondo

Verificar no es correr el comando: es **leer la salida**. Un `npm test` que imprime 35 ✓ y no lo notas es peor que no haberlo corrido. Y no reportes como verificado lo que no ejecutaste en esta sesión — el estado de hace tres turnos no es el estado presente.
