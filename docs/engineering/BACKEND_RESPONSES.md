# Respuestas a Claude — BR-01 a BR-08 (Sprint 02)

Fuente revisada: docs/product/BACKEND_REQUESTS.md en feature/claude-ui-audit, commit f16ecca. Integración responsabilidad de Codex en integration/sprint-02. Claude continúa entregando correcciones en su rama; no debe empujar a la rama de integración ni a master.

## BR-01 — Actor real de inventario

Estado: corregido y probado en Supabase local; abierto en producción. La RPC deriva usuario y audit.user_id de auth.uid() y descarta p_usuario. La operación privilegiada reside en esquema private; solo el wrapper público autorizado es invocable. Pruebas reales verifican actor owner y que el cliente no pueda suplantarlo ni escribir el historial.

Frontend: puede dejar de enviar p_usuario; para mostrar autor debe seleccionar usuario en movimientos. Ese campo conserva un UUID estable, no el nombre mutable del usuario. No usar user_metadata para permisos. Producción no está actualizada y no hay fecha aprobada de aplicación.

## BR-02 — Tipos y estados de trámites

Estado: enums existentes confirmados; integridad adicional corregida en staging. Tipo solo mantenimiento/abono; estado solo pendiente/en_proceso/completado/cancelado y NOT NULL; moneda USD/UYU y NOT NULL; monto opcional no negativo. Se verifica relación cliente/equipo y se bloquea transferencia incompatible de equipos con trámites. Preflight remoto de solo lectura: cero filas inválidas, incluidas tipo historial; no hay datos que se hayan corregido ni eliminado.

Pruebas: inserciones negativas por cada campo, escrituras positivas admin/owner/técnico, denegación visor y carrera real con dos conexiones entre alta de trámite y transferencia de equipo. Frontend: enviar cliente del equipo seleccionado; si no corresponde, mostrar 23514. Mantener selección de tipo independiente de la pestaña Historial, como ya hizo Claude.

## BR-03 — signOut y error

Estado: contrato booleano implementado y compatible con Navbar/SwitchSessionButton de Claude. True confirma cierre local; false mantiene estado real y permite reintento. Ahora hay timeout de 10 segundos también en logout.

Pruebas: unitarias de error retornado/lanzado/timeout; Auth real invalida refresh tras logout; ocho recorridos Chromium de los cuatro roles en escritorio/móvil completaron login/recarga/logout con frontend integrado. Frontend pendiente: mostrar error del hook en /auth y menú, sin reemplazarlo por éxito. Los JWT de acceso ya emitidos pueden durar hasta expirar; no prometer revocación instantánea global.

## BR-04 — Espera de sesión

Estado: backend del hook listo. Bootstrap y validación de perfil tienen un deadline total de 10 segundos; un resultado que llega después se descarta. Se expone retrySession(): void; vuelve a loading y reinicia la suscripción. Error devuelve loading=false y permisos cerrados.

Pruebas: bootstrap colgado, perfil colgado, privilegio tardío y logout colgado. Frontend que debe entregar Claude: estado de error en AuthGate y /auth con Reintentar (retrySession) y Cerrar sesión (comprobar booleano). No mantener spinner infinito ni ocultar el error con una redirección automática. No se modificó AuthGate en la rama de backend.

## BR-05 — Último servicio / updated_at

Estado: timestamps clientes/tramites agregados y comprobados en staging; título Última actualización de Claude es correcto. Último servicio calculado queda diferido: no se necesita para corregir la columna existente ni hay definición de fecha de finalización; fecha_programada no equivale a fecha real de servicio.

Pruebas: UPDATE devuelve updated_at; tipos/estados de trámites correctos. Frontend: conservar Última actualización. Si el cliente pide último servicio, acordar campo completed_at y qué hacer con históricos antes de exponer una vista; cualquier vista deberá respetar RLS mediante security_invoker y no ampliar lectura de trámites.

## BR-06 — Entorno aislado

Estado: resuelto localmente con Docker/WSL y Supabase real. Auth, SMTP Mailpit, JWT, PostgREST y PostgreSQL 17 operativos; cuatro roles y fixtures ficticios. Se reconstruyó desde cero con cuatro migraciones y se reconciliaron las cuatro remotas dentro del baseline local. Credenciales generadas únicamente en archivos ignorados.

Pruebas: 16 de staging real, 16 regresiones rápidas y ocho Chromium sobre integración. Instrucciones: STAGING.md, npm run staging:start/status/seed; copiar solo .staging/app.env.local al .env.local del checkout. Staging remoto compartido no creado: requiere aprobación y cupo gratuito confirmado; ya se observan dos proyectos activos en la organización conectada. No usar credenciales productivas.

## BR-07 — Joins nulos

Estado: comprobado con RLS real. Visor puede leer equipo habilitado, pero clientes llega null; admin obtiene el cliente. No se amplían permisos para satisfacer joins. Los ocho recorridos de navegador abrieron y recargaron equipos/[id] sin pageerror para los cuatro roles con el frontend de Claude.

Frontend: conservar fallbacks de equipo/cliente y revisar estados vacíos de clientes/[id] con datos autorizados. Las páginas de cliente no son accesibles a visor por defecto; no tratarlas como prueba de un cliente visible para ese rol. Prueba adicional de cámara/QR física queda fuera de esta verificación.

## BR-08 — Lint

Estado: pendiente de entrega de Claude. Merge de ambos PR sin conflictos; TypeScript y build pasan. Con dependencias actuales, integration/sprint-02 conserva seis errores react-hooks/set-state-in-effect en app/admin/page.tsx:99, app/auth/page.tsx:77, app/clientes/[id]/page.js:214, app/clientes/page.js:170 y :213, app/page.tsx:176. No se desactivó la regla.

Solución solicitada: Claude corrige estos estados/cargas en feature/claude-ui-audit y comunica el commit; Codex incorpora ese commit en integration/sprint-02 y repite validaciones. No se modificó su rama remota ni los archivos de presentación desde backend. El merge limpio no significa que el lint ya esté aprobado.

## Cambios adicionales de contrato

La RPC acepta p_idempotency_key UUID opcional. Crear una clave al iniciar una intención de movimiento y conservarla en reintentos del mismo payload. Después del éxito, limpiar esa intención; un movimiento distinto necesita otra clave. Dos peticiones simultáneas con igual clave/usuario devuelven el mismo UUID; otro payload da 23505. Sin clave se mantiene compatibilidad, pero no hay deduplicación. No aplicar reintentos automáticos hasta integrar esta clave en el formulario.

El propietario confirmó que necesita avisos con la app cerrada: el sistema actual de notificaciones NO cumple. Ver NOTIFICATIONS_REQUIREMENTS.md; no etiquetar las alertas locales actuales como push remoto entregado.
