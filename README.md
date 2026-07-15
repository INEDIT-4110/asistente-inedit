# Asistente INEDIT — web desplegable

Estandariza productos (nombre oficial + referencia inteligente + validación) para
INEDIT SAS. Este repositorio envuelve el asistente **V1** (mejoras v6) en una web
**privada por login**, desplegable en **Railway**, con base de datos **Postgres**.
Todo en **español** y **ERP-neutral**.

> El archivo madre del proyecto es [`CLAUDE.md`](CLAUDE.md): reglas, índice y qué
> leer. La especificación del despliegue está en
> [`docs/ARRANQUE_Claude_Code_Despliegue_INEDIT.md`](docs/ARRANQUE_Claude_Code_Despliegue_INEDIT.md).

## Arquitectura

- **Cliente** (`client/`): Vite + React + Tailwind. El asistente vive en
  `client/src/App.jsx` (fuente única de verdad). `lib/storage.js` habla con
  `/api/kv`; `lib/asistente.js` habla con `/api/asistente`.
- **Servidor** (`server/`): Express. Sirve el build de React y expone la API:
  - `POST /api/login` · `POST /api/logout` · `GET /api/session` — acceso de equipo.
  - `POST /api/asistente` — **proxy** de la clave de Anthropic (la clave nunca sale
    del servidor). Elige modelo por `mode` y marca la caché de prompts sobre las reglas.
  - `GET/POST/DELETE /api/kv` — almacén clave-valor sobre Postgres (JSONB).
- **Base de datos**: Postgres. Una sola tabla `kv` (clave namespaced por negocio),
  sin migraciones entre versiones de la app.

Un solo servicio en Railway sirve el cliente y la API.

## Desarrollo local

Requisitos: **Node ≥ 18** y un Postgres accesible (local o el de Railway).

```bash
npm install
cp .env.example .env      # y rellena los valores (ver abajo)
npm run dev               # cliente en :5173, servidor en :3001 (proxy /api)
```

Abre http://localhost:5173. En `dev`, Vite hace de proxy de `/api` al servidor,
así que para el navegador todo es el mismo origen.

Para probar el build de producción localmente:

```bash
npm run build             # genera client/dist
npm start                 # Express sirve client/dist + la API en :3001
```

## Variables de entorno

Nunca van en el repo. En local, en `.env` (ignorado por git); en producción, en las
Variables de Railway.

| Variable | Qué es |
|---|---|
| `ANTHROPIC_API_KEY` | Clave de Anthropic (solo servidor). |
| `ANTHROPIC_MODEL` | Modelo interactivo. Por defecto `claude-sonnet-5`. |
| `ANTHROPIC_MODEL_LOTE` | Modelo para listas (lote). Por defecto `claude-haiku-4-5`. |
| `DATABASE_URL` | Postgres. Railway la inyecta al añadir el servicio. |
| `TEAM_PASSWORD` | Contraseña de acceso del equipo (Fase 1). |
| `SESSION_SECRET` | Cadena aleatoria larga para firmar la sesión. |

## Despliegue en Railway (resumen)

1. Sube el repo a GitHub (privado).
2. En Railway: **New Project → Deploy from GitHub repo**.
3. **Add → Database → PostgreSQL** (crea `DATABASE_URL` interna).
4. En el servicio de la app, pestaña **Variables**, añade las de la tabla de arriba
   (`DATABASE_URL` puede referenciarse desde el Postgres del proyecto).
5. Build `npm run build`, Start `npm start` (Nixpacks los detecta del `package.json`).
6. Fija región cercana y **tope de gasto**. Ramas: `main` = producción, `dev` = pruebas.

## Antes de cada push

```bash
npm test                                   # test_validador.js + test_paridad.js = 36/36 cada uno
grep -ri "<plataforma contable>" client/ server/   # debe dar 0 (ERP-neutral)
git status                                 # que .env NUNCA aparezca
```

## Reglas permanentes

Español · ERP-neutral · validador 36/36 intacto (no se toca `validador_v6.js` ni
`test_validador.js`) · secretos fuera del repo · asistente congelado en V1.
