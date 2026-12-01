# Plan de migraciones y recuperación — Sprint 02

## Estado real

Producción conserva las cuatro versiones 20260806175950, 20260806180148, 20260808230250 y 20260812154906. Sus sentencias se recuperaron por SELECT desde supabase_migrations.schema_migrations y se preservan en supabase/history con hashes SHA256 normalizados a UTF-8/LF. No se modificó su historial remoto. Los catálogos públicos se usaron para construir un baseline sin datos de clientes ni usuarios.

El esquema remoto aún contiene las brechas descritas en AUDIT.md. El preflight de solo lectura dio cero tipos/estados inválidos, monedas inválidas o nulas, montos negativos y asociaciones equipo/cliente inconsistentes. Repetirlo antes de cualquier intervención: esta observación no congela los datos.

## Cadena local reproducible

| Versión | Contenido | Destino |
| --- | --- | --- |
| 20261130221803_staging_baseline | Snapshot de tablas/constraints/índices/funciones/políticas; reconcilia las cuatro migraciones archivadas | Solo DB nueva de staging |
| 20261130221959_database_security | Roles y RLS por módulo, RPC con autorización, grants mínimos, identidad del actor y auditoría inicial | Staging; candidato futuro de producción |
| 20261130222001_inventory_idempotency_and_tramite_integrity | Core privado, wrapper RPC con idempotencia, integridad de trámites, timestamps | Staging; candidato futuro de producción |
| 20261130224751_prohibit_self_role_assignment | ADR-001: bloquear autoasignación de roles e inserción directa del perfil propio | Staging; candidato futuro de producción |

Cada archivo tiene BEGIN/COMMIT. Se verificó la reconstrucción completa mediante Supabase db reset local, seguida de seed y pruebas reales. Las cuatro migraciones históricas se ejecutan de forma idempotente dentro del baseline local y no se inventa un historial productivo distinto.

El baseline NO es un script de upgrade productivo. No ejecutar supabase-setup.sql, db reset, el baseline ni db push ciego contra producción. Se usa un baseline consolidado para una DB nueva y se conserva el historial original como evidencia; no se afirma que las tres nuevas versiones ya existan en el historial productivo.

## Verificaciones previas y compatibilidad

- Congelar la ventana de cambios, revisar hashes del historial, versión Postgres y catálogos contra el snapshot. Ejecutar supabase/preflight.sql mediante acceso de lectura.
- Revisar políticas adicionales o grants por columna creados desde la auditoría. No asumir que los nombres conocidos cubren cambios posteriores.
- Verificar los tipos UUID y los nombres de columnas, constraints y funciones que se alterarán. Detectar overloads antes de sustituir la RPC.
- Revisar columnas estado/moneda NULL, importes negativos y vínculos inconsistentes. La migración aborta; no corrige filas silenciosamente ni elimina datos.
- Acordar con Claude: stock directo/historial no son editables; se usa RPC. La firma previa sigue funcionando por parámetros opcionales; los reintentos seguros requieren p_idempotency_key estable. Invalidar caché de esquema PostgREST tras el cambio.
- Las FKs relacionadas pueden devolver null bajo RLS; UI debe tolerarlo. Equipo con trámites no puede transferirse de cliente sin un procedimiento de negocio posterior.
- Owner se habilita en constraints; no se ascienden cuentas existentes automáticamente. Roles de mantenimiento postgres/service_role se reconocen por rol DB real en el trigger invoker, nunca por user_metadata.
- Claves de idempotencia son por usuario; reutilizar una con otro payload da 23505. No limpiar registros de idempotencia hasta definir ventana de retención y efecto sobre reintentos antiguos.

## Respaldo antes de producción

El operador debe obtener un respaldo autorizado de esquema, datos, grants e historial, cifrado y con acceso limitado fuera del repositorio. No copiarlo a staging ni incluirlo en GitHub. Confirmar el mecanismo de recuperación disponible en el plan real de Supabase; no contratar backups/PITR sin aprobación. Guardar también versiones de app y configuración de despliegue, sin imprimir secretos.

El ensayo local creó un pg_dump custom y lo restauró en powercool_recovery, una segunda DB dentro del contenedor local. La primera restauración con postgres falló en objetos administrados Realtime; con el rol local de mantenimiento supabase_admin se restauró correctamente. Ese rol interno NO se presupone disponible en Supabase alojado. Por ello el ensayo demuestra la recuperabilidad local, no certifica un restore productivo mediante credenciales de cliente. Antes de aprobar producción debe ensayarse el mecanismo de restauración soportado por la plataforma/plan real.

## Aplicación futura — requiere aprobación humana

1. Revisión de ambos PR y de los archivos SQL exactos; backup y restore soportado verificados; sin errores de preflight.
2. Reconciliar explícitamente el baseline consolidado con las cuatro versiones remotas, sin ejecutar de nuevo el baseline. Cualquier reparación del historial es una escritura remota y requiere aprobación propia.
3. Aplicar solo las tres migraciones de upgrade en orden durante ventana aprobada, registrando sus versiones únicamente después del commit correspondiente. Establecer lock_timeout y statement_timeout adecuados; si no obtiene locks, abortar y reprogramar.
4. Si la primera confirma y la segunda falla, conservar el endurecimiento de la primera: el frontend existente usa la firma de nueve parámetros y sigue siendo compatible. No volver a políticas vulnerables para desbloquear la UI.
5. Recargar el esquema PostgREST y ejecutar pruebas posteriores con cuentas específicas del entorno autorizado.

## Recuperación ante fallo

Antes del COMMIT: rollback de la transacción; comprobar que no hay cambios parciales, conexiones colgadas ni una versión marcada como aplicada. Se probó creando DDL dentro de una transacción con fallo deliberado: la tabla no sobrevivió y la RPC conservó exactamente su definición.

Después de un COMMIT: detener las operaciones afectadas, conservar logs sin secretos y diagnosticar. Preferir una corrección hacia adelante que mantenga RLS y autorización. Volver la app a una versión compatible es posible porque p_idempotency_key es opcional. No borrar movimientos, claves de idempotencia ni auditoría como rollback.

Si fuera imprescindible restaurar datos: usar el respaldo autorizado y el procedimiento del proveedor ensayado previamente; restaurar primero en un destino de recuperación autorizado, comparar saldos y auditoría y planificar el cambio de servicio. No ejecutar DROP/restore sobre producción como una prueba. No se preparó un down que reactive las vulnerabilidades anteriores.

## Pruebas posteriores

Auth por contraseña/magic link, refresh y logout; matriz admin/owner/técnico/visor/anon; inserción de perfiles y promoción negativa; joins nulos; RPC vieja y nueva; identidad del actor; misma clave concurrente y payload conflictivo; salida concurrente sin sobregiro; trámites válidos/invalidos y carrera con transferencia de equipo; historial inmutable, timestamps, advisors y UI móvil. Confirmar que producción conserva sus datos y que no hay permisos ampliados por accidente.


La migración ADR-001 es transaccional y no reasigna cuentas existentes. Permite mantenimiento confiable por roles DB postgres/service_role, no claims editables del usuario. El registro público debe estar deshabilitado también en Auth del entorno aprobado; esta decisión no modifica configuración productiva. Verificar que el frontend no ofrezca cambiar el rol propio y que administradores autorizados puedan gestionar otras cuentas.

## Sprint 03 — cadena adicional

Se agrega 20261201072259_web_push_delivery.sql como quinta migración local y cuarto upgrade productivo candidato, después de prohibit_self_role_assignment. No activa cron ni crea recursos remotos. Operación separada: enable-push-schedule.sql después de Vault/worker y autorización; rollback operativo: disable-push-schedule.sql + PUSH_ENABLED=false. Ver PRODUCTION_RUNBOOK.md para orden exacto, preflight, respaldo/restore soportado y recuperación. Las menciones anteriores a tres upgrades corresponden al Sprint 02.
