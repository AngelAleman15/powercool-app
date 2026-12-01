# Progreso — Producto y UX

## Validación final · 2026-12-01

### Hecho
- **CSV:** importación reconstruida (`lib/clientCsv.js`) con revisión previa, sin sobrescrituras, informe de fallos parciales y exportación compatible con Excel. 12 pruebas unitarias y 8 reales.
- **PDF:** verificado contenido, QR y descarga con backend real.
- **QR:** escáner con mensajes por causa (permiso, sin cámara, cámara ocupada), sin lecturas repetidas, segundo intento al leer imágenes. 9 pruebas, incluida una cámara virtual.
- **Auditoría de 4 roles** en escritorio y móvil, más correcciones: errores de autenticación en español, sin mención del proveedor, alertas con fecha local, campos etiquetados y formularios que no se pierden con Escape.
- **Push:** interfaz completa según la propuesta BR-13 (activar y desactivar, estado real, dispositivos, preferencias y prueba confirmada por el servidor). Se mantiene inactiva sin servidor.
- **Entrega:** `FINAL_ACCEPTANCE.md`, `USER_GUIDE.md`, `MANUAL_TEST_CHECKLIST.md`.

### Bloqueos
- **Push con app cerrada:** falta el backend de Codex.
- **Pruebas manuales:** la lista tiene 10 pendientes.

## Sprint 03 · 2026-11-30

### Hecho

- **Validación funcional real** contra el Supabase local de Codex: 18 pruebas propias + 8 de Codex sobre el build integrado. Detalle por flujo en `TEST_REPORT.md`.
- **Fallos reales encontrados y corregidos:** exportación PDF rota en todos los navegadores (desde la migración a Tailwind v4), menú de estado de servicios que no respondía al clic en escritorio, etiquetas "Atencion"/"Critico".
- **Contrato actualizado de Codex en la UI:**
  - Sesión: panel con Reintentar (`retrySession`) y Cerrar sesión ante timeout o error, sin spinner infinito ni redirección silenciosa.
  - Inventario: clave de idempotencia por intención, reintento seguro, `23505` como conflicto y compatibilidad con un backend sin el parámetro.
  - Servicios: el cliente sigue al equipo elegido; mensajes para `23514`.
  - Permisos: los botones de escritura exigen rol de staff + permiso del módulo; visor ve estados de solo lectura.
  - Errores reales: `lib/backendErrors.js` (denegado, validación, conflicto, sesión, red).
- **Notificaciones:** Configuración separa alertas internas, notificaciones push y avisos locales. El panel push muestra soporte, permiso y suscripción reales y no ofrece activar ni afirma envíos sin servidor. Contrato propuesto a Codex en BR-13.

### Decisiones pendientes

1. ~~Eliminar los cuatro archivos sin uso~~ — **hecho** con autorización del propietario (`b053b48`); falta que Codex retire las dependencias.
2. **Contrato push (BR-13):** nombres de RPC, preferencias y qué cuenta como "entregado".
3. **Dependencias sin uso** (`recharts`, `leaflet`, `@types/leaflet`, `html2canvas`): retirarlas de `package.json`/lockfile (Codex, BR-12/BR-14).

### Bloqueos

- Push con app cerrada: sin backend de envío (P1 del propietario, del lado de Codex).
- Cámara física para QR.
- Staging remoto compartido (para previews) no creado: requiere aprobación de Codex/propietario.

## Sprint 02 · 2026-11-30

### Hecho

- **Nombre del módulo:** "Servicios" en menú, títulos, acciones y mensajes. Mantenimientos, Abonos e Historial quedan como pestañas. Sin cambios en rutas (`/tramites`), claves de permisos (`tramites`) ni tablas.
- **Configuración:** solo funciones reales: Notificaciones (alertas + permiso del navegador) y Usuarios y permisos (admin/owner). Se quitaron las 12 tarjetas sin función.
- **ADR-001 (single-tenant) en la interfaz:** sin registro público (el login solo activa cuentas creadas por un administrador; la copia de Administración lo dice), nadie puede cambiar su propio rol desde la UI. La documentación arquitectónica es de Codex.
- **Archivos sin uso:** auditados (ver `UI_AUDIT.md` § Código sin uso). No se borró nada.
- **Tipografía Geist:** incorporada vía `next/font/google` (ver `DESIGN_SYSTEM.md`).
- **Bug global corregido:** `font: inherit` sin capa anulaba los tamaños de texto de Tailwind v4 en botones y campos.
- **Integración con Codex:** probada en un worktree local; adaptaciones y 6 errores de lint resueltos en esta rama (ver `INTEGRATION.md`).
- **Pruebas:** suite Playwright de UI con Supabase simulado: 13 rutas × 6 resoluciones (incluye 390 y 1280) y 10 escenarios de estado/permisos.

### Decisiones pendientes

1. **Eliminar código sin uso** (`demoData`, `useDemoMode`, `DashboardCharts`, `UruguayMap`) y, con ello, las dependencias `recharts`, `leaflet` y `@types/leaflet` y el CSS de Leaflet que hoy se envía en todas las páginas (~15 KB sin comprimir). Es seguro técnicamente; requiere autorización (baja de código + cambio de dependencias, que coordina Codex).
2. **Geist:** confirmar que se queda (reversible en dos líneas).
3. **Orden de merge** de PR #1 y PR #2.

### Bloqueos

- Sin entorno Supabase aislado con usuarios por rol: escrituras, RLS real, CSV, PDF y cámara QR siguen **sin verificar** (BR-06).
- La SQL propuesta por Codex no está aplicada en ningún entorno; los comportamientos de RLS se probaron solo simulados.

### Próximo

- Repetir `ui.spec.mjs` contra el entorno aislado cuando exista.
- Migrar `clientes/[id]` y la ficha de equipo a los tokens (P3); unificar encabezados con `PageHeader`.

## Sprint 01 · 2026-11-30

Auditoría de 16 rutas (3 P0, 13 P1, 12 P2, 6 P3); corregidos los P0, los P1 y 9 P2. Componentes compartidos `Notice`, `LoadErrorState`, `SwitchSessionButton`, `useModalBehavior`, `lib/dates.js`. Administración como matriz Rol × Módulo. Detalle en `UI_AUDIT.md` y `TEST_REPORT.md`.
