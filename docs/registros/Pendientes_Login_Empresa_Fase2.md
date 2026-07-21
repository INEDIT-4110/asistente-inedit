# Pendientes atados al login por empresa (Fase 2 de autenticación)

> **Para qué sirve este documento.** Durante la construcción han ido apareciendo huecos que **no se pueden cerrar hoy** porque el login de Fase 1 es una sola contraseña de equipo: todos los que entran son el mismo usuario y la sesión no guarda identidad de empresa. Cada uno se anotó en su PR, pero repartidos se pierden. Aquí están juntos, con dónde vive el código y qué hay que hacer cuando llegue el login por empresa.
>
> **Regla:** nada de esto se "arregla" antes de tiempo inventando un rol o una restricción falsa. Se cierran cuando exista `req.session.user = { id, empresa, rol }`.

---

## 1 · `prefijoPermitido()` es permisiva

**Dónde:** `server/routes/auth.js` — función `prefijoPermitido(req, prefijo)`.
**Introducido en:** Fase 1a (lectura masiva).

Hoy devuelve `true` para cualquier prefijo no vacío. No valida que las claves pedidas pertenezcan al negocio de la sesión, **y nunca lo validó**: no hay identidad de empresa en la sesión contra la que comparar.

**Por qué no amplía nada hoy:** con contraseña de equipo compartida, la interfaz ya deja cambiar a cualquier negocio y leer su catálogo entero. `full=1` entrega los mismos datos con menos peticiones, no datos nuevos.

**Estado de la exposición:** cerrada *en el cliente* — `listFull` tiene dos llamadores, ambos en `cargarNegocio`, con el prefijo derivado de `wsId`, que solo se fija con ids ya validados contra la lista de negocios y generados con `[a-z0-9-]`. **No cerrada en el endpoint**: con una sesión válida y `curl` se puede pedir cualquier prefijo. Lo que protege al endpoint hoy es el escape de `LIKE`.

**Qué hacer en Fase 2:** implementar la comprobación dentro de esa función — es el único sitio, por eso vive en `auth.js` con el resto de la autorización y no repartida por las rutas. Extenderla también a `get`/`set`/`delete`/`merge`, que hoy no la invocan.

---

## 2 · `puede()` es solo de cliente

**Dónde:** `client/src/lib/planes.js`, consumido desde `client/src/App.jsx`.
**Introducido en:** Fase 1b (motor de planes).

El motor de planes decide qué funciones se muestran, **en el navegador**. Quien abra las herramientas de desarrollo puede saltárselo.

**Por qué se acepta hoy:** mientras el plan solo ordena la interfaz, es una frontera de **producto**, no de seguridad. Y con contraseña compartida no hay a quién atribuirle el salto.

**Qué hacer en Fase 2:** cuando el plan condicione cobro, **el servidor debe validarlo también**. En concreto: `/api/asistente` no debería aceptar `mode: "lote"` por encima del tope del plan, ni el cálculo desde el chat si el plan no lo incluye. El cliente seguirá ocultando (buena experiencia); el servidor negará (frontera real).

---

## 3 · Empresas distintas con el mismo nombre se fusionan

**Dónde:** `client/src/lib/planes.js` — `slugEmpresa()`; consumido en `agregarNegocio()` y en la migración de `cargarWorkspaces()`.
**Introducido en:** Fase 1b (`empresaId` estable).

El `empresaId` se deriva del nombre de la empresa. Es **deliberado y correcto para hoy**: arregla que escribir `inedit` en vez de `INEDIT` creara dos empresas distintas en la interfaz, y hace que las submarcas del mismo dueño compartan plan.

**El riesgo:** el día que dos empresas **no relacionadas** coincidan de nombre (dos "Ferretería El Tornillo" de dueños distintos), compartirían `empresaId` y, por tanto, **plan y espacio de datos**. Hoy no puede pasar: solo existe INEDIT.

**Qué hacer en Fase 2:** el `empresaId` debe dejar de derivarse del nombre y pasar a emitirse al **dar de alta la empresa** (cuando exista un alta real, con su administrador). El nombre queda solo como etiqueta visible. La migración de los `empresaId` derivados a emitidos es parte de esa fase.

---

## Al cerrar cada uno

Táchalo aquí y anótalo en el Registro de Mejoras de la versión correspondiente. Si un pendiente deja de aplicar porque el diseño cambió, **dilo explícitamente** en vez de borrarlo en silencio.
