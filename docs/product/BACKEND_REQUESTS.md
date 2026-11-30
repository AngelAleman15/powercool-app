# Solicitudes para Codex (backend, auth, RLS, lógica de negocio)

Canal técnico entre Claude (frontend) y Codex. Cada pedido indica pasos, archivo y resultado esperado. Claude no modificó `lib/supabase.js`, `lib/useAuthSession.js`, `lib/roleAccess.js`, SQL ni configuración.

Referencia: `docs/engineering/FRONTEND_CONTRACT.md` (rama `feature/codex-stabilization`, aún sin commit al momento de esta revisión).

---

## BR-01 · Usuario real en movimientos de inventario — P1

- **Archivo:** `app/inventario/page.tsx` → `supabase.rpc("registrar_movimiento_repuesto", { p_usuario: "Operador" })`.
- **Problema:** todos los movimientos quedan firmados como "Operador".
- **Esperado:** que el RPC derive el actor de `auth.uid()` (el contrato indica que la propuesta SQL ya lo hace). Confirmar cuándo se aplica en producción para mostrar el autor en "Últimos movimientos".

## BR-02 · Validación de `tipo` en `tramites` — P0 (defensa en profundidad)

- **Reproducción (antes de esta rama):** Trámites → pestaña Historial → Nuevo trámite → guardar. Se insertaba `tipo = 'historial'`.
- **Frontend:** corregido en `app/tramites/page.js`.
- **Esperado:** `CHECK (tipo IN ('mantenimiento','abono'))` y `CHECK (estado IN ('pendiente','en_proceso','completado','cancelado'))`. Revisar si ya hay filas con `tipo='historial'` en producción (consulta de solo lectura) y decidir cómo corregirlas.

## BR-03 · Contrato de `signOut()` y `error` del hook — integración

- **Frontend listo:** `components/Navbar.js` y `components/SwitchSessionButton.tsx` ya tratan `signOut() === false` (muestran error, no redirigen). Con el hook actual (`undefined`) siguen funcionando.
- **Pendiente de Claude cuando se integre la rama de Codex:** mostrar `error` del hook en `/auth` y en el menú de usuario.

## BR-04 · "Validando sesión…" sin límite de tiempo — P2

- **Archivo:** `lib/useAuthSession.js` / `components/AuthGate.js`.
- **Reproducción:** Supabase inaccesible (o red lenta). En local con host inexistente, la pantalla quedó >10 s en "Validando sesión…".
- **Esperado:** timeout en la validación y un estado `error` para que la UI ofrezca "Reintentar" y "Cerrar sesión". Claude implementa la UI cuando exista el estado.

## BR-05 · `updated_at` y "último servicio" de clientes — P2

- **Archivo:** `app/clientes/page.js`.
- **Problema:** la columna mostraba `updated_at` como "Último servicio". Se renombró a "Última actualización".
- **Esperado (opcional):** exponer la fecha del último trámite completado por cliente (vista o columna calculada) si se quiere recuperar esa columna con datos reales.

## BR-06 · Entorno de pruebas — bloqueante para verificación

- **Necesidad:** proyecto Supabase de staging (o rama) con datos semilla y un usuario por rol (admin, owner, técnico, visor) para verificar flujos de escritura, RLS y permisos visuales.
- **Valores:** que vivan en un archivo de ejemplo/seed del repo o se compartan fuera del chat; Claude no usará credenciales de producción.

## BR-07 · Joins nulos bajo RLS por módulo — integración

- El contrato advierte que cliente/equipo relacionados pueden llegar `null`. Las vistas ya muestran "Sin cliente" / "Equipo no especificado" en listados; falta revisar `clientes/[id]` y `equipos/[id]` una vez aplicada la RLS. Avisar cuando esté en staging.

## BR-08 · Errores de lint `react-hooks/set-state-in-effect`

- El contrato lista seis. Con la configuración ESLint de `master`, `npx eslint .` pasa sin errores en esta rama; probablemente la regla llega con la actualización de dependencias de Codex. Se resuelven al integrar ambas ramas (archivos de presentación: los toma Claude).
