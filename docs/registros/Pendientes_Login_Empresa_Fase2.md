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

## 4 · La identidad de empresa del techo diario la afirma el cliente

**Dónde:** `server/routes/asistente.js` — el campo `empresa` del cuerpo de la petición; consumido por `server/techo.js`.
**Introducido en:** Fase 2b-límites (techo diario).

El techo se cobra por empresa, pero la sesión no guarda ninguna: el `empresaId` llega en el cuerpo que manda el navegador. Quien edite la petición puede declararse otra empresa y gastar contra su cuota.

**Por qué se acepta hoy:** esto limita **costo**, no acceso. Con la contraseña de equipo compartida, quien ya entró puede gastar de todas formas cambiando de negocio en la interfaz; no hay privilegio nuevo que ganar. Y el techo sigue cumpliendo su función real, que no es defenderse de un atacante sino del **accidente**: el bucle disparado, el archivo subido dos veces, la pestaña olvidada procesando.

**Lo que sí está cerrado:** el **plan** NO se acepta del cliente. `techo.js` lo lee de `kv` (`config:plan:{empresaId}`) y falla cerrado a Básico. Si el plan viniera en la petición, el techo sería puramente decorativo.

**Qué hacer en Fase 2:** tomar la empresa de `req.session.user.empresa` y dejar de leerla del cuerpo. Es un cambio de una línea en `routes/asistente.js` más el borrado del aviso que lo acompaña.

---

## 5 · Los gastos operativos son confidenciales y hoy los ve cualquiera

**Dónde:** `client/src/App.jsx` — el campo de gastos en el panel de parámetros de la Calculadora; el valor vive en `config:precio:{negocio}`.
**Introducido en:** Fase 4a (calculadora).

La especificación de la calculadora (§6) dice que los gastos operativos —nómina, arriendo, servicios— deben ser visibles y editables **solo para el rol administrador** de la empresa: quien cataloga productos ve el precio y el margen, no la nómina. **Ese rol no existe todavía.**

**Por qué se construyó igual:** sin gastos operativos no hay utilidad neta, ni punto de equilibrio, ni el veredicto «no paga gastos» — que es justo lo que distingue *vender caro* de *ganar dinero*, y el núcleo de la hoja de cálculo original. Aplazarlo no habría dado «la calculadora a medias» sino otra herramienta que no cumple la especificación.

**Por qué no amplía la exposición de hoy:** con contraseña de equipo compartida, quien entra ya ve todos los negocios y todo su catálogo. No se añade un privilegio nuevo; se añade un dato más al mismo saco.

**Lo que NO se hizo, a propósito:** una sección «solo administradores» que hoy no valide nada. Sería una restricción falsa —de las que acordamos no inventar antes de tiempo— y peor que no tener nada, porque aparenta una protección inexistente.

**Cómo está señalado:** junto al campo hay un aviso que dice *por qué* está expuesto, no solo que lo está — la diferencia entre una decisión documentada y un descuido.

**Qué hacer en Fase 2:** ocultar el campo y su valor a quien no sea administrador de la empresa, y no enviarlo al cliente en la respuesta de configuración.

---

## 6 · Aislamiento de datos entre negocios y empresas (lo que haría un RLS)

**Dónde:** la tabla `kv` completa — `server/db.js`, `server/routes/kv.js`, `server/routes/auth.js`.
**Introducido en:** Fase 1 (el diseño de una sola tabla clave-valor con el negocio en la clave).

Todo vive en **una tabla plana** y la separación entre negocios es **solo el prefijo de la clave** (`cat:{negocio}:…`, `learn:{negocio}:…`, `precio:{negocio}:…`). No hay ninguna barrera en la base: ni Row-Level Security de Postgres, ni un `empresa_id` como columna con política. La única cosa que impide que una sesión lea las claves de otro negocio es que el cliente pida el prefijo correcto — y el punto 1 de este documento explica que el endpoint **no** lo comprueba.

**CONDICIÓN EXPLÍCITA — qué bloquea y qué no:**
- **NO bloquea el lanzamiento de hoy.** Con **una sola empresa real** usándolo (INEDIT) y una contraseña de equipo compartida, todos los negocios pertenecen al mismo dueño: leer el catálogo de otro negocio de la misma empresa no es una fuga, es una función de la interfaz (el selector de negocio).
- **SÍ bloquea agregar una segunda empresa.** El día que exista un segundo cliente en la misma base, esta ausencia deja de ser teórica: una sesión de la empresa A podría leer —y escribir— las claves de la empresa B con solo pedir su prefijo. **No se admite una segunda empresa hasta cerrar este punto**, junto con los puntos 1 (`prefijoPermitido`), 2 (`puede()` solo de cliente) y 4 (identidad del techo afirmada por el cliente), que son las tres caras del mismo problema: hoy nada de lo que el cliente afirma sobre su identidad se verifica.

**Qué hacer en Fase 2:** con `req.session.user.empresa` existiendo, cerrar en este orden — (a) `prefijoPermitido` valida que el prefijo pertenezca a un negocio de la empresa de la sesión y se aplica a **todas** las operaciones de `kv`; (b) el techo lee la empresa de la sesión, no del cuerpo de la petición; (c) evaluar RLS de Postgres como segunda capa, con la empresa como variable de sesión de la conexión, para que un fallo de la capa de aplicación no baste para cruzar datos. Lo (a) y (b) son obligatorios; (c) es defensa en profundidad y puede ir después.

---

## Al cerrar cada uno

Táchalo aquí y anótalo en el Registro de Mejoras de la versión correspondiente. Si un pendiente deja de aplicar porque el diseño cambió, **dilo explícitamente** en vez de borrarlo en silencio.
