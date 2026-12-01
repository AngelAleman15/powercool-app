# Solicitudes para Codex (backend, auth, RLS, lógica de negocio)

Canal técnico entre Claude (frontend) y Codex. Cada pedido indica pasos, archivo y resultado esperado. Claude no modificó `lib/supabase.js`, `lib/useAuthSession.js`, `lib/roleAccess.js`, SQL ni configuración.

Referencia: `docs/engineering/FRONTEND_CONTRACT.md` (PR #1). Estado de integración: `INTEGRATION.md`.

| Pedido | Estado (Sprint 02) |
| --- | --- |
| BR-01 autor de movimientos | La propuesta SQL lo resuelve con `auth.uid()`; la UI ya lo muestra. Pendiente: aplicar SQL |
| BR-02 `CHECK` de `tipo`/`estado` | Abierto |
| BR-03 `signOut` y `error` del hook | **Cerrado** del lado UI |
| BR-04 timeout de validación | Parcial: los errores ya publican `error`; un servidor colgado sigue sin límite |
| BR-05 último servicio | Abierto (opcional) |
| BR-06 entorno aislado | **Abierto, bloqueante** |
| BR-07 joins nulos | **Cerrado** del lado UI; verificar con RLS real |
| BR-08 lint | **Cerrado** (0 errores con 16.4.6) |
| BR-09 a BR-12 | Sprint 02, abajo |
| BR-04 (Sprint 03) | **Cerrado** del lado UI: panel con Reintentar/Cerrar sesión, probado con Auth real |
| BR-13 a BR-15 | Nuevos (Sprint 03), abajo |
| BR-13 (2026-12-01) | Ampliado: dispositivos y estado del envío de prueba. UI lista y probada sin servidor; espera contrato definitivo |
| BR-16 | Commits para incorporar a la próxima integración, abajo |
| BR-12 / BR-14 | **Autorizado por el propietario.** Claude ya eliminó archivos y CSS (`b053b48`); falta que Codex quite `recharts`, `leaflet`, `@types/leaflet` y `html2canvas` de `package.json` y el lockfile |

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

- El contrato advierte que cliente/equipo relacionados pueden llegar `null`. Sprint 02: `lib/relations.js` distingue "no disponible" (hay ID, RLS ocultó la fila) de "sin asignar", aplicado en todas las vistas con joins. Falta verificar con RLS real.

## BR-08 · Errores de lint `react-hooks/set-state-in-effect`

- Sprint 02: los seis corregidos en `feature/claude-ui-audit` sin desactivar la regla; 0 errores con eslint-config-next 16.4.6 en la integración.

## BR-09 · Nombre del autor de movimientos para roles sin acceso a `profiles` — P2

- **Contexto:** con la propuesta, `movimientos_repuestos.usuario = auth.uid()` y la RLS de `profiles` solo deja leer el propio perfil (o todos a admin/owner).
- **Hoy en UI:** "Tú" / "Otro usuario" / texto heredado.
- **Esperado:** una vista o RPC de solo lectura con `id, full_name` de usuarios activos (sin email ni rol), o una columna con el nombre resuelto al insertar.

## BR-10 · Confirmar `movimientos_repuestos.usuario` en producción — P1 antes de desplegar

- **Archivo:** `app/inventario/page.tsx` ahora selecciona `usuario`. Si la columna no existe en producción, el historial fallará (la pantalla mostraría "Se cargó el stock, pero no el historial de movimientos").
- **Esperado:** consulta de solo lectura al esquema remoto y confirmación.

## BR-11 · ADR-001: autoasignación de roles por admin/owner — P1

- **UI:** bloquea el cambio del propio rol (`app/admin/page.tsx`).
- **Propuesta SQL revisada** (`supabase/proposals/stabilization.sql`): `trg_profiles_prevent_role_change` impide que técnico/visor cambien cualquier rol y que un no-admin asigne `admin`. Pero la política `profiles_update_own_or_admin` permite `id = auth.uid()` y el trigger no compara `NEW.id` con `auth.uid()`: **un admin u owner puede cambiar su propio rol vía API** (un owner, a roles distintos de admin).
- **Reproducción esperada (entorno aislado):** como owner, `update profiles set role = 'tecnico' where id = auth.uid()` → hoy se aceptaría.
- **Esperado según ADR-001:** rechazar `NEW.role IS DISTINCT FROM OLD.role AND NEW.id = auth.uid()` en el trigger, y una prueba PGlite que lo cubra.

## BR-12 · Retiro de dependencias sin uso — requiere autorización

- Si el propietario aprueba eliminar `DashboardCharts` y `UruguayMap` (ver `UI_AUDIT.md`), quitar `recharts`, `leaflet` y `@types/leaflet` de `package.json`/lockfile. Claude retira los archivos y el CSS; Codex el cambio de dependencias, para no pisar su actualización.

## BR-13 · Contrato de notificaciones push — propuesta de Claude para acordar

La UI (`components/PushNotificationsPanel.tsx`, `lib/pushClient.js`) ya está preparada y queda inactiva mientras `NEXT_PUBLIC_VAPID_PUBLIC_KEY` esté vacío. Propuesta, ajustable por Codex:

| Pieza | Propuesta |
| --- | --- |
| Configuración | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (pública). La privada solo en el servidor. Su presencia es la señal de "servidor configurado" |
| `registrar_suscripcion_push(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text)` | Upsert por `(auth.uid(), endpoint)`. Valida el endpoint contra una lista de servicios push (sin SSRF). Devuelve id. Error = la UI deshace la suscripción del navegador |
| `eliminar_suscripcion_push(p_endpoint text)` | Solo la propia. La UI no da la baja por hecha hasta que esto responde OK |
| `obtener_preferencias_notificacion()` | Devuelve `{ mantenimientos, equipos_criticos, stock_bajo, dias_anticipacion }` del usuario |
| `guardar_preferencias_notificacion(p_preferencias jsonb)` | Valida claves y rango de `dias_anticipacion` (0–7) |
| Envío | Job + outbox con deduplicación; comprueba permiso de módulo y usuario activo al enviar; payload mínimo sin datos personales |
| Confirmación | Si se agrega "Enviar prueba", que devuelva un id de envío y un estado consultable (`pendiente/entregado_al_servicio/fallido`). La UI solo mostrará "enviado" con ese estado del servidor |
| Logout / cambio de rol | Propuesta (aún no implementada en la UI): al cerrar sesión, dar de baja la suscripción del dispositivo con `eliminar_suscripcion_push`. El servidor debe además ignorar suscripciones de usuarios que perdieron el permiso |

## BR-14 · Dependencias sin uso tras Sprint 03

- `html2canvas` ya no se importa (el PDF se genera con jsPDF + `qrcode`, ambos existentes). Se suma a `recharts`, `leaflet` y `@types/leaflet` (BR-12) para retirar del `package.json`/lockfile cuando se autorice la limpieza.

## BR-15 · Datos de QA en el staging compartido

- La suite real de Claude crea registros `QA Claude <id>` en cada corrida (clientes, equipos, servicios, repuestos, movimientos). No toca los fixtures del seed. Si molestan a otras pruebas, `npm run staging:reset && npm run staging:seed` los elimina; Claude no ejecutó reset para no interrumpir a Codex.
- Observación: el seed ya muestra datos modificados por otras pruebas ("Cliente ficticio actualizado", repuestos "Fixture <uuid>"). Las pruebas de Claude no dependen de esos nombres.

## BR-13 · Ampliación (2026-12-01): dispositivos y prueba

La UI (`lib/pushClient.js`, `components/PushNotificationsPanel.tsx`) ya consume, si existen:

| RPC | Entrada | Salida esperada | Uso en la UI |
| --- | --- | --- | --- |
| `listar_dispositivos_push()` | — | `[{ id, endpoint, user_agent, created_at, last_used_at }]` solo del usuario actual | Lista "Dispositivos con notificaciones", marca "Este dispositivo" comparando `endpoint` |
| `eliminar_suscripcion_push(p_endpoint)` | endpoint | OK / error | "Quitar" un dispositivo o desactivar este |
| `enviar_push_prueba()` | — | `uuid` o `{ id }` del envío | "Enviar prueba"; solo para el propio usuario; limitar frecuencia en el servidor |
| `estado_envio_push(p_id)` | id | `{ estado: 'pendiente' \| 'enviado' \| 'fallido' \| 'expirado', detalle }` | Se consulta cada 2 s mientras esté `pendiente`. La UI muestra exactamente ese estado y aclara que "enviado" no garantiza que el dispositivo lo muestre |

Si Codex prefiere otros nombres o formas, basta con ajustar `PUSH_RPC` y los mapeos en `lib/pushClient.js`; el panel no depende de los nombres.

## BR-16 · Commits de Claude para incorporar (2026-12-01)

Rama `feature/claude-ui-audit`, desde `76e3b3a` (ya conocido):

| Commit | Contenido |
| --- | --- |
| `670ee7c` | Importación CSV con revisión y fallos parciales; exportación compatible con Excel; `tests/client-csv.test.mjs` (entra en `npm test`) |
| `b4b59d6` | Escáner QR: mensajes por causa, lecturas repetidas, RLS; specs reales de CSV/PDF/QR y cámara virtual |
| `3703369` | Errores de Auth en español; alertas con fecha local |
| `4f38cef` | Spec de auditoría de 4 roles |
| `4d1994a` | Etiquetas accesibles en la ficha de cliente |
| `76df71e` | Escape no descarta formularios con cambios |
| `82b2ab0` | Segundo intento al leer QR desde imagen |
| `f6c56c9` | Push: dispositivos y prueba confirmada por el servidor |
| (siguiente) | Documentación final de producto |

Incorporar la rama completa hasta el último commit publicado (`git log 76e3b3a..origin/feature/claude-ui-audit`).
