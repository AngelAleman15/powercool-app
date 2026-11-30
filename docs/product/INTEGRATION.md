# Integración con `feature/codex-stabilization` — Sprint 02

Fecha: 2026-11-30. Worktree temporal local: `integration/claude-codex` (no publicado).
Base: `feature/claude-ui-audit` + `origin/feature/codex-stabilization` (`4b8b795`). No se modificaron las ramas remotas de Codex ni `master`.

## Resultado

| Comprobación | Resultado |
| --- | --- |
| Fusión | Sin conflictos de texto |
| `npx eslint .` (eslint-config-next 16.4.6) | 0 errores (antes: los 6 reportados por Codex) |
| `npx tsc --noEmit` | OK |
| `npm test` (suite de Codex) | 14/14 |
| `next build` (Next 16.4.6, env de fixture) | OK |
| Playwright `auth.spec.mjs` (Codex) | 6/6 (escritorio y móvil) |
| Playwright `ui.spec.mjs` (Claude) | 16/16 en escritorio; su variante móvil se omite porque fija sus propias resoluciones |

Todo con **Supabase simulado** (`page.route` sobre `127.0.0.1:54321`). Ninguna prueba toca Supabase real.

## Incompatibilidades encontradas y cómo quedaron

| # | Hallazgo | Resolución |
| --- | --- | --- |
| I-1 | Con eslint-config-next 16.4.6 aparecen 6 errores `react-hooks/set-state-in-effect` en pantallas | Corregido en `feature/claude-ui-audit` sin desactivar la regla: cargadores con `setState` solo en callbacks de promesa, selección de cliente derivada, paginación reiniciada en los handlers, `/auth` lee email guardado y `?activation` con `useSyncExternalStore` |
| I-2 | `supabaseConfig` rechaza URL/clave placeholder: el build integrado exige variables reales o de fixture | Esperado. Vercel debe tener `NEXT_PUBLIC_SUPABASE_URL`/`ANON_KEY`; en local, `.env.local`. La rama de Claude sola sigue compilando sin env |
| I-3 | El hook valida con `getUser()`: la técnica de QA del Sprint 01 (sesión ficticia en localStorage) deja de servir | Reemplazada por `tests/browser/ui.spec.mjs` con Auth y PostgREST simulados |
| I-4 | `signOut()` devuelve `boolean`. Con scope local, un 500 del servidor **igual** cierra la sesión; `false` solo ocurre si falla lo local | Navbar y "Cambiar sesión" muestran error y no redirigen ante `false`. Prueba simula almacenamiento bloqueado |
| I-5 | Durante la validación los permisos son `false` y `role` cae en "visor" | El menú queda cerrado mientras valida o si falla (antes mostraba todo durante la carga) |
| I-6 | El hook publica `error` cuando la sesión no se puede validar y la descarta | `/auth` muestra ese mensaje; las rutas protegidas redirigen a `/auth` |
| I-7 | El hook fuerza acceso total para `admin` (rol de recuperación); los interruptores de esa columna se guardarían sin efecto | Columna Administrador fija y deshabilitada en la matriz |
| I-8 | RLS por módulo puede devolver `equipos`/`clientes` relacionados en `null` | `lib/relations.js`: "no disponible" si hay ID pero no fila, "sin asignar" si no hay ID. Aplicado en Servicios, detalle, calendario, dashboard, clientes y ficha de equipo |
| I-9 | La propuesta SQL guarda `auth.uid()` en `movimientos_repuestos.usuario` y la RLS de `profiles` no deja leer perfiles ajenos | Inventario muestra "Tú" para movimientos propios, "Otro usuario" para UUID ajenos y el texto heredado ("Operador") para registros viejos. Nombres reales: BR-09 |
| I-10 | `maybeSingle()` en supabase-js 2.120 pide un array (no `vnd.pgrst.object`) | Solo afectó al mock de pruebas; documentado en el spec |

## Qué falta para cerrar la integración

- Aplicar y verificar la SQL de Codex en un entorno aislado; repetir `ui.spec.mjs` contra ese entorno (hoy los datos son simulados).
- Decidir el orden de merge: la rama de Claude no depende de la de Codex, pero I-1 solo es visible con las dependencias de Codex.
- `usuario` en `movimientos_repuestos`: confirmar que la columna existe en producción antes de desplegar (la consulta de Inventario la pide).
