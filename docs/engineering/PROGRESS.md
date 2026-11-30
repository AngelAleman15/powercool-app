# Progreso — Sprint 01

Fecha: 2026-11-30. Base de master: 5cf3d64ce1a72e41b63b96a1b8a5f6e63158e20f.
Rama: feature/codex-stabilization. Worktree aislado administrado por Codex.

## Completado

- Lectura de AGENTS.md, fetch remoto, revisión de ramas, estado limpio y permisos de GitHub.
- Auditoría técnica documentada antes de comenzar correcciones.
- Inspección Supabase de solo lectura: proyecto ACTIVE_HEALTHY, ocho tablas con RLS, funciones/políticas/grants y cuatro migraciones remotas.
- Sesión: callback síncrono, consultas fuera del bloqueo Auth, validación de usuario, descarte de resultados antiguos y cierre local comprobado.
- Permisos cerrados durante validación/error; defaults independientes; rutas dashboard y QR asociadas a módulos.
- Configuración pública Supabase validada; cache de PWA restringido; CSP compatible con Supabase local/Realtime.
- Dependencias vulnerables actualizadas; npm audit reportó cero después del ajuste.
- Propuesta SQL local: autorización RPC, RLS por módulo, protección de roles, actor confiable, historial inmutable, auditoría inicial y grants mínimos.
- Baseline de DB nueva incorpora equipos y campos faltantes de clientes.
- 14 pruebas automatizadas pasan sobre lógica de sesión y PostgreSQL aislado PGlite.
- 6 pruebas Chromium pasan en escritorio/móvil, con Auth simulado explícito y sin escrituras remotas.
- Producción /auth: HTTP 200, sin errores JS ni overflow a 390px. Solo lectura.
- Escaneo de 154 commits y 357 blobs de texto: cero coincidencias de patrones secretos; alcance limitado documentado.

## Pendientes y bloqueos

- SQL NO aplicado a producción. Los P0 remotos permanecen abiertos hasta revisión, autorización y aplicación.
- Seis errores de lint en frontend existente; requieren integración coordinada con Claude. No se desactivaron reglas ni se modificaron pantallas compartidas.
- Auth por correo real, contraseñas de cuenta de prueba, expiración real y refresh/revocación con Supabase no están verificados de extremo a extremo.
- No hay Docker/Supabase CLI local; PGlite valida SQL y políticas pero no reemplaza Supabase Auth/PostgREST ni múltiples conexiones concurrentes.
- Reconciliar migraciones remotas y generar migración formal con CLI, ensayar en staging y repetir advisors antes de producción.
- Confirmar si el alcance comercial es una organización. No hay aislamiento multiempresa; agregar tenants requiere aprobación arquitectónica.
- No se modificó Firebase; búsqueda de código activo no encontró referencias.

## Decisiones que requieren aprobación

Aplicar migraciones/RLS/grants en producción; desplegar o fusionar en master; adoptar arquitectura multiempresa. No se realizaron estas acciones. Ver SQL concreto en supabase/proposals/stabilization.sql y condiciones de ensayo en TEST_REPORT.md.

## Sprint 02 — avance y bloqueos actuales

Supersede los pendientes del Sprint 01 en cuanto a pruebas locales: existe Supabase real en WSL, cadena reproducible de tres migraciones, cuatro usuarios ficticios y 15 pruebas de backend real, además de 16 regresiones rápidas y ocho recorridos de navegador sobre integración. Ver SPRINT_02_REPORT.md y STAGING.md.

La recuperación se ensayó mediante rollback y dump/restore en una DB local separada. Las cuatro migraciones productivas se recuperaron y archivaron con hashes; la cadena local usa un baseline consolidado que no debe aplicarse a producción. MIGRATION_PLAN.md detalla requisitos, transacciones, compatibilidad y recuperación.

BR-01…BR-08 tienen respuesta individual en BACKEND_RESPONSES.md. integration/sprint-02 queda a cargo de Codex. Claude debe entregar las seis correcciones lint y UI de error/reintento en su rama. El contrato de logout ya se probó con su Navbar/SwitchSessionButton.

Bloqueos reales: brechas de producción sin aplicar; aprobación y ensayo del mecanismo de backup/restore productivo; seis errores frontend; requisito confirmado de avisos con app cerrada aún sin implementación; staging remoto requiere aprobación y cupo gratuito. No se implementó multiempresa ni se crearon recursos remotos.
