# Procedimiento de producción — ejecutar solo con aprobación

Producción sigue sin modificaciones. Este procedimiento identifica las acciones propuestas; no es autorización para ejecutarlas. Mantener ADR-001 single-tenant y usuarios privados.

## 1. Preflight y respaldo

Registrar commit integrado, ventana, responsables y versiones existentes. Historial remoto auditado: 20260806175950, 20260806180148, 20260808230250, 20260812154906; SQL archivado en `supabase/history`. Repetir `supabase/preflight.sql` con conexión de lectura y comparar catálogos, grants y hashes con MIGRATION_PLAN.md. No leer ni publicar datos personales como evidencia. Revisar overloads de RPC, constraints, funciones SECURITY DEFINER, perfiles sin cuenta, tipos/estados/monedas/montos y vínculos equipo-cliente. Ante drift o filas inválidas, detener y acordar corrección; no limpiar silenciosamente.

Obtener respaldo cifrado de esquema/datos/grants/historial mediante mecanismo soportado por el plan de Supabase. Guardar hash, ubicación privada, hora, recuperación objetivo y evidencia de restauración en un destino autorizado. Respaldar configuración Auth/Vercel/Vault de forma segura. Backups de DB no reemplazan respaldo de archivos Storage ni todos los secretos/configuraciones externas. Confirmar cobertura exacta con proveedor. El pg_dump restaurado con supabase_admin local no demuestra que ese rol esté disponible alojado; no usarlo como receta remota. Si no hay restore soportado ensayado, lanzamiento bloqueado.

## 2. Migraciones exactas

Para una base nueva de staging, las cinco migraciones de `supabase/migrations` se reproducen con reset local y seed. Para producción existente, **excluir** `20261130221803_staging_baseline.sql`: consolida historia ya existente. Nunca ejecutar `supabase-setup.sql`, baseline o reset en producción.

Orden de upgrades candidatos:

1. `20261130221959_database_security.sql` — autorización efectiva, RLS módulos, roles, stock y actor.
2. `20261130222001_inventory_idempotency_and_tramite_integrity.sql` — core privado, idempotencia, constraints/locks de trámites y timestamps.
3. `20261130224751_prohibit_self_role_assignment.sql` — ADR-001, bloqueo de cambio del propio rol.
4. `20261201072259_web_push_delivery.sql` — preferencias/suscripciones/outbox privado, RPC y grants mínimos; no habilita cron.

Revisar los archivos exactos del commit aprobado. Aplicar cada archivo completo con cliente PostgreSQL de operador autorizado y ON_ERROR_STOP; los archivos incluyen BEGIN/COMMIT. Fijar lock_timeout y statement_timeout en esa sesión antes del archivo, con valores acordados para la ventana. No envolverlos en una transacción externa que contradiga sus COMMIT. Registrar versión y hash después de éxito, mediante mecanismo de migración acordado y reconciliado; no simular baseline aplicado ni reparar historial sin aprobación. No ejecutar db push genérico: el historial consolidado local difiere del remoto.

Si una etapa falla, detener etapas posteriores. Antes de COMMIT la transacción revierte; comprobar locks y estado de versión. Si una etapa previa confirmó, conservar ese endurecimiento. No ejecutar un down que restituya RLS vulnerable.

Compatibilidad: firma anterior de inventario conserva nueve parámetros; idempotencia opcional agrega deduplicación al cliente nuevo. Stock/historial directos dejan de ser editables; desplegar UI que usa RPC. Joins pueden retornar null por permisos. Equipo con trámites no se puede transferir inconsistentemente. Push es aditivo, aplicación anterior puede funcionar sin él. No reasignar roles existentes automáticamente.

## 3. Auth, secretos y despliegue

En proyecto alojado aprobado: deshabilitar signup público, revisar invitaciones/profiles administrados, cuentas autorizadas, URLs de sitio/redirect exactas para cada entorno y SMTP. Ejecutar matriz de permisos con cuentas específicas, nunca con cuentas personales copiadas a QA.

Configurar variables de `.env.example` por entorno. VAPID pública se incorpora al build; privada, service_role y dispatch secret solo servidor. Guardar URL HTTPS del worker y dispatch secret en Vault como `powercool_push_dispatch_url` y `powercool_push_dispatch_secret`; no insertar valores en commits/comandos registrados ni SQL del cron. Usar panel seguro o parámetros enlazados. VAPID distinta de local; subject de contacto real autorizado. No activar por presencia de una clave pública.

Vercel: confirmar plan comercial apropiado, dominio/HTTPS, duración de funciones y conectividad Supabase; Preview usa staging separado. Desplegar commit integrado con PUSH_ENABLED=false, validar Auth y lecturas/escrituras. Activar PUSH_ENABLED=true solo cuando claves/migraciones/config respondan correctamente. Aplicar `supabase/ops/enable-push-schedule.sql` explícitamente al proyecto aprobado, después de Vault. Validar job único, cron cada cinco minutos, pg_net HTTP 200 y cola. Revisar protección de despliegue: pg_net necesita llegar al endpoint; no desactivar toda protección para resolverlo. Coordinar mecanismo de acceso del worker o dominio productivo autorizado.

No asumir que Vercel Hobby admite uso empresarial/frecuencia requerida. No se contrataron servicios ni se crearon recursos remotos. Requisitos comerciales y límites referenciados en PUSH_ARCHITECTURE.md.

## 4. Verificaciones y observación

Ejecutar suites contra entorno autorizado: login/refresh/magic link/logout; anon sin acceso; admin/owner/técnico/visor; propio rol inmutable; permisos inmediatos por módulo; inventario atómico e idempotente concurrente; integridad de trámites y joins; timestamps; no endpoint/clave ajena accesible. Verificar que RLS no desapareció tras migraciones.

Push: suscribir dispositivo propio, guardar preferencias, solicitar prueba, registrar id sin token, cerrar todas las pestañas de PowerCool y observar estados separados de proveedor, recibido y mostrado. No afirmar lectura humana. Revocar dispositivo/logout y comprobar cancelación; usuario bloqueado/módulo revocado no recibe nuevos envíos. Usar texto fijo genérico en pantalla bloqueada. Revisar cola atrasada, cinco intentos máximos, errores de credenciales y suscripciones expiradas. Probar los dispositivos reales elegidos por el propietario.

## 5. Recuperación

Ante fallo del envío: deshabilitar PUSH_ENABLED y ejecutar `supabase/ops/disable-push-schedule.sql` en destino autorizado; confirmar ausencia del job. Detener worker local si corresponde. Conservar outbox para diagnóstico; no borrar auditoría ni claves de idempotencia. Mensajes ya aceptados no pueden retirarse: su texto es genérico.

Rollback de app: volver al deployment anterior compatible y comprobar Auth/RPC; mantener esquema endurecido. SW actualizado conserva solo assets y deduplicación, nunca datos de clientes. Rotación VAPID requiere resuscribir; no volver a una clave comprometida para recuperar disponibilidad.

Fallo de DB antes de commit: rollback y comprobar ausencia de objetos/versiones parciales; caso deliberado verificado en staging. Después de commit: preferir fix hacia adelante aprobado. Si se exige restauración, usar mecanismo del proveedor previamente ensayado en destino de recuperación; comparar saldos/historial y reconciliar escrituras posteriores antes del corte autorizado. No restaurar sobre producción para probar, ni prometer PITR si el plan no lo incluye. Confirmar luego Auth, RLS, grants, migraciones, inventario y recuperación del servicio.

## Medidas temporales recomendadas mientras producción siga vulnerable

Solicitar al operador deshabilitar registro público y revisar cuentas/roles cuanto antes. Restringir acceso externo o suspender operaciones sensibles si no se puede aplicar autorización de DB inmediatamente. Proteger solo Vercel no protege la API pública de Supabase: revisar también RLS y grants/RPC. Respaldar antes de intervenir y rotar secretos solo si hay exposición confirmada o política de rotación. No se aplicó ninguna de estas acciones productivas en este sprint.

Proveedor: [backups Supabase](https://supabase.com/docs/guides/platform/backups) recomienda exportaciones CLI/off-site en Free; no presupone backups restaurables desde panel en ese plan. Confirmar backups diarios/PITR y retención en el plan contratado. [Vercel Hobby](https://vercel.com/docs/plans/hobby) está limitado a uso personal no comercial; aprobar plan apto para esta aplicación empresarial antes del despliegue.
