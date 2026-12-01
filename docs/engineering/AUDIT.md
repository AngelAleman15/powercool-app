# Auditoría técnica — Sprint 01

Fecha: 2026-11-30. Base: 5cf3d64. Rama: feature/codex-stabilization.

## Evidencia y alcance

Repositorio original limpio, remoto público, fetch completado; master coincide con base conocida. Worktree independiente. Supabase pasó de RESTORING a ACTIVE_HEALTHY. Inspección remota de catálogos, funciones, políticas, tablas y migraciones, sin escrituras ni consulta de datos personales.

| ID | Nivel | Hallazgo confirmado | Resolución prevista |
| --- | --- | --- | --- |
| SEC-01 | P0 | RPC registrar_movimiento_repuesto SECURITY DEFINER sin control de rol; EXECUTE accesible a authenticated, incluido visor | SQL local con autorización; aprobación para producción |
| SEC-02 | P0 | INSERT profiles permite id propio con cualquier role; trigger solo UPDATE | Restringir inserción local; no afirmar explotación de cuentas existentes |
| SEC-03 | P1 | Todas las tablas de negocio tienen SELECT USING true para authenticated; los permisos por módulo solo protegen navegación | Alinear RLS local con módulos |
| AUTH-01 | P1 | Callback Auth async espera consultas Supabase, puede bloquear sesión; respuestas antiguas sobreviven a logout | Observador sin trabajo async dentro del callback y control de versión |
| AUTH-02 | P1 | signOut ignora error retornado y declara cierre aunque credencial persista | Propagar error y conservar estado real |
| AUTH-03 | P1 | Error de perfil/permisos cae a accesos predeterminados; defaults visor comparten objeto mutable | Denegar durante error y copiar defaults |
| DB-01 | P1 | Cuatro migraciones remotas no versionadas; profiles remoto no admite owner y faltan can_access_module/can_manage_roles | Registrar drift; no ejecutar setup sobre producción |
| DB-02 | P1 | Setup presupone equipos existente, faltan campos clientes contacto/rut/estado | Baseline reproducible de pruebas |
| INV-01 | P1 | Staff puede escribir stock e historial directamente; RPC acepta actor suministrado por cliente | Restringir escrituras y derivar actor desde Auth |
| CFG-01 | P1 | Config ausente usa placeholders silenciosos | Validación de configuración |
| PWA-01 | P1 | Cache almacena HTML y RSC arbitrarios | Solo cache estático |
| UX-01 | P2 | Acciones Próximamente y dashboard WIP | Documentar para Claude |
| ARCH-01 | P2 | App cliente sin middleware, SSR auth ni API propia | Mantener arquitectura; RLS es frontera de seguridad |
| TENANT-01 | Cerrado por ADR-001 | Aplicación interna de una única empresa confirmada | No se requiere aislamiento multiempresa; retirado como bloqueo de entrega |

No se modificará producción, no se enviarán correos y no se probarán escrituras reales. Los cambios de frontend compartidos necesitan coordinación; esta entrega se limita a lib, SQL, configuración, pruebas y documentación.

## Resultado de la estabilización

Las correcciones de aplicación están preparadas en la rama; las de base de datos están únicamente en `supabase/proposals/stabilization.sql`. Ningún hallazgo remoto se considera cerrado por existir una propuesta local.

| ID | Estado final de esta entrega |
| --- | --- |
| SEC-01, SEC-02 | Confirmados en catálogo remoto; corrección SQL probada aisladamente, pendiente producción |
| SEC-03 | RLS remoto permite SELECT a cualquier authenticated; propuesta alinea módulos, pendiente producción |
| AUTH-01/02/03 | Corregidos en lib y probados; mostrar error y respetar resultado logout requiere integración frontend |
| DB-01 | Drift documentado; owner y helpers preparados; reconciliación de migraciones pendiente |
| DB-02 | Baseline nuevo reproducido junto con propuesta SQL; no reemplaza migraciones remotas |
| INV-01 | Propuesta bloquea escrituras directas, deriva actor y registra stock inicial; pruebas aisladas pasan |
| CFG-01/PWA-01 | Corregidos; configuración validada y cache limitado a estáticos |
| DEP-01 (P0 por dependencias críticas) | 28 hallazgos npm iniciales; 0 en rama corregida. Producción conserva el commit anterior |
| FE-01 (P1) | Seis errores lint en frontend existente. La actualización de transitivas revela la regla también con eslint-config-next original; no se ocultó ni desactivó |
| TENANT-01 | Cerrado por ADR-001: single-tenant confirmado; no bloquea la entrega |

### Dependencias

Next.js 16.1.6 → 16.4.6; jsPDF 4.2.0 → 4.2.1; Supabase JS fijado en 2.120.0; sharp 0.34 → 0.35.6; ESLint config alineado con Next. Transitivas actualizadas con npm audit fix sin force. Se agregaron PGlite y Playwright para pruebas. Ver JSON antes/después en evidence/. No se afirma que todas las vulnerabilidades reportadas fueran explotables por las rutas usadas en PowerCool.

### Arquitectura, infraestructura y datos

App Router con páginas cliente y acceso directo al Data API usando clave pública. No hay backend/API propio ni middleware de autorización; AuthGate protege el render del cliente y RLS debe proteger datos. Ocho tablas public tienen RLS habilitado. Producción tiene permisos SELECT true y grants de escrituras directas para staff; la RPC conserva bloqueo FOR UPDATE pero omite autorización. No se hicieron pruebas de explotación ni consultas a datos personales.

Vercel: proyecto powercool-app, producción READY en commit base, rama master, Node 24.x, dominio powercool-app.vercel.app; previews con SSO. Sin cambios de hosting, variables remotas ni despliegues. Configuración local no contenía credenciales y antes usaba placeholders silenciosos.

Cuatro migraciones existen en Supabase y ninguna está versionada localmente. El setup histórico omite equipos inicial y algunos campos clientes; ahora el baseline de pruebas los crea, pero no debe ejecutarse en producción ni considerarse sincronización del historial.

No se encontraron referencias Firebase en código/dependencias activos. demoData permanece como archivo heredado sin uso de un modo demo activo; useDemoMode devuelve false. Configuración conserva acciones Próximamente y el dashboard contiene WIP. No se reconstruyeron esas funcionalidades.

P2 adicionales: notificaciones y recordatorios se guardan por navegador, no garantizan entrega push remota; reference_id del movimiento no tiene FK; falta idempotencia RPC ante reintentos, y validaciones enteras/finally del inventario esperan coordinación frontend. Los helpers SECURITY DEFINER siguen siendo necesarios para roles y la RPC transaccional; la propuesta restringe EXECUTE, fija search_path con pg_temp al final y revoca CREATE a roles públicos.

### Advisors remotos

Cobertura security/performance/health completa durante revisión. Reportaron protección de contraseñas filtradas desactivada, search_path mutable en set_updated_at, funciones definer ejecutables por authenticated, políticas permisivas redundantes, llamadas Auth por fila e índices sin uso. Visibilidad de tablas en GraphQL para authenticated requiere RLS correcta; no constituye por sí sola fuga. No se retiraron índices basándose solo en falta de uso.

Referencias: [RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security), [callbacks Auth](https://supabase.com/docs/reference/javascript/auth-onauthstatechange), [advisor definer](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [advisor search_path](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable), [aviso Next.js](https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw), [aviso jsPDF](https://github.com/parallax/jsPDF/security/advisories/GHSA-wfv2-pwc8-crg5). Se consultó también el changelog actual de Supabase antes de implementar; no se actualizaron CLI ni motor remoto.

El escaneo de secretos es una búsqueda de patrones sobre historial obtenido, no garantía absoluta ni revisión de artifacts, logs externos o refs remotas eliminadas. No imprimió valores de claves. Ver evidence/secret-scan.json.

## Sprint 02 — actualización de hallazgos

En Supabase local se corrigieron y verificaron SEC-01/02/03, AUTH-01/02/03, INV-01 y DB-02 con el esquema reconciliado. La operación de stock está en private y su wrapper público valida rol/módulo; la idempotencia evita duplicaciones concurrentes por intención; profiles impide escalamiento; RLS aplica permisos a SELECT; actor viene de auth.uid(). Trámites endurecidos y probados, incluidas carreras reales. BR-04 agrega timeout/reintento.

No están corregidos en producción: no se ejecutó DDL/DML remoto. El historial se preserva en supabase/history y la cadena nueva se aplicó únicamente en local. Ver MIGRATION_PLAN.md antes de proponer aplicación.

El propietario confirmó oficialmente PowerCool como aplicación privada single-tenant de una única empresa: [ADR-001](../architecture/ADR-001-single-tenant.md). No se implementarán organizaciones, tenants ni aislamiento multiempresa. TENANT-01 queda cerrado por alcance y no bloquea la entrega. Se mantienen acceso autorizado, registro público deshabilitado, roles/módulos y RLS efectiva.

Nuevo P1 NOTIF-01: propietario requiere avisos con app cerrada. Inspección confirma que el sistema actual depende de componentes montados/localStorage y no dispone de suscripciones ni emisor Web Push. El handler push aislado no satisface el circuito. Ver NOTIFICATIONS_REQUIREMENTS.md.

DB-01 se reconcilió documentalmente con las cuatro sentencias remotas originales y un baseline local basado en catálogo. La reconciliación del historial productivo y cualquier upgrade requieren revisión y autorización; no se alteraron versiones remotas. Advisors locales solo reportaron cinco advertencias de políticas redundantes (performance). Evidencia de pruebas y límites en SPRINT_02_REPORT.md.

## Actualización ADR-001

TENANT-01 queda cerrado por alcance oficial single-tenant; no implementar multiempresa. La migración local 20261130224751_prohibit_self_role_assignment añade defensa servidor ante cambios del rol propio (incluso admin/owner) y deniega inserción directa del perfil propio. La creación autorizada de cuentas mediante mantenimiento y la asignación a otras cuentas por administradores conservan sus controles. La prueba de registro público rechazado usa Auth real local; no acredita la configuración de signup alojada ni modifica producción.

## Sprint 03

Web Push agregado sin ampliar permisos de negocio: suscripciones propias ligadas a sesión real, RLS y RPC con grants explícitos, endpoints HTTPS permitidos, secretos servidor/Vault y texto genérico. Pruebas negativas contra anon/otros usuarios y worker RPC; bloqueo Auth, revocación y preferencias se comprueban antes del envío. Registro público y roles propios siguen restringidos en local. Producción conserva sus vulnerabilidades previas hasta rollout autorizado; ni single-tenant ni privatizar GitHub sustituyen RLS.
