# Estado de la sesión — Asistente INEDIT

> Lo lee una sesión nueva para saber dónde quedó todo. Lo mantiene al día el comando `/mantenimiento-proyecto`. Es la verdad del momento, no un recuerdo.

**Última actualización:** 2026-07-22

## Dónde estamos

- **Rama:** `dev` (upstream `origin/dev`). **Todo se acumula en el PR #2** hacia `main` — una sola rama hasta cerrar las 7 fases; nada se fusiona a `main` sin OK del usuario.
- **Railway:** proyecto `gentle-tenderness`, entorno `production`. El despliegue se dispara por push a `main` (aún no fusionado); la BD Postgres solo escucha en la red interna (verificación de BD real vía `railway ssh` al contenedor).
- **Al cerrar la Fase 7:** búsqueda exhaustiva de errores/huecos/escenarios caóticos sobre el conjunto completo (Ultracode) **antes** de fusionar a `main`.

## Fases (paquete de 7)

| Fase | Estado |
|---|---|
| 1a lectura masiva + escape LIKE · 1b motor de planes + empresaId | ✅ cerradas |
| 2a pre-vuelo · 2b-límites techo diario · 2b-resistencia lote con memoria | ✅ cerradas |
| 3 pieza compartida de guardado | ✅ cerrada |
| 4a calculadora (motor + unidades + pestaña) · 4b enganches (chat/confirmar/lote) · 4c refuerzo de prompt + auditoría de clasificación | ✅ cerradas |
| 5 papelera y selección múltiple | ✅ cerrada |
| **6 inventario** | 🔨 **en curso** (siguiente a construir) |
| 7 interfaz | ⏳ pendiente |

## Lo que falta

- **Fase 6 — inventario:** campo `cantidad`, actualización atómica por incremento/decremento (server nuevo), umbral de stock bajo en dos capas (categoría + override por producto), conexión honesta con la calculadora (valor en inventario = stock × costo efectivo; "valor actual del inventario" en GASTOS, sin llamarlo "promedio"), avisos sin/bajo stock, distinción sin-dato vs confirmado-en-cero, oferta de cantidad en el chat, columna `CANTIDAD_INICIAL` en la plantilla, `Cantidad` en export. Fuera de alcance: historial de movimientos, bodegas, órdenes de compra, rotación desde ventas, alertas combinadas stock+GMROI.
- **Fase 7 — interfaz:** pulido (pendiente de detallar).
- **Deuda diferida documentada:** `docs/registros/Pendientes_Login_Empresa_Fase2.md` (5 pendientes atados al login por empresa) · `docs/registros/Deuda_Catalogo_Electricos.md` (11 cruces de clasificación + 1 categoría delgada, para corregir producto por producto) · export de Ferretería pendiente de recibir para correr la señal contra la BROCHA real.

## Herramientas del proyecto

- **Baterías (`npm test`):** validador 36 · paridad 36 · calculadora 32 · clasificación 24 · papelera 18. Cada módulo `lib/` nuevo estrena la suya.
- **Skills:** `verificacion-pre-merge`, `clasificacion-inedit` (2; deliberadamente pocas — el aprendizaje por fase va al Registro, no a skills nuevas).
- **Comandos:** `/diagnostico`, `/verificar`, `/pr-borrador`, `/mantenimiento-proyecto`.
