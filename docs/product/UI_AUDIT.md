# Auditoría de UI y UX — Sprint 01

Rama: `feature/claude-ui-audit` (base `5cf3d64`). Fecha: 2026-11-30.
Responsable: Claude (frontend/UX). Backend, auth, RLS y lógica de negocio: Codex.

## Cómo se auditó

- Lectura completa del código de `app/`, `components/` y `lib/` (16 rutas, 11 componentes).
- Producción (`powercool-app.vercel.app`): solo la pantalla de login, sin sesión (no se ingresaron credenciales).
- Local (`next start`, puerto 3100) con una **sesión ficticia** y Supabase apuntando a un host inexistente. Esto permite verificar layout, navegación, estados de carga/error/vacío, modales y teclado. **No verifica datos reales, escrituras ni RLS.** Ver `TEST_REPORT.md`.

Severidad: **P0** pérdida o corrupción de datos / flujo roto · **P1** el usuario no sabe qué pasó o ve información incorrecta · **P2** inconsistencia, accesibilidad o fricción relevante · **P3** pulido.

## Inventario de módulos y pantallas

| Ruta | Módulo (permiso) | Contenido | Estado |
| --- | --- | --- | --- |
| `/auth` | público | Login con email + código, activación por enlace mágico, definición de código | Funciona en producción (visual). Flujo real no probado sin credenciales |
| `/` | dashboard | Métricas, mantenimientos pendientes, gráfico de servicios, actividad | Corregido (ver P1-4, P1-5) |
| `/clientes` | clientes | Tabla/tarjetas, filtros, paginación, CSV import/export, alta/edición en modal, modales de equipos y mantenimientos | Corregido (feedback y estados) |
| `/clientes/[id]` | clientes | Ficha, mapa, equipos con QR, trámites, edición | Estado de error agregado. Estilos heredados sin migrar (P3) |
| `/equipos` | equipos | Listado, búsqueda, filtro por estado, cambio rápido de estado | Corregido |
| `/equipos/nuevo` | equipos (staff) | Alta de equipo + alta rápida de cliente | Corregido (P0-3) |
| `/equipos/[id]` | equipos (staff) | Ficha, historial, QR, exportar PDF | Corregido (modal, errores) |
| `/tramites` | tramites | Pestañas Mantenimientos / Abonos / Historial, cambio de estado, alta/edición, alta rápida de equipo | Corregido (P0-1, P0-2) |
| `/tramites/[id]` | tramites (staff) | Detalle y edición | Corregido (pantalla en blanco ante error) |
| `/calendario` | tramites | Calendario mensual/semanal/agenda | Ruta huérfana → ahora enlazada desde Trámites |
| `/inventario` | repuestos | Stock, alta de repuesto, movimientos vía RPC | Corregido (feedback, validación entera) |
| `/escanear-qr` | sin módulo | Cámara (BarcodeDetector / ZXing), lectura desde imagen, recientes | Visual OK. Cámara no probada |
| `/configuracion` | sin módulo | Grilla de ajustes; solo Notificaciones y Usuarios funcionan | Texto aclarado; 12 de 14 tarjetas sin función (decisión pendiente) |
| `/admin` | admin | Roles por usuario y permisos por rol | Rediseñado (P1-1) |
| `/sin-acceso` | público | Acceso denegado | "Cambiar sesión" corregido |

Código sin uso: ver § Código sin uso (Sprint 02).

## Problemas encontrados

### P0

| # | Pantalla | Problema | Estado |
| --- | --- | --- | --- |
| P0-1 | Trámites | Con la pestaña **Historial** activa, "Nuevo trámite" guardaba `tipo: "historial"` (valor inválido) | Corregido: el tipo sale del formulario (selector Mantenimiento/Abono) |
| P0-2 | Trámites | Editar un trámite con importe numérico y guardar lanzaba `TypeError` (`monto.trim` sobre número): el guardado fallaba sin aviso | Corregido |
| P0-3 | Nuevo equipo | Si el INSERT fallaba (permisos, red) el botón volvía a su estado y no se mostraba nada; igual al crear cliente rápido | Corregido: error visible, botón con estado |

### P1

| # | Pantalla | Problema | Estado |
| --- | --- | --- | --- |
| P1-1 | Admin | Los interruptores de módulos aparecían dentro de cada usuario, pero cambian el permiso de **todo el rol**. El texto decía "por usuario" | Rediseñado: matriz Rol × Módulo + lista de usuarios con selector de rol |
| P1-2 | Admin, Sin acceso | "Cambiar sesión" enlazaba a `/auth`, que redirige al panel si hay sesión: el botón no hacía nada | Corregido: cierra sesión y luego navega |
| P1-3 | Navegación | La marca decía **ClimaControl** en el menú lateral, cabecera móvil y Configuración | Corregido a PowerCool |
| P1-4 | Navegación | Se mostraban módulos sin permiso; al tocarlos el usuario terminaba en "Sin acceso" | Corregido: filtrado con `canAccessPath` (solo UX, la seguridad sigue en RLS) |
| P1-5 | Dashboard | La actividad reciente mostraba estados de **equipo** ("Operativo", "Fuera de servicio") para estados de **trámite**; prioridad "Alta/Media" inventada | Corregido: Pendiente / En proceso / Completado / Cancelado |
| P1-6 | Dashboard | Botón de campana abría un aviso "WIP" | Ahora muestra el centro de alertas real (`InternalNotificationCenter`) |
| P1-7 | Dashboard, Clientes | Ante error de carga se mostraban métricas en **0**, indistinguibles de "no hay datos" | Corregido: "—" y "Sin datos" + Reintentar |
| P1-8 | Trámites | Errores de guardado aparecían detrás del modal | Corregido: error dentro del modal |
| P1-9 | Trámites, Clientes | Fechas `YYYY-MM-DD` se parseaban como UTC: en Uruguay (UTC−3) se mostraba el día anterior | Corregido con `lib/dates.js` |
| P1-10 | Clientes, Equipos | Fallos de carga y de guardado silenciosos (solo `console.error`) | Corregido |
| P1-11 | Detalle de trámite | Si la consulta fallaba la pantalla quedaba **en blanco** | Corregido: `LoadErrorState` con Reintentar |
| P1-12 | Detalle de equipo | Un error de red se mostraba como "Equipo no encontrado" | Corregido: distingue error de inexistencia |
| P1-13 | Detalle de cliente | Un error de red redirigía al listado sin explicación | Corregido |

### P2

| # | Pantalla | Problema | Estado |
| --- | --- | --- | --- |
| P2-1 | Todas | `<main>` anidado (AppShell ya lo define) en 6 pantallas | Corregido |
| P2-2 | Modales | Sin Escape, sin bloqueo de scroll, sin retorno de foco, botón cerrar sin nombre accesible | Corregido con `useModalBehavior` (Trámites ×2, Clientes ×3, Equipo PDF, Nuevo equipo, menú "Más") |
| P2-3 | Filtros | `select` y búsquedas sin etiqueta accesible | Corregido |
| P2-4 | Calendario | Ruta sin ningún enlace | Enlazada desde Trámites ("Ver calendario") |
| P2-5 | Inventario, Equipos | Sin confirmación tras registrar movimiento / crear repuesto / cambiar estado | Corregido |
| P2-6 | Inventario | Aceptaba cantidades fraccionarias; el RPC exige entero (contrato Codex) | Corregido + `try/finally` |
| P2-7 | Clientes | Columna "Último servicio" mostraba `updated_at` del registro, no un servicio | Renombrada "Última actualización" |
| P2-8 | Clientes (móvil) | 4 tarjetas de métricas ocupaban una pantalla completa antes del listado; estado binario Activo/Inactivo ignoraba "Suspendido" | Corregido |
| P2-9 | QR | Componente estilado para fondo oscuro: spinner blanco y botón blanco sobre blanco | Corregido |
| P2-10 | Nomenclatura | Menú dice "Mantenimientos", la página se titula "Trámites" | Resuelto en Sprint 02: "Servicios" |
| P2-11 | Sesión | "Validando sesión…" puede durar >10 s si Supabase no responde, sin mensaje ni salida | Con el hook de Codex los errores de `getUser` terminan en `/auth` con mensaje; un servidor que nunca responde sigue sin límite (BR-04) |
| P2-12 | Configuración | 12 de 14 tarjetas no hacen nada | Resuelto en Sprint 02: ocultas |

### P3 (documentado, no corregido)

- `clientes/[id]`, partes de `equipos/[id]` y modales de Clientes conservan colores hex heredados (`#2a4d7a`, `#607b9f`) y un override con `style jsx` en la ficha de equipo. Migrar a los tokens de `DESIGN_SYSTEM.md`.
- Cada pantalla define su propio encabezado; solo Dashboard y Configuración usan `PageHeader`.
- Tipografía global `Arial`: no hay fuente definida.
- Paginación de Clientes muestra "Siguiente" con 0 resultados.
- Matriz de permisos en 360 px requiere scroll horizontal (dentro de su contenedor).
- Emojis en `lib/demoData.js` (sin uso).

## Pendiente de verificar con datos reales

Flujos de escritura (alta/edición/estado), CSV, exportación PDF, cámara QR, notificaciones del navegador, permisos por rol con usuarios reales y RLS. Requiere un entorno de staging o credenciales de prueba (ver bloqueos en `PROGRESS.md`).

## Sprint 02 · hallazgos nuevos

| # | Severidad | Problema | Estado |
| --- | --- | --- | --- |
| S2-1 | P1 | `button, input, select, textarea { font: inherit }` fuera de capa anulaba en Tailwind v4 las utilidades de tamaño en esos elementos: badges, pestañas, "Editar", "Salir" y el ítem "Más" de la barra móvil salían más grandes que el resto | Corregido (`@layer base`) |
| S2-2 | P2 | El menú mostraba todos los módulos mientras la sesión se validaba | Corregido: cerrado hasta validar |
| S2-3 | P2 | La matriz de permisos permitía tocar la columna Administrador, que el hook de Codex ignora | Corregido: columna fija |
| S2-4 | P2 | Relaciones ocultas por RLS se mostraban como "sin asignar" | Corregido: "no disponible" |
| S2-5 | P2 | Un usuario podía intentar cambiar su propio rol (ADR-001) | Corregido en UI; la regla efectiva es la RLS de Codex |
| S2-6 | P3 | "En Proceso" con mayúscula en Servicios y Clientes | Corregido |

## Código sin uso (Sprint 02)

Búsqueda en todo el repositorio (excepto `node_modules`, `.next`, `.git`), en esta rama y en `origin/feature/codex-stabilization`: imports estáticos, `import()` dinámicos, `require`, `next/dynamic`, nombres exportados (`DEMO_*`, `useDemoMode`, `setDemoModePersistent`) y menciones en configuración.

| Archivo | Referencias | Dependencias que arrastra | Historia | ¿Se puede eliminar? |
| --- | --- | --- | --- | --- |
| `lib/demoData.js` | Ninguna | Ninguna | Modo demo retirado en `e2444a8` | **Sí, seguro** |
| `lib/useDemoMode.js` | Ninguna (devuelve `false` fijo) | Ninguna | Ídem | **Sí, seguro** |
| `components/DashboardCharts.tsx` | Ninguna | Único consumidor de `recharts` (8,2 MB en `node_modules`; no entra al bundle porque nada lo importa) | Dashboard rediseñado en `e00c1ca` | **Sí, seguro**; habilita quitar `recharts` |
| `components/UruguayMap.tsx` | Ninguna (su `import("leaflet")` es interno) | Único consumidor de `leaflet`/`@types/leaflet`. Además `app/globals.css` importa `leaflet/dist/leaflet.css` y reglas `.leaflet-*`: **~15 KB de CSS sin comprimir que hoy se envían en todas las páginas** | El mapa de clientes usa un iframe de Google Maps, no Leaflet | **Sí, seguro**, junto con el `@import` y las reglas `.leaflet-*` |

**Sprint 03 — eliminados** con autorización del propietario (commit `b053b48`), tras repetir la búsqueda en esta rama, `integration/sprint-02` y `codex-stabilization`: los cuatro archivos, el `@import` de `leaflet.css` y las reglas `.leaflet-*`. El CSS total del build bajó ~12 KB. Las dependencias (`recharts`, `leaflet`, `@types/leaflet`, `html2canvas`) siguen en `package.json` hasta que Codex actualice el lockfile (BR-12/BR-14). Tras la limpieza: lint 0, build OK, simuladas 22/22, real 18/18.

## Sprint 03 · hallazgos con backend real

| # | Severidad | Problema | Estado |
| --- | --- | --- | --- |
| S3-1 | P0 | Exportar PDF de un equipo fallaba siempre: `html2canvas` 1.4 no interpreta `oklch()` (Tailwind v4). En producción fallaba en silencio | Corregido: PDF con jsPDF, texto real + QR |
| S3-2 | P1 | Cambiar el estado de un servicio desde la tarjeta no funcionaba con mouse: hover abría el menú y el clic lo cerraba | Corregido: solo clic, `aria-expanded`, Escape |
| S3-3 | P1 | Visor veía botones de escritura que la base rechaza | Corregido: escritura = staff + módulo |
| S3-4 | P1 | Ficha de cliente: crear equipo o editar cliente fallaba en silencio | Corregido |
| S3-5 | P2 | Errores del backend con mensajes genéricos o técnicos | `lib/backendErrors.js` |
| S3-6 | P3 | "Atencion", "Critico" sin tilde | Corregido |

## Validación final · hallazgos (2026-12-01)

| # | Severidad | Problema | Estado |
| --- | --- | --- | --- |
| F-1 | P1 | La importación CSV separaba siempre por `,` **y** `;`: una dirección con `;` se partía en columnas | Corregido: separador detectado |
| F-2 | P1 | Importación sin control de duplicados, tamaño ni codificación de Excel, y un único insert sin detalle de fallos | Corregido: revisión previa, límites, Windows-1252, informe por fila |
| F-3 | P2 | El CSV exportado no se abría bien en Excel (sin BOM) y era vulnerable a inyección de fórmulas | Corregido |
| F-4 | P1 | Errores de Supabase Auth mostrados en inglés ("Signups not allowed for otp") | Corregido |
| F-5 | P2 | Textos para el usuario mencionaban "Supabase" | Corregido |
| F-6 | P1 | Alertas de mantenimiento con fecha en UTC (un día antes en Uruguay) | Corregido |
| F-7 | P1 | Escape descartaba formularios de cliente y servicio a medio cargar | Corregido |
| F-8 | P2 | Escáner: mismo mensaje para permiso bloqueado, sin cámara y cámara ocupada; con BarcodeDetector, un código inválido detenía el escaneo | Corregido |
| F-9 | P2 | Lectura de QR desde imagen intermitente en Windows | Corregido (segundo intento) |
| F-10 | P2 | Ficha de cliente: búsqueda y 4 filtros sin etiqueta accesible | Corregido |
| F-11 | P3 | `LocalNotifications`: banner de recordatorios que nada crea | Documentado; retirarlo requiere autorización |

Sin hallazgos en: referencias a ClimaControl, textos provisionales, botones sin función, `undefined`/`NaN`/`Invalid Date` visibles, desbordes y accesos incorrectos por rol (auditoría automática de 4 roles × 2 tamaños).
