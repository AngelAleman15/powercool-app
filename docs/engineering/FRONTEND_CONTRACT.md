# Contrato de integración con Claude — Sprint 01

## Ámbito y coordinación

Codex modifica lib, SQL, configuración, dependencias, pruebas y documentación. No se modificaron app/ ni components/. Claude mantiene presentación, responsive y UX. Antes de integrar cambios compartidos, revisar este contrato y acordar quién modifica cada archivo. El servidor de Claude en puerto 3100 se dejó intacto; Playwright usa 43187.

## Sesión y errores

`useAuthSession()` conserva loading, session, user, profile, permissions, displayName, role y signOut. Agrega `error: string | null`. Tipos exportados en `lib/authSessionObserver.ts`.

- Durante validación, profile es null y todos los permisos son false.
- Los permisos se publican después de validar getUser(), perfil y role_permissions.
- Un error de red, perfil ausente o permisos no disponibles cierra el acceso visual; no crea perfiles desde el cliente ni infiere roles de user_metadata.
- Los datos personales de user_metadata sirven solo como nombre de presentación.
- `signOut(): Promise<boolean>` devuelve true al cerrar la sesión local. Si devuelve false, mostrar error y permitir reintentar; conservar la sesión y no anunciar éxito ni redirigir manualmente. El Navbar del PR de Claude ya respeta este resultado; validado en integration/sprint-02.
- Mostrar error del hook en /auth y en controles de sesión. Evitar duplicar la hidratación de tokens: hoy createClient detectSessionInUrl y /auth setSession leen el mismo enlace; coordinar una única fuente antes de cambiar /auth.
- Persistencia local y autoRefreshToken se mantienen. No son sustitutos de RLS.

## Roles, módulos y rutas

Roles: admin, owner, tecnico, visor. Producción todavía no admite owner hasta aprobar SQL. Admin conserva acceso de recuperación. Owner administra roles no admin; no puede asignar admin ni editar sus permisos. Técnico puede escribir solo en módulos habilitados. Visor lee solo módulos habilitados, sin movimientos ni escrituras.

Módulos: dashboard, clientes, equipos, tramites, repuestos, admin. Home usa dashboard; QR usa equipos; calendario usa tramites. Para navegación usar canAccessPath y permisos resueltos, no solo role. Los botones de escritura necesitan rol de staff además de permiso del módulo. Configuración personal no equivale a administración de roles.

Los permisos de frontend son UX. La propuesta SQL alinea las restricciones en RLS; producción todavía tiene SELECT true para usuarios autenticados. No declarar esta frontera corregida hasta aplicar y verificar SQL.

## Inventario

Mantener RPC `registrar_movimiento_repuesto` con parámetros existentes:

| Parámetro | Tipo | Regla |
| --- | --- | --- |
| p_repuesto_id | UUID | Repuesto existente y activo |
| p_tipo | ingreso / salida / ajuste | ajuste conserva semántica actual: incremento positivo |
| p_cantidad | integer | 1 a 2147483647; validar Number.isInteger y rango antes de enviar |
| p_motivo | text o null | Descripción legible |
| p_referencia_tipo | manual / tramite / mantenimiento / compra / ajuste | Mantener valor válido |
| p_referencia_id, p_equipo_id, p_cliente_id | UUID o null | FKs de equipo/cliente comprobadas por DB; vínculo referencia_id aún sin FK |
| p_usuario | text o null | Compatibilidad; propuesta ignora valor y deriva actor de auth.uid() |

Devuelve UUID del movimiento. SQLSTATE 42501 indica denegación. Stock insuficiente, cantidad/tipo inválidos y repuesto inactivo devuelven error sin cambios parciales. Una salida bloquea la fila y verifica el stock dentro de la transacción. Sin p_idempotency_key no reintentar escrituras automáticamente. El contrato Sprint 02 agrega deduplicación opcional, descrita al final.

Leer repuestos y movimientos desde sus tablas. Crear repuestos por INSERT sigue permitido para staff autorizado; stock inicial >=0 queda auditado con la propuesta. Stock mínimo entero >=0. UPDATE directo de stock_actual, DELETE de repuestos y escrituras directas al historial quedan denegados; desactivar mediante activo=false. Los demás campos editables mantienen UPDATE por columna.

No mostrar éxito antes de respuesta de RPC. Usar try/catch/finally para liberar saving y savingPart; mantener inputs y mostrar error si falla. El inventario existente todavía acepta fracciones y no tiene finally en esas funciones: pendiente en el archivo compartido `app/inventario/page.tsx`.

## Integración pendiente en frontend

1. Resolver seis errores react-hooks/set-state-in-effect: app/admin/page.tsx:97, app/auth/page.tsx:77, app/clientes/[id]/page.js:206, app/clientes/page.js:163 y :206, app/page.tsx:172. No desactivar la regla. Revisar estado derivado, carga inicial y eventos según cada caso.
2. Mostrar errores del hook, respetar el resultado booleano de signOut y filtrar navegación/acciones por permisos.
3. Consolidar lectura de enlace Auth, errores de enlace expirado, storage no disponible y excepciones de red en formularios.
4. En pantallas con joins, contemplar que la RLS por módulo puede devolver cliente/equipo relacionado como null.
5. Revisar funcionalidades Próximamente de configuración y WIP del dashboard antes de prometer entrega completa.

## Configuración y PWA

Se requieren NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY (anon o publishable). Ausencia, placeholders, URL insegura o clave privada detienen inicialización/build. NEXT_PUBLIC_APP_URL debe ser el origen del entorno, autorizado en Supabase Auth. Nunca guardar códigos de acceso en localStorage.

Service worker solo cachea iconos y /_next/static; HTML, RSC, Auth y consultas quedan fuera. Limpia caches anteriores PowerCool. La navegación offline ya no promete datos operativos. CSP permite el origen Supabase configurado y conexiones Realtime de Supabase.

## Sprint 02 — contrato vigente (sustituye los pendientes anteriores donde corresponda)

Ver respuestas individuales a BR-01…BR-08 en BACKEND_RESPONSES.md. Staging Supabase real ya está disponible localmente: STAGING.md. La rama integration/sprint-02 integra eb403c8 de Claude (actualizado desde f16ecca) y los cambios de Codex; Codex la administra. Claude entrega nuevas correcciones en su propia rama y comunica el commit para incorporarlo. No se mergea master.

- El hook agrega retrySession(): void y un timeout de validación/logout de 10 segundos. loading=false y error no nulo permiten mostrar Reintentar y Cerrar sesión. UI de error/AuthGate sigue a cargo de Claude.
- Navbar/SwitchSessionButton del PR de Claude ya respetan signOut() === false y se probaron contra Auth real en integración. Mostrar error del hook en /auth continúa pendiente.
- La RPC acepta p_idempotency_key UUID opcional; la clave identifica intención + usuario. Mismo payload/clave devuelve UUID original; otro payload devuelve 23505. Conservar clave ante error de red y reutilizarla solo para ese movimiento. Los nueve parámetros previos siguen siendo compatibles.
- La función que modifica stock reside en private, inaccesible por Data API; el wrapper público comprueba autenticación, rol y módulo antes de leer la clave de idempotencia o escribir. p_usuario se ignora; actor uuid proviene de auth.uid().
- Trámites requieren tipo/estado/moneda válidos, estado y moneda no nulos, monto opcional >=0 y cliente coherente con equipo. No se puede transferir equipo de cliente si contradice trámites asociados. Manejar SQLSTATE 23514 como validación, 42501 como denegación y 23505 de idempotencia como conflicto de intención.
- updated_at de clientes y trámites se actualiza por trigger. No equivale a último servicio real; ese dato no está implementado.
- Joins nulos confirmados con RLS real; ocho recorridos de escritorio/móvil abrieron equipos/[id] para los cuatro roles sin pageerror. Mantener fallbacks y botones por permiso.
- No se aplicaron cambios en producción. Owner, grants e idempotencia nuevos están comprobados solo en staging hasta aprobación de migraciones.
- Los avisos deben llegar con la app cerrada (confirmado por propietario). El sistema actual NO cumple: no anunciar push remoto. Propuesta y aceptación en NOTIFICATIONS_REQUIREMENTS.md.

Los previews de Vercel no pueden usar el proyecto Supabase productivo conocido; si heredan ese URL fallarán explícitamente hasta configurar staging aprobado. Esta protección no despliega ni modifica variables remotas.

## ADR-001 — decisión oficial aceptada

El propietario confirmó uso interno privado para una única empresa. Se mantiene single-tenant y se retira TENANT-01 como bloqueo. No implementar registro público, elección de rol al activar acceso, autoasignación de roles ni flujos de organizaciones/tenants. Referencia: [ADR-001](../architecture/ADR-001-single-tenant.md).

Supabase Auth debe rechazar signup público; shouldCreateUser: false es obligatorio en enlaces de acceso y no sustituye la configuración del servidor. Los perfiles se crean durante aprovisionamiento autorizado; su inserción directa por el propio usuario queda denegada. La migración 20261130224751 también rechaza cambios del rol propio incluso para admin/owner. Administradores autorizados siguen gestionando otras cuentas según jerarquía; postgres/service_role se reservan para mantenimiento confiable.

Esta decisión no autoriza cambios en producción ni cierra las brechas pendientes de aplicar allí. La confirmación single-tenant no elimina RLS ni permisos por módulo.


Entrega Claude eb403c8 integrada: BR-08 resuelto, lint completo sin errores en integration/sprint-02. Sus cambios de /auth y Navbar muestran errores de validación y contemplan el contrato de sesión. Ver BACKEND_RESPONSES.md para estados vigentes y BR-09…BR-12. No ampliar permisos para mostrar el nombre de otros actores.

## Sprint 03 — contrato definitivo Web Push (BR-13)

Coordinado en PR #2 antes de modificar archivos compartidos. Rama oficial actual: integration/sprint-03; Claude entrega en feature/claude-ui-audit y Codex integra. No fusionar master.

Se mantienen las cuatro RPC propuestas por Claude y los campos de preferencias. backendConfigured() exige health real de `/api/push/config` y coincidencia VAPID, no solo variable pública. La UI confirma alta/baja con servidor. Suscripción vinculada a auth.uid() y session_id real; máximo diez dispositivos activos por usuario. Endpoints y claves son privados; no registrar payloads de RPC en analytics.

Nuevas RPC autenticadas: obtener_dispositivos_push() devuelve dispositivos propios con id/endpoint/user_agent/created_at/revoked_at/current_session; revocar_dispositivo_push(p_id uuid); revocar_dispositivos_sesion_push(); solicitar_prueba_push(p_subscription_id uuid) devuelve id y limita a una prueba cada 30 segundos por usuario; obtener_envio_push(p_id uuid) devuelve solo estado y fechas propios. La UI opcional de prueba debe distinguir entregado_al_servicio de recibido_en_dispositivo y nunca anunciar lectura humana. El panel integrado incluye lista/revocación de dispositivos. Logout del hook revoca la sesión antes de Auth; false conserva el error.

Preferencias persistidas: mantenimientos/equipos_criticos/stock_bajo boolean, dias_anticipacion entero 0–7. Módulos evaluados al enviar: tramites/equipos/inventario respectivamente; preferencias no amplían permisos. Mantenimientos diarios desde 08:00 Montevideo; condición crítica/stock bajo por episodio. Payload y pantalla bloqueada siempre genéricos. Detalles se consultan al abrir mediante Auth/RLS.

Variables y límites: PUSH_ARCHITECTURE.md. No añadir código servidor ni secretos a componentes. Chrome Windows recibió push real con todas las pestañas PowerCool cerradas; otros dispositivos requieren aceptación física. Producción sigue sin implementación aplicada.
