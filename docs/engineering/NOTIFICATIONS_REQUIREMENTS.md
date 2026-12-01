# Notificaciones y recordatorios — requisito confirmado

El 2026-11-30 el propietario indicó que los avisos deben llegar también con la aplicación cerrada. Producción todavía no satisface este requisito. Sprint 03 agrega implementación y recepción real verificadas en staging para Chrome Windows; falta rollout autorizado y aceptación en los otros dispositivos elegidos.

## Evidencia histórica al inicio del Sprint 02

NotificationManager consulta datos cuando hay permiso del navegador, al recuperar foco y cada hora mientras el componente está montado. LocalNotifications revisa localStorage al montar y cada minuto. Los recordatorios y el historial de avisos son por navegador, no por cuenta compartida. scheduleNotification usa setTimeout del navegador. El service worker tiene un handler push, pero no hay PushManager.subscribe, registro servidor de suscripciones, VAPID, outbox, programador remoto ni envío Web Push.

Por tanto la pantalla abierta puede avisar, pero no existe una entrega remota programada que despierte el service worker con la página cerrada. No se hizo pasar un evento push sintético como una entrega real.

## Propuesta para aprobación e implementación

Mantener el stack actual: suscripción Web Push del navegador/PWA, tabla de suscripciones asociadas a auth.uid(), preferencias del usuario y outbox con deduplicación. Un job servidor seleccionaría avisos vencidos y un worker enviaría Web Push con VAPID. Evaluar Edge Function + Cron de Supabase sobre staging autorizado, sin introducir un proveedor pago por defecto. Esto no se desplegó ni modificó infraestructura remota.

Seguridad: el cliente solo registra/borra su propia suscripción; los endpoints deben validarse para evitar SSRF y no ser un proxy de peticiones arbitrarias. Clave VAPID privada solo en servidor, ninguna service_role en NEXT_PUBLIC. Comprobar permiso de módulo y usuario activo al enviar, no confiar en un rol cacheado al suscribirse. Evitar datos personales en la pantalla bloqueada; payload mínimo y consulta autenticada al abrir. Eliminar suscripciones expiradas con política revisada; controlar reintentos, TTL, duplicados y cambios de sesión/dispositivo.

Frontend de Claude: activación explícita desde un gesto del usuario, estado real de suscripción, preferencia por usuario, baja y mensaje claro ante permisos denegados. No anunciar una entrega garantizada solo porque Notification.permission sea granted.

## Aceptación que falta demostrar

1. Crear un mantenimiento o evento en staging y recibir el aviso con la pestaña de PowerCool cerrada, en los dispositivos/navegadores acordados con el cliente.
2. Programación y zona horaria correctas; reintentos sin duplicar avisos; registros de envío sin secretos.
3. Logout, cambio de rol o pérdida del permiso del módulo no filtran información por una suscripción anterior.
4. Permiso denegado, suscripción vencida, dispositivo sin conexión y entrega posterior tienen comportamiento definido.
5. Acordar si cerrar todo el navegador, forzarlo desde el sistema operativo o dispositivo apagado deben cubrirse; Web Push depende del soporte y políticas del navegador/OS y no garantiza entrega inmediata en cualquier estado.

La Push API está diseñada para recibir mensajes desde un servidor aunque la app no esté cargada; necesita suscripción y servicio emisor. [Referencia MDN](https://developer.mozilla.org/en-US/docs/Web/API/Push_API). No se implementó todavía el circuito servidor ni se solicitaron recursos pagos.

## Sprint 03 — avance de aceptación

Implementación real descrita en PUSH_ARCHITECTURE.md. Chrome Windows recibió un push cifrado FCM con todas las pestañas PowerCool cerradas; proveedor aceptado, callback SW recibido y showNotification resuelto constan por separado en evidence/push-closed-tab.json. No es evento sintético ni prueba de lectura humana. Se programan mantenimientos diarios desde 08:00 Montevideo y cambios críticos/stock por episodio; preferencias y permisos se revalidan al enviar. Producción no está habilitada. Falta aceptación física en los dispositivos del propietario y autorización de infraestructura/configuración productiva.
