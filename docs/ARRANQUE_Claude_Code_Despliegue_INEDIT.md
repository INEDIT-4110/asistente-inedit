# Brief de arranque — Sesión de Claude Code · Despliegue del Asistente INEDIT

> **Cómo usar este archivo:** pégalo como primer mensaje en una **nueva sesión de Claude Code** (pestaña Code → + New session → Local → Select folder → la carpeta del repo). Lleva a esa carpeta los archivos de la v6: `asistente_inedit.jsx`, `validador_v6.js`, `test_validador.js` y `Registro_Mejoras_Sistema_INEDIT_v6.md`.

---

## 1. Qué es esto

El **Asistente INEDIT** es una app de React que estandariza productos (nombre + referencia inteligente + validación) para INEDIT SAS. Hoy funciona como artefacto y hay que convertirlo en una **web desplegable, privada para el equipo**, alojada en **Railway** con base de datos **Postgres**. El asistente se mantiene en **V1**; esta sesión es de **infraestructura**, no cambia la lógica del estándar.

**Reglas permanentes del proyecto (respetarlas siempre):**
- Todo en **español**.
- **ERP-neutral**: en el código y los documentos del sistema nunca se nombra la plataforma contable (siempre se dice "ERP"). El chequeo de neutralidad (`grep -ri` del nombre de la plataforma) se corre sobre el código de la app (`client/`, `server/`) y debe dar 0; este archivo de instrucciones no forma parte del build.
- **No romper el validador**: `test_validador.js` debe seguir dando **36 ✓ / 0 ✗**.
- **No tocar la lógica del estándar** (Ñ conservada, sinónimos, diccionario, orden del nombre, referencia espejo). Solo se cambia lo necesario para desplegar.
- Versionar los cambios con el **Registro de Mejoras** (etiquetas git v6, v7…).

## 2. Objetivo de la sesión

Convertir `asistente_inedit.jsx` en un proyecto desplegable con **dos cambios críticos** y **login de equipo**:

1. **Proxy de la clave de Anthropic.** Hoy la llamada va del navegador a `api.anthropic.com` con la clave inyectada por el entorno. En producción la clave **jamás** va en el cliente. Crear una ruta de servidor `POST /api/asistente` que guarde la clave (`process.env.ANTHROPIC_API_KEY`) y reenvíe el body a Anthropic. El cliente llama a `/api/asistente` en vez de a Anthropic.
2. **Almacén real.** Reemplazar `window.storage` (get/set/list/delete) por un cliente que hable con `POST /api/kv` sobre Postgres, **manteniendo la misma interfaz** para que el componente casi no cambie.

## 3. Stack propuesto (un solo servicio, fácil de mantener)

- **Frontend:** Vite + React + Tailwind (puerto de desarrollo Vite).
- **Backend:** un servidor **Express** pequeño que (a) sirve el build estático de React en producción, (b) expone `/api/asistente`, `/api/kv` y `/api/login`.
- **Base de datos:** **Postgres** como servicio dentro del mismo proyecto de Railway (`DATABASE_URL` interno).
- Un solo servicio en Railway = un solo despliegue. (Alternativa válida: Next.js con API routes; si lo prefieres, adáptalo, pero Vite+Express es el port más directo del componente actual.)

### Estructura de carpetas sugerida
```
/  (repo)
├── client/            # app React (el asistente)
│   ├── src/
│   │   ├── App.jsx            # el asistente_inedit.jsx portado
│   │   ├── lib/storage.js     # cliente con interfaz get/set/list/delete -> /api/kv
│   │   └── lib/asistente.js   # llamada a /api/asistente (reemplaza fetch a Anthropic)
│   └── index.html
├── server/
│   ├── index.js       # Express: sirve el build + monta las rutas
│   ├── routes/asistente.js   # proxy con la clave (server-side)
│   ├── routes/kv.js          # storage sobre Postgres
│   ├── routes/auth.js        # login de equipo + sesión por cookie
│   └── db.js          # pool de Postgres
├── .env.example       # nombres de variables SIN valores
├── .gitignore         # DEBE incluir .env  (nunca subir secretos)
├── package.json
├── CLAUDE.md          # reglas del proyecto para futuras sesiones
└── README.md
```

## 4. Variables de entorno (van en Railway, NUNCA en el repo)

```
ANTHROPIC_API_KEY=...     # la pega Sebastián en Railway; Claude nunca la ve
DATABASE_URL=...          # la inyecta Railway al añadir Postgres
TEAM_PASSWORD=...         # contraseña de acceso del equipo
SESSION_SECRET=...        # cadena aleatoria larga para firmar la sesión
```
`.gitignore` debe contener `.env`, `node_modules`, `client/dist`. Confirmar con `git status` que `.env` no aparece nunca.

## 5. Esquema de Postgres (genérico y estable)

La clave del almacén ya viene namespaced por negocio (`cat:{negocio}:prod:{id}`, `learn:{negocio}:dict`, etc.), así que una sola tabla clave-valor basta y **evita migraciones** cuando el asistente evoluciona:

```sql
CREATE TABLE IF NOT EXISTS kv (
  k     TEXT PRIMARY KEY,
  v     JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kv_prefix_idx ON kv (k text_pattern_ops);  -- para list(prefix)
```
`/api/kv` implementa: `GET ?key=` (get), `GET ?prefix=` (list), `POST {key,value}` (set), `DELETE ?key=` (delete). Todas las rutas exigen sesión válida.

## 6. Acceso privado (login de equipo)

**Decisión tomada — arrancar por contraseña de equipo, con la puerta abierta a usuarios:**
- **Ahora (Fase 1):** una sola **contraseña de equipo**. Pantalla de login que se compara contra `TEAM_PASSWORD` en el servidor y abre una cookie de sesión firmada. Suficiente y rápido para el equipo.
- **Después (Fase 2):** escalar a **cuentas por persona** (tabla `users` con hash de contraseña + rol Supervisor/Operador de la Parte XVI), sin rehacer lo anterior.

**Requisito de diseño para que el escalado no duela:** aislar la autenticación en un único módulo (`server/routes/auth.js`) con una función `requireSession` que protege toda `/api/*` excepto `/api/login`. En Fase 1 esa función valida la cookie de la contraseña de equipo; en Fase 2 se cambia por validación de usuario **sin tocar el resto de la app**. Dejar el esquema `kv` intacto y añadir la tabla `users` aparte cuando llegue la Fase 2.

## 7. Despliegue seguro y actualizaciones constantes

- **Ramas:** `main` = producción (lo que ve el equipo). `dev` = pruebas, con su propio despliegue en Railway. Se prueba en `dev` y solo se pasa a `main` lo que funciona.
- **Cada push a `main` redespliega solo** en Railway (Deploy on push).
- **Rollback:** Railway guarda el historial de despliegues; si algo falla, se vuelve al anterior en un clic.
- **Tope de gasto:** activarlo en Railway.
- **Secretos:** siempre en las variables de Railway, nunca en el repo.
- **Antes de cada push:** correr `node test_validador.js` (36/36) y `grep -ri "alegra" .` (debe dar 0).

## 8. Pasos concretos que ejecutará esta sesión

1. Inicializar el proyecto (Vite + React en `client/`, Express en `server/`), Tailwind, `package.json` con scripts `dev`, `build`, `start`.
2. Portar `asistente_inedit.jsx` a `client/src/App.jsx`; crear `lib/storage.js` (misma interfaz, contra `/api/kv`) y `lib/asistente.js` (contra `/api/asistente`). Reemplazar en el componente los usos de `window.storage` y la llamada directa a Anthropic.
3. Escribir `server/index.js` + rutas `asistente`, `kv`, `auth` + `db.js`.
4. Crear `.gitignore`, `.env.example`, `CLAUDE.md`, `README.md`.
5. `git init`, primer commit, publicar el repo **privado** en GitHub.
6. En Railway: conectar el repo, **Add Postgres**, cargar las variables, desplegar. Fijar región cercana y tope de gasto.
7. Probar la URL con inventario real (importar plantilla, correr Auditoría). Crear rama `dev`.

## 9. Archivos que trae Sebastián a la carpeta

`asistente_inedit.jsx` (v6), `validador_v6.js`, `test_validador.js`, `Registro_Mejoras_Sistema_INEDIT_v6.md`. (El Sistema Maestro y el catálogo real quedan en el Proyecto de claude.ai; esta sesión es solo el despliegue del asistente.)

---
*Recordatorio: español, ERP-neutral (0 menciones de la plataforma contable en el código y los documentos del sistema), validador 36/36 intacto, secretos fuera del repo, y disciplina de aprobación paso a paso. El asistente sigue en V1.*
