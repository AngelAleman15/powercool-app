# Progreso — Producto y UX

## Sprint 01 · 2026-11-30

### Hecho

- Auditoría completa de 16 rutas (`UI_AUDIT.md`): 3 P0, 13 P1, 12 P2, 6 P3.
- Corregidos los 3 P0 y los 13 P1; 9 de 12 P2.
- Componentes compartidos nuevos: `Notice`, `LoadErrorState`, `SwitchSessionButton`, `useModalBehavior`, `lib/dates.js`.
- Administración rediseñada como matriz Rol × Módulo (mismas llamadas a Supabase).
- Compatibilidad adelantada con el contrato de Codex: `signOut() === false`, cantidades enteras y `try/finally` en inventario.
- Sistema de diseño documentado (`DESIGN_SYSTEM.md`).
- Verificación: tsc, eslint, build y recorrido visual en 360/768/1440/1920 (`TEST_REPORT.md`).

### Decisiones pendientes (requieren al responsable del producto)

1. **Nombre del módulo:** el menú dice "Mantenimientos" y la página "Trámites" (incluye abonos). Propuesta: "Servicios" o "Trámites" en ambos.
2. **Configuración:** 12 de 14 tarjetas no tienen función. ¿Ocultarlas hasta que existan, o mantenerlas como hoja de ruta visible?
3. **Código sin uso** (`demoData`, `useDemoMode`, `DashboardCharts`, `UruguayMap`): ¿eliminar? Eliminar es una baja de funcionalidad y requiere autorización.
4. **Tipografía:** hoy `Arial`. Definir una fuente (p. ej. Inter vía `next/font`) es un cambio de identidad leve.

### Bloqueos

- Sin entorno de staging ni usuarios de prueba por rol: no se pudo verificar ningún flujo con datos reales (BR-06).
- La rama de Codex modifica `useAuthSession`, `roleAccess` y `supabase`; la integración necesita una pasada conjunta (BR-03, BR-07, BR-08).

### Próximo

- Migrar `clientes/[id]` y la ficha de equipo a los tokens (P3), unificar encabezados con `PageHeader`.
- Specs Playwright de UI sobre el setup de Codex.
- Tras staging: verificar escrituras, CSV, PDF y cámara QR.
