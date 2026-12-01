# Informe de pruebas — Sprint 01

Entorno: Windows, Node 24.14.1, npm 11.11.0, Next.js 16.4.6. Fecha: 2026-11-30.
No se ejecutaron escrituras ni envío de correos sobre producción.

## Resultados

| Verificación | Resultado | Alcance real |
| --- | --- | --- |
| npm ci --ignore-scripts | PASS inicial | Instalación del lockfile original; 481 paquetes |
| npm audit antes | 28 vulnerabilidades | 2 críticas, 13 altas, 12 moderadas, 1 baja |
| npm audit tras correcciones | PASS: 0 | Registro público npm; evidencia JSON adjunta |
| npm run typecheck | PASS | TS estricto; JS heredado no tiene checkJs |
| npm run build | PASS | Compilación, TypeScript y 15 páginas con configuración pública local de pruebas |
| npm test | PASS: 14 | Sesión/config/permisos, DB PostgreSQL en memoria y service worker |
| npm run test:e2e | PASS: 6 | Chromium escritorio e iPhone 13 emulado; protocolo Auth aislado |
| npx eslint lib next.config.ts tests playwright.config.mjs | PASS | Archivos de lógica/config/pruebas modificados |
| npm run lint | FAIL: 6 errores existentes | react-hooks/set-state-in-effect en cinco archivos frontend; no se desactivó la regla |
| git diff --check | PASS | Sin errores de espacios |
| Inspección real /auth producción | PASS limitado | HTTP 200, sin pageerror, sin overflow a 390x844; CSP y nosniff presentes |
| Supabase inspección remota | PASS lectura | ACTIVE_HEALTHY; catálogo, RLS, grants, funciones y migraciones accesibles |
| Escaneo histórico secretos | Sin coincidencias | 154 commits, 357 blobs de texto; patrones de claves privadas, PAT, service_role y claves secretas |

## Cobertura de regresión

- Callback Auth devuelve sin promesa ni consultas anidadas; trabajo diferido fuera del bloqueo.
- Logout descarta perfil pendiente y bootstrap anterior; unmount cancela publicaciones.
- Sesión inválida y errores de perfil cierran acceso; errores de logout no se convierten en éxito.
- Permisos independientes entre usuarios; dashboard/QR contemplan denegación; técnico no accede a admin.
- Configuración ausente, placeholders, URL insegura y claves privadas rechazadas.
- Baseline desde DB vacía y propuesta SQL aplicada dos veces sin errores.
- Usuario sin perfil no obtiene módulos; no puede insertar perfil admin/owner/técnico propio.
- Anon y visor no pueden mutar inventario; técnico sin módulo tampoco.
- Stock inicial auditado, UPDATE directo stock, borrado de historial y TRUNCATE denegados.
- Ingreso/salida modifican stock e historial juntos; stock insuficiente, tipo null, cantidad cero y FK inválida fallan sin cambios parciales.
- Actor de movimiento derivado del usuario; repuesto inactivo rechaza movimientos.
- Service worker no intercepta navegación, RSC, Auth ni peticiones externas; cache estático y limpieza limitada a PowerCool.
- Navegador: login etiquetado y sin overflow, preferencia dark compatible, foco de teclado, redirecciones anónimas, ingreso por contraseña con API aislada, persistencia tras recarga, denegación inventario para visor y logout sin token persistido.

## Límites y pruebas pendientes

PGlite ejecuta PostgreSQL real en WASM con roles y RLS, pero Auth se representa con fixtures mínimos. No verifica GoTrue, PostgREST, SMTP, firmas JWT ni concurrencia entre conexiones PostgreSQL independientes. El FOR UPDATE se conserva; no se declara probada una carrera real.

Las pruebas de navegador interceptan exclusivamente el endpoint local 127.0.0.1:54321. No prueban entrega de correo, magic link real, refresh real, cierre global de sesiones ni JWT expirado contra Supabase. Esas pruebas requieren staging aislado y usuarios autorizados. No se usaron datos de prueba dentro del producto real.

La inspección real de producción se limitó a la pantalla pública; no certifica CRUD ni autenticación. La base de producción mantiene vulnerabilidades hasta aprobar y aplicar el SQL. La compilación usa una clave de fixture explícita; no certifica las variables reales del despliegue. Vercel muestra el commit base en READY, Node 24.x y protección SSO de previews; no se modificó configuración.

Dark mode: se comprobó la legibilidad/estructura del login con preferencia dark, pero el producto usa diseño claro; no se certifica un tema oscuro de todas las pantallas. Accesibilidad básica comprobada solo en login: etiquetas, heading y foco; no es auditoría WCAG completa.

## Reproducir

Con Node 24, ejecutar npm ci, npm test y npm run typecheck. Para build/E2E local aislado, definir NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 y NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_local_build_fixture; ejecutar npm run build, npx playwright install chromium y npm run test:e2e. Las escrituras de fixture se interceptan en Playwright. Para operar la aplicación real, reemplazar ambas variables por la URL y clave pública del entorno correcto.

## Antes de aplicar SQL en producción

1. Reconciliar las cuatro migraciones remotas: 20260806175950 repair_dashboard_schema_drift; 20260806180148 secure_role_permissions_grants; 20260808230250 add_client_management_fields; 20260812154906 secure_production_data_access.
2. Generar migración formal con Supabase CLI y ensayar la propuesta sobre una copia aislada con el esquema remoto y permisos representativos.
3. Verificar roles admin/owner/técnico/visor, joins con RLS, CRUD autorizado y los errores del frontend. Probar dos conexiones compitiendo por stock y confirmar rollback.
4. Revisar advisors de seguridad, performance y salud. Confirmar backups y revisión del SQL concreto.
5. Obtener autorización humana para aplicar cambios de producción. No ejecutar el setup histórico sobre producción.
6. Repetir pruebas reales después de aplicar y antes de autorizar despliegue o merge.

## Sprint 02

El informe vigente de pruebas Supabase real, integración, concurrencia y recuperación está en [SPRINT_02_REPORT.md](SPRINT_02_REPORT.md). Los resultados anteriores se conservan como historial y no sustituyen esa actualización. Staging local y ejecución: [STAGING.md](STAGING.md); aplicación futura y rollback: [MIGRATION_PLAN.md](MIGRATION_PLAN.md).

## Sprint 03 — resultados finales

Cadena local completa de cinco migraciones reconstruida y seed ficticio cargado. Rápidas 19/19; Supabase real 16/16; push real DB 9/9; navegador Codex real 8/8; funcional Claude real 18/18; UI/Auth simulados 22 correctos y 16 omitidos por diseño, sin fallos. Lint, TypeScript y build pasan en integration/sprint-03. npm audit completo: cero vulnerabilidades. Evidencia de recepción real FCM/Chrome Windows con todas las pestañas PowerCool cerradas y revocación UI confirmada en evidence/push-closed-tab.json. Ver SPRINT_03_REPORT.md para alcance y limitaciones; no equivale a validación productiva ni lectura humana.
