# Informe de pruebas — Sprint 01 (frontend)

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
