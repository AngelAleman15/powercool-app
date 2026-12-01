# Sprint 03 — functional completion y preparación de release

Fecha: 2026-12-01. Producción sin cambios. No se fusionó master, no se contrató ningún servicio y no se crearon recursos remotos. ADR-001 sigue vigente: aplicación privada de una empresa.

## Integración

Base oficial anterior: integration/sprint-02, 486d6b9. Nueva rama oficial: integration/sprint-03. Se incorporó Claude 76e3b3a, incluyendo su PDF jsPDF/qrcode y eliminación de código obsoleto b053b48. Backend: 7fb9484, 2395c82, 530b873 y ca28df2. Integración funcional comprobada: 089dad2, con controles de dispositivos 2f7e217 y 76e6d7f. Los commits posteriores de documentación/evidencia no cambian el comportamiento probado.

En conflictos se preservó la ficha/PDF nueva de Claude y se incorporó el cliente push conforme al contrato coordinado en PR #2. Su rama remota no se modificó. PR #1 mantiene backend; la rama de integración combina ambos agentes. Se verificó que el último commit remoto de Claude seguía siendo 76e3b3a y master seguía en 5cf3d64.

BR-12/14: eliminados recharts, leaflet, @types/leaflet y html2canvas tras verificar referencias. Lockfile actualizado; instalación npm ci comprobada y npm audit completo dio cero vulnerabilidades. No se reemplazó el PDF por rasterización.

## Funcionalidad entregada

Web Push real: suscripciones por usuario/dispositivo/sesión Auth; preferencias persistidas; lista y revocación de dispositivos; VAPID servidor; outbox privado y leases concurrentes; pg_cron/pg_net/Vault cada cinco minutos; worker servidor; SW push/notificationclick; texto genérico sin datos de clientes; expiración, errores y reintentos acotados; deduplicación por evento/dispositivo y navegador; callback que distingue aceptación del proveedor de recepción y showNotification.

Mantenimientos pendientes/en proceso se evalúan diariamente desde 08:00 America/Montevideo con anticipación elegida; stock bajo y equipos críticos por episodio. Permisos, sesión activa, usuario bloqueado, preferencias y estado de la fuente se vuelven a comprobar al enviar. Logout revoca primero y no anuncia éxito si falla. Ver PUSH_ARCHITECTURE.md y FRONTEND_CONTRACT.md.

Prueba real de Chrome instalado en Windows: suscripción FCM, envío cifrado desde servidor, todas las pestañas PowerCool cerradas, callback de SW y showNotification confirmados; después revocación desde el panel confirmada. Evidencia sanitizada: evidence/push-closed-tab.json. No fue evento sintético. Chrome permaneció ejecutándose; no demuestra lectura humana, navegador forzado a terminar ni recepción en otros sistemas.

## Pruebas

| Verificación | Resultado |
| --- | --- |
| Reconstrucción Supabase local desde cinco migraciones + seed | Correcta; Auth/JWT/PostgREST/PostgreSQL reales, cuatro roles ficticios |
| npm test | 19/19; incluye RLS/regresiones y SW/política push |
| npm run test:staging | 16/16; signup privado, Auth/mail/refresh/logout, roles, inventario concurrente/idempotente, trámites y rollback transaccional |
| npm run test:push | 9/9; SSRF/keys, RLS, preferencias, RPC privadas, leases, receipt, horario/deduplicación, bloqueo de usuario, expiración/reintentos/logout y revocación inmediata de módulo |
| Codex navegador con Auth real | 8/8, cuatro roles en escritorio y móvil sobre la integración |
| Claude funcional con Supabase real | 18/18; CRUD, inventario/reintento, roles, QR decodificado, PDF, CSV, servicios, calendario, sesión/timeout y push deshabilitado |
| UI/Auth simulados | 22 correctos; 16 omitidos por diseño (la matriz de seis viewports ya corre en desktop), sin fallos |
| Integración lint / TypeScript / build | Correctos; sin desactivar reglas |
| npm audit completo | 0 vulnerabilidades al verificar |
| Valores privados locales en archivos versionados | Ninguna coincidencia con service key, VAPID privada, secreto worker o contraseñas locales |
| pg_net/Vault → worker local | HTTP 200; primer intento durante arranque del contenedor falló y el reintento posterior se recuperó |
| Push real con pestañas cerradas + baja por UI | Correcto, Windows Chrome; evidencia independiente del mero HTTP del proveedor |

Los seis errores de lint del frontend base del PR #1 pertenecen a archivos que corrige Claude; lint completo pasa en la integración oficial. Las pruebas de UI simuladas no prueban RLS. Durante pruebas con endpoints ficticios se pausó el cron local. Se corrigieron expectativas de fixtures para contar por suscripción al coexistir con el Chrome real y se aisló el rate limit entre corridas; no se relajaron reglas de producción para hacer pasar pruebas.

## Seguridad y producción

Corregido y probado en staging: escalamiento por perfiles, cambio del propio rol, escrituras de stock/historial sin autorización, RPC privilegiadas, SELECT por módulos, actor real, tipos/estados e integridad/concurrencia de servicios e inventario; nuevas suscripciones/outbox respetan autorización. No hay arquitectura multiempresa ni bloqueo por ese requisito.

Producción sigue con el estado previo auditado: no se aplicaron migraciones de seguridad, configuración Auth ni push. No afirmar que la aplicación alojada quedó segura por estos cambios de código. Medidas temporales propuestas y procedimiento de recuperación están en PRODUCTION_RUNBOOK.md.

## Instrucciones para Claude

1. Usar integration/sprint-03 para comprobar ambos trabajos; entregar nuevas correcciones en su propia rama e informar commit a Codex.
2. Preparar Supabase local según STAGING.md. No copiar credenciales productivas. Para QA normal copiar .staging/app.env.local; para push usar staging:push:setup y .staging/push.env.local, siempre ignorados.
3. Ejecutar npm ci, lint, typecheck y build. Claude suite: definir STAGING_CONFIG con ruta absoluta al config local de Codex y STAGING_APP_DIR al checkout integrado; ejecutar Playwright con tests/staging/claude/playwright.config.mjs. Su caso sin servidor necesita PUSH_ENABLED=false en runtime. Prueba push real requiere el servidor habilitado y Chrome instalado.
4. No habilitar la UI por presencia de VAPID pública. Preservar health real, confirmación servidor de altas/bajas, error de logout y diferencia proveedor/recibido/mostrado. No incluir datos personales en avisos.
5. No ejecutar reset mientras otra suite/persona use el entorno. Las suites crean registros ficticios QA; correrlas en serie. Pausar scheduler antes de test:push y reactivarlo solo al terminar y revocar dispositivos ficticios.

## Bloqueos y autorizaciones restantes

- Aceptación física de los dispositivos del propietario: Chrome Windows validado; Android/iOS/Safari/otros todavía no certificados.
- Aprobar infraestructura/plan apto para uso empresarial y presupuesto; Vercel Hobby no admite este uso comercial y su cron no satisface cinco minutos. Supabase gratuito tiene límites/pausa. No se presupone staging remoto gratuito disponible.
- Aprobar creación de staging remoto si se quiere compartir previews y pruebas entre máquinas; local no es accesible desde Vercel. No se creó.
- Verificar y ensayar respaldo/restauración alojados soportados por el plan real. El restore local con rol interno no certifica recuperación productiva.
- Aprobar migraciones exactas, ventana, Auth alojado, secretos/Vault, scheduler y despliegue. RELEASE_CHECKLIST.md y PRODUCTION_RUNBOOK.md dejan orden y recuperación preparados; ninguna acción productiva ejecutada.
- Si se decide privatizar GitHub, aprobar el cambio y revisar efectos de plan/colaboradores/forks; no se cambió visibilidad y no reemplaza rotación de secretos previamente publicados.
