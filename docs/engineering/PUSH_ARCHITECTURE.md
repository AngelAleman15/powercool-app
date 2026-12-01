# Web Push — Sprint 03

Estado: implementado y verificado en Supabase local real. Producción sin cambios. ADR-001: una empresa, usuarios autorizados y permisos por módulo.

## Flujo y privacidad

1. Usuario autenticado concede permiso desde un gesto explícito. `/api/push/config` comprueba claves VAPID coincidentes y disponibilidad de las RPC; una clave pública sola no habilita la UI.
2. `registrar_suscripcion_push` vincula endpoint a usuario y sesión real de Auth. Máximo diez dispositivos activos por usuario, cuota serializada. Endpoint único, HTTPS y lista cerrada de proveedores; no se permite apropiarse del endpoint de otro usuario.
3. Preferencias persistidas por usuario: mantenimientos, equipos críticos, stock bajo y anticipación de 0–7 días. RLS protege lectura propia; escrituras pasan por RPC validadas. Las claves de suscripción no son seleccionables por usuarios.
4. Programador crea outbox durable: críticos/stock bajo por episodio; mantenimientos pendientes/en proceso, próximos y vencidos, diariamente desde las 08:00 de America/Montevideo. Cambiar la condición inicia un episodio nuevo; completar un trámite invalida sus avisos pendientes.
5. Worker reclama diez trabajos con leases de dos minutos y `FOR UPDATE SKIP LOCKED`. Dos envíos simultáneos, presupuesto de 42 segundos, timeout individual de ocho segundos. Revalida sesión vigente, usuario no bloqueado, perfil, módulo, preferencias y condición inmediatamente antes de cada envío.
6. VAPID y cifrado Web Push desde servidor Node. Payload fijo: PowerCool y aviso genérico para abrir la aplicación. No incluye nombres, direcciones, trabajos, stock ni identificadores de clientes. Al abrir, se consulta con Auth y RLS.
7. Service worker valida versión/UUID, ignora texto/URL externos, muestra únicamente texto fijo, deduplica 200 identificadores y abre solo `/` del mismo origen. Cachea assets estáticos; nunca HTML, Auth, RSC ni consultas operativas.
8. Callback con capacidad aleatoria dentro del payload cifrado registra recepción y resultado de `showNotification`. API con cuerpo limitado, sin respuesta enumeradora. No requiere sesión del navegador cerrado ni expone service key.

## Estados y fallos

`pendiente → procesando → entregado_al_servicio → recibido_en_dispositivo`. También `fallido` y `cancelado`. Aceptación del proveedor no demuestra recepción. Recepción confirma ejecución del SW; mostrado confirma que resolvió `showNotification`, no lectura humana ni pantalla visible.

404/410 revocan endpoint; 429/5xx/red reintentan con espera exponencial acotada y Retry-After, máximo cinco intentos. 401/403 fallan sin borrar dispositivos: revisar VAPID/configuración. Outbox vence a las 24 horas; proveedor TTL una hora. Leases permiten recuperación tras caída. Índice único por suscripción/evento, topic estable y deduplicación del SW reducen duplicados; Web Push no ofrece exactamente una entrega y borrar datos del navegador elimina su historial local de deduplicación.

Logout revoca dispositivos de la sesión antes de cerrar Auth y desuscribe navegador. Si falla, el hook devuelve false y la UI conserva el error. Auth elimina sesiones y sus suscripciones por FK; token JWT aún no vencido no basta para seguir enviando. Cada usuario puede listar/revocar sus dispositivos; un endpoint revocado no se da por desactivado sin respuesta del servidor. No se puede retirar un mensaje ya aceptado por el proveedor; por eso incluso ese payload es genérico.

## Programador y costos

Elegido: Supabase `pg_cron` + `pg_net` + Vault invocan POST `/api/push/dispatch` cada cinco minutos. URL y secreto en Vault; SQL del cron no contiene secretos. Script opt-in `supabase/ops/enable-push-schedule.sql`; no se instala automáticamente con migraciones. En local se verificó HTTP 200 contra el mismo núcleo de envío dentro de un contenedor Node. No se activó nada remoto.

En 30 días son 8.640 invocaciones programadas más envíos/reintentos. No es tiempo real garantizado: la cola procesa diez por ejecución y necesita monitoreo de atraso/capacidad. Supabase gratuito puede pausarse por inactividad; verificar cupo, extensiones y disponibilidad del proyecto antes del lanzamiento. Cron de Vercel Hobby no sirve para esta frecuencia y sus condiciones restringen uso comercial. Elegir y autorizar hosting empresarial antes de producción; no se contrataron servicios. No se presupone un scheduler gratuito ilimitado.

Referencias: [Supabase Cron](https://supabase.com/docs/guides/cron), [funciones programadas y Vault](https://supabase.com/docs/guides/functions/schedule-functions), [pausa de proyectos gratuitos](https://supabase.com/docs/guides/platform/free-project-pausing), [límites de Cron Vercel](https://vercel.com/docs/cron-jobs/usage-and-pricing), [condiciones Vercel](https://vercel.com/legal/terms).

## Configuración y reproducción

Variables públicas: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. Solo servidor: `SUPABASE_SERVICE_ROLE_KEY`, `PUSH_VAPID_PRIVATE_KEY`, `PUSH_VAPID_SUBJECT`, `PUSH_DISPATCH_SECRET` aleatorio de al menos 32 caracteres, `PUSH_ENABLED=true`. Nunca prefijar secretos con NEXT_PUBLIC. Claves distintas entre staging y producción; rotar VAPID requiere volver a suscribir dispositivos.

`npm run staging:push:setup` genera claves locales en `.staging/` ignorado, sin imprimirlas. Copiar `.staging/push.env.local` al `.env.local` del checkout integrado y compilar. Prueba real requiere Chrome instalado, Supabase local y servidor integrado en 127.0.0.1:43200: `npm run test:push:closed-tab`. Usa solo usuario y datos ficticios. Evidencia sanitizada: `evidence/push-closed-tab.json`.

Worker local: `node scripts/staging/build-push-worker.mjs`; ejecutar `scripts/push/local-worker.mjs` con Node 24 en red del Docker local y env-file privado. El contenedor debe alcanzar Supabase local y el puente pg_net 172.17.0.1:43201. No publicar ese puerto a Internet. `npm run staging:push:enable` configura solo Vault local y cron; `staging:push:disable` lo pausa. Pausar durante pruebas de endpoints ficticios. El helper rechaza destinos remotos.

## Compatibilidad y aceptación

| Plataforma | Estado |
| --- | --- |
| Chrome instalado / Windows | Recepción real mediante FCM, pestañas PowerCool cerradas, SW ejecutado y showNotification resuelto; evidencia guardada |
| Edge / Windows; Firefox escritorio | Soporte Web Push esperado, falta prueba física de recepción en cada plataforma elegida |
| Chrome / Android | Compatible en general; falta prueba física y comportamiento de batería/segundo plano |
| Safari macOS | Web Push Safari 16.1+; falta prueba física |
| iOS/iPadOS | 16.4+, PWA instalada en pantalla de inicio, permiso desde gesto explícito; falta prueba física |

No se garantiza recepción con proceso del navegador forzado a cerrar, dispositivo apagado, modo concentración, notificaciones bloqueadas o red ausente. Prueba Windows mantuvo Chrome ejecutándose sin ninguna pestaña PowerCool; no inyectó un evento push sintético. Ver [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) y [Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API).

## Operación pendiente

Definir retención de outbox, suscripciones revocadas y logs (sin borrar idempotencia de inventario). Monitorear cola pendiente, leases vencidos, errores VAPID y diferencia aceptado/recibido; no publicar endpoints/tokens en logs. Las pruebas automatizadas cubren autorización, deduplicación, horario, reintentos, expiración y recepción; no sustituyen aceptación en los dispositivos del propietario.

### Arranque reproducible del worker local en WSL

Después de staging:start/status/seed y staging:push:setup, desde el checkout Windows ejecutar `node scripts/staging/build-push-worker.mjs`. En Ubuntu/WSL donde corre el Docker de STAGING.md, ejecutar lo siguiente (ajustar la ruta al checkout real; usar solo archivos locales ignorados):

```bash
TASK_ROOT='/mnt/c/Users/agust/.codex/worktrees/powercool-stabilization/New project 2'
docker run --detach --name powercool-push-worker --network host \
  --env-file "${TASK_ROOT}/.staging/push.env.local" \
  --volume "${TASK_ROOT}:/workspace:ro" --workdir /workspace \
  node:24-alpine node scripts/push/local-worker.mjs
```

Si ya existe, `docker restart powercool-push-worker` vuelve a cargar el núcleo compilado; al cambiar env-file hay que recrear únicamente ese contenedor de worker, preservando Supabase. Esperar a que el listener esté listo antes de la primera invocación. Desde Windows, `npm run staging:push:enable`; desactivar con `npm run staging:push:disable`. El cron mantiene el trabajo en PostgreSQL; si el endpoint todavía arranca, la siguiente ejecución vuelve a intentarlo. No exportar el listener local a Internet. La prueba closed-tab usa además Next en 43200 con las mismas variables locales y compila el checkout integrado, nunca master/productivo.
