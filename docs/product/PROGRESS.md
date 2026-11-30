# Progreso — Producto y UX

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
