# Informe de pruebas — frontend

## Sprint 03 · 2026-11-30 · validación funcional real

**Entorno real:** Supabase local de Codex (Docker/WSL: PostgreSQL 17, GoTrue, PostgREST, Kong, Mailpit; API en `127.0.0.1:55421`), sembrado con `npm run staging:seed`. No se reinició ni se resembró; se usó tal cual estaba. Credenciales leídas en tiempo de ejecución desde el `.staging/config.json` de Codex (ignorado), nunca copiadas al repositorio ni a esta documentación.

**Código probado:** worktree local `integration/claude-codex` = `origin/integration/sprint-02` (`0a82603`) + `feature/claude-ui-audit`. Producción no se tocó.

**Datos:** las pruebas crean registros propios con prefijo `QA Claude <id>` (clientes, equipos, servicios, repuestos, movimientos) en la base local compartida y no modifican los fixtures del seed. El único cambio a configuración (un permiso de "Solo lectura") se revierte dentro de la misma prueba.

| Suite | Tipo | Resultado |
| --- | --- | --- |
| `tests/staging/claude/functional.spec.mjs` (Claude, nueva) | **Real** | 18/18 |
| `tests/staging/browser/compatibility.spec.mjs` (Codex) contra el build de integración | **Real** | 8/8 |
| `tests/browser/auth.spec.mjs` + `ui.spec.mjs` | Simulada | 22/22 (16 omitidas a propósito: la variante móvil de `ui.spec`) |
| `npm test` (Codex) | Unitaria | 17/17 |
| `eslint .` / `tsc --noEmit` / `next build` | Estática | 0 errores / OK / OK |

### Flujos

| Flujo | Resultado | Tipo | Evidencia / nota |
| --- | --- | --- | --- |
| Inicio de sesión (4 roles) | PASS | Real | Codex 8/8 + suite Claude |
| Cierre de sesión | PASS | Real | Técnico cierra y `/equipos` redirige a `/auth` |
| Persistencia al recargar | PASS | Real | |
| Expiración: token vencido + refresh inválido | PASS | Real | Termina en login o panel de error, nunca en una pantalla con datos |
| Validación colgada (>10 s) → Reintentar | PASS | Real + falla de red inyectada | Panel "No se pudo validar tu sesión"; Reintentar recupera |
| `signOut()` fallido | PASS | Simulada | Fallo local de almacenamiento; un 500 del servidor igual cierra la sesión local |
| Dashboard con datos reales | PASS | Real | Sin skeletons pendientes ni alertas de error |
| Clientes: crear, consultar, modificar | PASS | Real | |
| CSV: exportar | PASS | Real | Archivo descargado con cabecera y el cliente creado |
| CSV: importar | NO EJECUTADA | — | Pendiente de un archivo de prueba acordado |
| Equipos: registrar, cambiar estado | PASS | Real | Detectó etiquetas sin tilde ("Atencion"), corregido |
| QR: generación | PASS | Real | Imagen en la ficha |
| QR: lectura desde imagen y navegación | PASS | Real | PNG descargado → `/escanear-qr` → ficha correcta; queda en "Escaneos recientes" |
| QR: lectura con cámara física | BLOCKED | — | Requiere dispositivo con cámara |
| PDF: generar y descargar | **FAIL → corregido → PASS** | Real | Fallaba siempre (`html2canvas` no soporta `oklch()` de Tailwind v4). Reemplazado por jsPDF con texto real |
| Servicios: crear mantenimiento y abono | PASS | Real | |
| Servicios: cambiar estado desde la tarjeta | **FAIL → corregido → PASS** | Real | El menú se abría al pasar el mouse y el clic lo cerraba |
| Servicios: editar importe en el detalle | PASS | Real | |
| Calendario: muestra el mantenimiento programado | PASS | Real | Abre el detalle |
| Inventario: alta, ingreso, salida, stock | PASS | Real | Stock 5 → 8 → 6 |
| Inventario: salida mayor al stock | PASS | Real | Bloqueada con mensaje |
| Inventario: autor del movimiento | PASS | Real | "Tú" |
| Inventario: idempotencia ante respuesta perdida | PASS | Real + corte de red inyectado tras procesar | El reintento con la misma clave no duplicó: 10 − 4 = 6 |
| Administración: matriz, propio rol bloqueado, cambio reversible | PASS | Real | |
| Owner: roles no admin editables, columna admin bloqueada | PASS | Real | |
| Técnico: módulos permitidos, sin inventario | PASS | Real | |
| Visor: UI de solo lectura | PASS | Real | Sin "Nuevo equipo" ni "Registrar servicio"; `/equipos/nuevo` informa solo lectura |
| Visor: escritura directa a la API | PASS (denegada) | Real | PostgREST responde `42501` |
| Relación oculta por RLS (visor ve equipo sin cliente) | PASS | Real | "El cliente asignado no está disponible para tu rol." |
| Push: estado sin servidor configurado | PASS | Real (build sin VAPID) | Advierte, botón deshabilitado, no afirma envíos |
| Push: suscripción y entrega con app cerrada | BLOCKED | — | No existe backend de envío (BR-13) |
| Enlace mágico de activación desde la UI | NO EJECUTADA | — | Codex lo verificó a nivel API con Mailpit |
| Validación `23514` (cliente ≠ equipo) desde la UI | NO APLICA | — | La UI ya no permite esa combinación; el mensaje está cubierto por el mapeo de errores |

Las resoluciones 360/390/768/1280/1440/1920 siguen cubiertas por la suite simulada (Sprint 02).

**Tras eliminar el código sin uso (`b053b48`):** lint 0, tsc OK, `npm test` 17/17, simuladas 22/22, real 18/18, sobre el mismo merge de integración.

---

## Sprint 02 · 2026-11-30

**Entorno:** worktree local `integration/claude-codex` = esta rama + `origin/feature/codex-stabilization` (`4b8b795`), Node 24.14.1, Next 16.4.6, supabase-js 2.120.0. Supabase **simulado** con `page.route` (mismo modelo que `tests/browser/auth.spec.mjs` de Codex). Ninguna operación usa Supabase real; nada de lo que dependa de RLS, escrituras o datos reales se declara verificado.

| Comprobación | Resultado |
| --- | --- |
| `npx eslint .` (eslint-config-next 16.4.6) | 0 errores |
| `npx tsc --noEmit` | OK |
| `npm test` (Codex: sesión + PGlite) | 14/14 |
| `next build` | OK (integración con env de fixture; esta rama sola, sin env) |
| `auth.spec.mjs` (Codex) | 6/6, escritorio y móvil |
| `ui.spec.mjs` (Claude) | 16/16 en escritorio (la variante móvil se omite: la suite fija sus resoluciones) |

### `ui.spec.mjs` — cobertura

**Layout:** 13 rutas (`/`, `/clientes`, `/clientes/c1`, `/equipos`, `/equipos/nuevo`, `/equipos/e1`, `/tramites`, `/tramites/t1`, `/calendario`, `/inventario`, `/escanear-qr`, `/configuracion`, `/admin`) en **360×800, 390×844, 768×1024, 1280×720, 1440×900 y 1920×1080**: la ruta carga sin redirigir, tiene `h1` visible, sin desbordamiento horizontal y sin errores JS.

**Estados y permisos:**

| Escenario | Qué verifica |
| --- | --- |
| Carga lenta | Skeletons del dashboard visibles y luego reemplazados |
| Error de carga | Mensaje + "Reintentar" en panel, equipos, clientes, inventario, servicios y las tres fichas de detalle |
| Vacío | Mensajes y acción siguiente en panel, equipos, clientes, inventario y servicios |
| Rol técnico | Menú sin Clientes ni Inventario; `/inventario` → `/sin-acceso`; Configuración sin "Usuarios y permisos" |
| Relaciones ocultas por RLS | "Equipo no disponible", "Cliente no disponible", aviso en ficha de equipo |
| Autor de movimientos | "Tú" y "Otro usuario" |
| ADR-001 | El selector del propio rol está deshabilitado; el de otro usuario no |
| Modal de servicio | Desde Historial abre "Nuevo mantenimiento" con `aria-pressed`; Escape cierra y devuelve el foco |
| `signOut()` fallido | Con almacenamiento bloqueado: alerta visible y sin redirección |
| Sesión no validable | `getUser` 500 → alerta en `/auth` y rutas protegidas redirigen |

**Hallazgo durante las pruebas:** con scope local, un 500 del servidor en `/logout` igual cierra la sesión (comportamiento de supabase-js 2.120); por eso el caso de fallo se simula en el almacenamiento.

**Capturas:** `docs/product/screenshots/sprint02/` (390 px página completa y 1280 px: panel, servicios, inventario, administración, configuración, clientes), con datos de fixture.

### Sigue sin verificar

Escrituras reales, RLS aplicada, CSV, PDF, cámara QR, notificaciones del navegador, enlace mágico real. Requiere entorno aislado (BR-06).

---

## Sprint 01

Fecha: 2026-11-30 · Rama: `feature/claude-ui-audit`

## Qué se verificó y qué no

| Área | Método | Resultado |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | Sin errores |
| Lint | `npx eslint .` (config de `master`) | Sin errores ni warnings |
| Build | `npx next build` (Next 16.1.6, Turbopack) | OK, 16 rutas |
| Login en producción | Navegador, 1280 px y 360 px, sin sesión | Se ve correcto, sin errores de consola. **No** se ingresó con credenciales |
| Pantallas autenticadas | Build local + sesión ficticia + Supabase inaccesible | Layout, navegación, estados de error/vacío, modales y teclado |
| Datos reales, escrituras, RLS, permisos reales | — | **No verificado.** Requiere staging (BR-06) |
| Cámara QR, PDF, CSV, notificaciones del navegador | — | **No verificado** |

### Cómo se probó en local (reproducible)

1. `npm ci && npx next build && npx next start -p 3100` sin `.env.local` (el cliente usa `https://placeholder.supabase.co`).
2. En la consola del navegador se guardó en `localStorage` una sesión ficticia (`sb-placeholder-auth-token`) con un JWT sin firma válida.
3. Para recorrer módulos restringidos se aplicó **temporalmente** un parche local que trata el perfil no resuelto como `admin` en `lib/useAuthSession.js`. El parche se revirtió (`git checkout`), se verificó que no quedara (`grep QA-ONLY` vacío) y se volvió a compilar. No forma parte de ningún commit.

Con esta técnica todas las consultas fallan: lo que se valida es cómo la interfaz comunica la falla, no el contenido.

## Desbordamiento horizontal (`scrollWidth` vs `clientWidth`)

| Ruta | 360×800 | 768×1024 | 1440×900 | 1920×1080 |
| --- | --- | --- | --- | --- |
| `/` | OK | OK | OK | OK |
| `/clientes` | OK | OK | — | — |
| `/equipos` | OK | — | — | — |
| `/equipos/nuevo` | OK | — | — | — |
| `/tramites` | OK | — | OK | — |
| `/inventario` | OK | OK | — | — |
| `/calendario` | OK | — | — | — |
| `/admin` | OK (tabla con scroll interno) | — | OK | — |
| `/configuracion` | OK | — | — | — |
| `/escanear-qr` | OK | — | — | — |

"—" = no medido en esa resolución. 390×844 y 1280×720 no se midieron por separado (quedan entre los extremos medidos).

## Comprobaciones funcionales de UI

| Caso | Resultado |
| --- | --- |
| Trámites → Historial → "Nuevo trámite" abre como **Nuevo mantenimiento** con selector de tipo (`aria-pressed`) | OK |
| Modal de trámite: Escape cierra, el foco vuelve a "Nuevo trámite", se libera el scroll del body | OK |
| Navegación con rol visor (sin perfil): solo Panel, Equipos, Configuración (+ Escanear) | OK |
| Navegación con rol admin: los 6 módulos en tablet | OK |
| Dashboard con error: banner con Reintentar, métricas "—", skeletons mientras carga | OK |
| Clientes con error: banner, métricas "Sin datos", vacío "No hay datos para mostrar" | OK |
| Detalle de trámite con error: antes pantalla en blanco → ahora `LoadErrorState` | OK (verificado el fallo antes del cambio; el estado nuevo se verificó en build, no visualmente) |
| Detalle de equipo inexistente | "Equipo no encontrado" con explicación |
| Consola | Solo `ERR_NAME_NOT_RESOLVED` esperados (host placeholder). Sin errores de React |

## Capturas

`docs/product/screenshots/`

- `prod-login-1280.jpg` — login en producción.
- `before-clientes-360.jpg` — Clientes en 360 px antes de compactar métricas (4 tarjetas ocupan la pantalla).
- `after-clientes-error-768.jpg` — Clientes en tablet con estado de error y vacío nuevos.
- `after-admin-1440.jpg` — matriz de permisos por rol (estado previo al ocultamiento ante error de carga).
- `after-tramite-modal-1440.jpg` — modal "Nuevo mantenimiento" con selector de tipo.

## Pruebas automatizadas

No se agregaron. El proyecto no tiene runner de pruebas en `master`; Codex usa Playwright en su rama (puerto 43187). Propuesta: al integrar, sumar specs de UI para los casos de la tabla anterior sobre ese setup, en vez de agregar otra dependencia.
