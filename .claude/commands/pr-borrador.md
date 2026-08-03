---
description: Verifica, commitea en dev, sube la rama y abre un PR en BORRADOR hacia main. Nunca fusiona.
allowed-tools: Bash(npm *), Bash(grep *), Bash(git *), Bash(gh *)
---

# PR borrador

Cierra un bloque de trabajo: verificar → commitear en `dev` → subir → abrir PR **en borrador**.

**La fusión a `main` siempre la aprueba Sebastián.** Este comando nunca fusiona, nunca pasa el PR a *ready*, nunca commitea en `main`.

## Pasos

**1 · Verificar primero.** Aplica `/verificar`. Si algo falla, **detente aquí** y reporta; no commitees sobre rojo.

**2 · Confirmar que estás en `dev`.**
```bash
git rev-parse --abbrev-ref HEAD   # debe decir: dev
```
Si estás en `main`, cámbiate a `dev` antes de tocar nada.

**3 · Revisar qué va a entrar** — que no se cuelen secretos ni artefactos:
```bash
git status --short
git diff --stat
```

**4 · Commitear.** Mensaje en español, explicando **el porqué**, no solo el qué. Si el cambio corrige un fallo, describe el fallo. Termina con:
```
Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>
```

**5 · Subir y abrir el borrador:**
```bash
git push -u origin dev
gh pr create --draft --base main --head dev --title "<título>" --body-file <cuerpo.md>
```

Si ya hay un PR abierto de `dev` a `main`, **no crees otro**: el push actualiza el existente. Compruébalo con `gh pr list --head dev --base main`.

**6 · Confirmar que quedó en borrador:**
```bash
gh pr view <n> --json number,isDraft,baseRefName,headRefName,url
```

## El cuerpo del PR

Escríbelo en un archivo del scratchpad (no en línea de comandos: se rompe con acentos y saltos). Debe incluir:

- **Qué problema resuelve**, en una línea, antes del detalle técnico.
- Los fallos encontrados **al verificar** que no estaban en el plan original — esos son los que más valen.
- La tabla de verificación con los conteos exactos.
- Lo que queda pendiente de probar en producción.
- Cierra con: `🤖 Generated with [Claude Code](https://claude.com/claude-code)`

Al terminar, entrega la URL del PR y confirma explícitamente que está en **BORRADOR** y que `main` no se tocó.
