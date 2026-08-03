---
description: Las baterías (veintiuna hoy) + neutralidad ERP + .env fuera del repo. El checklist obligatorio antes de subir nada.
allowed-tools: Bash(npm *), Bash(grep *), Bash(git *), Bash(node *)
---

# Verificar

Aplica la skill `verificacion-pre-merge`. Corre esto y **lee la salida** — no basta con que el comando termine:

```bash
npm test
grep -ri "alegra" client/ server/
git status --short
git ls-files | grep -x ".env"
git diff client/src/App.jsx | grep -E "^[+-].*(RULE_BASE|TÉRMINOS AMBIGUOS|DICCIONARIO BASE)"
```

## Lo que debe salir

| Comprobación | Esperado |
|---|---|
| `test_validador.js` | 36 ✓ / 0 ✗ |
| `test_paridad.js` | 36 ✓ / 0 ✗ |
| `test_calculadora.js` | 32 ✓ / 0 ✗ |
| `test_clasificacion.js` | ≥24 ✓ / 0 ✗ |
| `test_papelera.js` | 18 ✓ / 0 ✗ |
| `test_inventario.js` | ≥23 ✓ / 0 ✗ |
| `test_importacion.js` | ≥26 ✓ / 0 ✗ |
| `test_identidad.js` | ≥25 ✓ / 0 ✗ |
| `test_modelos.js` | ≥20 ✓ / 0 ✗ |
| `test_limites.js` | ≥30 ✓ / 0 ✗ |
| `test_categorias.js` | ≥30 ✓ / 0 ✗ |
| `npm test` (código de salida) | 0 |
| grep de neutralidad | **0 coincidencias** |
| `.env` rastreado | **nada** (`.env.example` sí va) |
| `RULE_BASE` | **sin cambios** — es el prefijo cacheado del proxy: tocarlo invalida la caché de prompts |
| Guardas de fases anteriores | que **sigan vigilando la propiedad**, no una forma que el cambio movió. Si pasan por vacías, se reexpresan |

Si tocaste `client/`, añade `npm run build`.
Si tocaste `server/`, añade la prueba con la base caída: arrancar con `DATABASE_URL` a un puerto muerto y confirmar que el servidor levanta, que `/api/kv` da **503** (no 500) y que el proceso sobrevive.

**Si algo falla, no se sube: se arregla.** Reporta los tres conteos exactos, no un "todo bien".
