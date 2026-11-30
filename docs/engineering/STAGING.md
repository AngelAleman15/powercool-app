# Supabase staging — Sprint 02

PowerCool es una aplicación privada single-tenant de una única empresa, confirmado por el propietario en [ADR-001](../architecture/ADR-001-single-tenant.md). No se implementarán organizaciones ni tenants. No se copiaron datos personales de producción.

## Entorno verificado

Windows + Ubuntu 24.04 WSL, Docker 29.1.3, Supabase CLI 3.4.0 fijada, PostgreSQL 17.12.0.002. Servicios activos: PostgreSQL, GoTrue/Auth, PostgREST, Kong y Mailpit. Studio, Storage, Realtime, Edge Runtime y Analytics no fueron necesarios ni verificados. El stack usa proyecto local powercool-staging y puertos separados: API 55421, DB 55422, correo 55424. No está enlazado a un proyecto remoto.

Se instaló Docker dentro de WSL para esta tarea. WSL puede suspender servicios cuando no queda una sesión Linux activa: mantener una terminal WSL abierta mientras se prueba. No habilitar acceso público ni reenvío externo de estos puertos. Docker/Supabase publica puertos dentro de la VM; las credenciales locales no son adecuadas para un servidor público.

## Arranque reproducible

1. Usar Node 24 y ejecutar npm ci. Tener Docker compatible activo. No hace falta copiar un .env de producción.
2. En este equipo, la CLI Linux oficial está en .local-tools/supabase (ignorada). Los comandos npm detectan WSL. En Linux o con Docker Desktop, usan la CLI npm fijada.
3. Ejecutar npm run staging:start, npm run staging:status y npm run staging:seed.
4. Seed crea cuatro cuentas ficticias admin/owner/tecnico/visor y clientes, equipo, trámite y repuesto de ejemplo. Las contraseñas se generan al azar y quedan solo en .staging/config.json, ignorado. No pegarlas en issues ni PR.
5. Copiar .staging/app.env.local a .env.local del checkout de aplicación que se va a ejecutar. Solo contiene URL y clave pública local. Las variables NEXT_PUBLIC se fijan al compilar: recompilar tras cambiar entorno.
6. Ejecutar npm run dev o npm run build y npm run start. Configurar el puerto/origen correcto si se cambia el valor por defecto 3000.
7. Ejecutar npm run test:staging para Auth, SMTP, JWT, PostgREST, RLS, stock y concurrencia real. npm test conserva las regresiones rápidas sin Docker.
8. Para navegador con Auth real: compilar la aplicación con .staging/app.env.local y ejecutar npm run test:staging:browser. STAGING_APP_DIR permite apuntar al worktree de integración ya compilado. Se usa puerto 43188, sin interferir con Claude en 3100.
9. Para reconstruir solo esta base local: npm run staging:reset, npm run staging:status y npm run staging:seed. Esto borra los fixtures locales. El wrapper no acepta objetivos remotos.
10. Para detener los contenedores: npm run staging:stop. No usar supabase-setup.sql.

En una máquina Windows nueva sin Docker Desktop: instalar un runtime Docker dentro de WSL y descargar la versión Linux 3.4.0 desde https://github.com/supabase/cli/releases/tag/v3.4.0; extraer únicamente supabase a .local-tools. Verificar la suma publicada de la descarga antes de usarla. El wrapper usa la distribución Ubuntu-24.04; adaptar ese nombre si corresponde. No se versionan herramientas binarias, volúmenes ni logs con claves.

## Variables y protecciones

.local-tools/status.json contiene credenciales de la CLI; .staging/config.json contiene claves locales de servidor, conexión DB y usuarios. Ambos directorios están ignorados. .staging/app.env.local tiene únicamente configuración pública del frontend. Los scripts de seed/test rechazan hosts que no sean loopback y nunca aceptan iqzhfkdesvqlevlyqtjx. Las variables/contraseñas de producción no se usaron para pruebas.

El JWT local dura 300 segundos para facilitar pruebas; no modifica la expiración productiva. SignOut revoca refresh tokens: un access token ya emitido puede seguir siendo válido hasta expirar. No se promete revocación instantánea de todos los JWT.

## Staging remoto compartido: evaluado, no creado

Un proyecto gratuito independiente permitiría que Claude y los previews Vercel compartan Auth/PostgREST, sin exponer el equipo local. Supabase Free publica un límite de dos proyectos activos y pausa tras una semana inactiva. La organización conectada ya muestra dos proyectos activos; no se comprobó su plan de facturación, por lo que no se puede garantizar otro gratuito en esa misma organización. No se eliminó ni alteró ningún proyecto existente.

Propuesta revisable: nombre powercool-staging, PostgreSQL 17, región us-east-1, solo datos ficticios, contraseñas generadas fuera del repo, signup público deshabilitado, redirects limitados al preview aprobado. Un proyecto nuevo requiere autorización y cupo gratuito confirmado (o una organización aprobada con cupo). No se debe crear un tercer proyecto facturable suponiendo que es gratis.

Después de autorizarlo: ejecutar la cadena desde cero en staging remoto, sembrar mediante un comando separado que valide explícitamente el ref autorizado y rechace producción; los scripts actuales son deliberadamente solo locales. Configurar variables Vercel únicamente para Preview de integration/sprint-02, sin tocar Production; validar redirects y repetir toda la suite. Nunca publicar service_role, VAPID privados o contraseñas como NEXT_PUBLIC ni en GitHub.

Fuentes consultadas: [desarrollo local](https://supabase.com/docs/guides/local-development/cli/getting-started), [precios y límites](https://supabase.com/pricing).

Protección adicional de previews: next.config.ts rechaza VERCEL_ENV=preview si NEXT_PUBLIC_SUPABASE_URL apunta al hostname productivo conocido. Es una barrera contra herencia accidental, no una detección universal de aliases o túneles. Se probó con regresión unitaria. Si un preview hereda ese destino, su build fallará de forma explícita hasta configurar staging aprobado; no se desactiva la barrera ni se toca Production para hacerlo pasar.
