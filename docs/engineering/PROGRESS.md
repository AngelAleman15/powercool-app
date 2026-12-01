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
- Resuelto por ADR-001: el propietario confirmó una única empresa interna. Single-tenant es el alcance oficial y multiempresa deja de ser un bloqueo.
- No se modificó Firebase; búsqueda de código activo no encontró referencias.

## Decisiones que requieren aprobación

Aplicar migraciones/RLS/grants en producción; desplegar o fusionar en master. No se realizaron estas acciones. Ver SQL concreto en supabase/proposals/stabilization.sql y condiciones de ensayo en TEST_REPORT.md.

## Sprint 02 — avance y bloqueos actuales

Supersede los pendientes del Sprint 01 en cuanto a pruebas locales: existe Supabase real en WSL, cadena reproducible de cuatro migraciones, cuatro usuarios ficticios y 16 pruebas de backend real, además de 17 regresiones rápidas y ocho recorridos de navegador sobre integración. Ver SPRINT_02_REPORT.md y STAGING.md.

La recuperación se ensayó mediante rollback y dump/restore en una DB local separada. Las cuatro migraciones productivas se recuperaron y archivaron con hashes; la cadena local usa un baseline consolidado que no debe aplicarse a producción. MIGRATION_PLAN.md detalla requisitos, transacciones, compatibilidad y recuperación.

BR-01…BR-08 tienen respuesta individual en BACKEND_RESPONSES.md. integration/sprint-02 queda a cargo de Codex. Claude entregó las correcciones en eb403c8; incorporadas y verificadas en integration/sprint-02. El contrato de logout ya se probó con su Navbar/SwitchSessionButton.

Bloqueos reales: brechas de producción sin aplicar; aprobación y ensayo del mecanismo de backup/restore productivo; requisito confirmado de avisos con app cerrada aún sin implementación; staging remoto requiere aprobación y cupo gratuito. Single-tenant confirmado por ADR-001; no se requiere multiempresa. No se crearon recursos remotos.

## ADR-001 — 2026-11-30

Decisión arquitectónica aceptada en docs/architecture/ADR-001-single-tenant.md. TENANT-01 cerrado por definición de alcance; aislamiento multiempresa retirado de los requisitos y bloqueos de entrega. Se conserva single-tenant privado, sin registro público, con acceso autorizado, RLS, roles/módulos y sin autoasignación de roles.

Se prepara una cuarta migración únicamente para staging que bloquea cambios del rol propio y la inserción directa del perfil propio. La configuración local ya deshabilita signup; la prueba negativa de registro verifica el servidor Auth real. El estado de Auth alojado sigue pendiente de verificación; no se modificó producción.


Actualización de integración: eb403c8 de Claude incorporado sin conflictos. Lint completo, TypeScript y build pasan en integration/sprint-02; las correcciones de presentación permanecen en su rama/PR #2. La rama backend por sí sola conserva el frontend base. Se comprobaron 17 regresiones rápidas y 16 casos de staging, incluido rechazo real de signup y de autoasignación para los cuatro roles. BR-09…BR-12 respondidos tras leer la nueva entrega.

## Sprint 03

Integración oficial integration/sprint-03 deriva de 486d6b9 e incorpora Claude 76e3b3a. Backend Web Push real y dependencias obsoletas retiradas; arquitectura y lanzamiento documentados en PUSH_ARCHITECTURE.md, RELEASE_CHECKLIST.md y PRODUCTION_RUNBOOK.md. Evidencia real de Chrome Windows sin pestaña PowerCool en evidence/push-closed-tab.json. Producción, master y rama remota de Claude no modificados.
