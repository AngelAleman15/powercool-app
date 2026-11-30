# Informe de pruebas — frontend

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
