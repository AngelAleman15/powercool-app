# PowerCool - Sistema de Gestion de Aires Acondicionados

Aplicacion web para la gestion operativa de clientes, equipos, tramites de mantenimiento y control de inventario para PowerCool.

## Estado Actual

- Stack actualizado a Next.js 16 + React 19 + TypeScript.
- Estabilización en curso: seis incidencias de lint del frontend pendientes de integración. Ver `docs/engineering/TEST_REPORT.md`.
- UI unificada en estilo claro para modulos principales.
- Soporte PWA activo (manifest + service worker).

## Funcionalidades Principales

- Dashboard con metricas, actividad reciente, mapa y proximos mantenimientos.
- Gestion de clientes con CRUD y vista detalle.
- Gestion de equipos por cliente.
- Gestion de tramites con estados (pendiente, en_proceso, completado, cancelado).
- Inventario con repuestos y movimientos de stock.
- Notificaciones locales para mantenimientos.

## Stack Tecnologico Real

- Framework: Next.js 16.4.6 (App Router)
- UI: React 19.2.3 + React DOM 19.2.3
- Lenguaje: TypeScript (con soporte de archivos JS heredados)
- Estilos: Tailwind CSS v4
- Graficos: Recharts
- Calendario: react-big-calendar + date-fns
- Base de datos: Supabase (PostgreSQL)
- Hosting: Vercel

## Requisitos

- Node.js 24 recomendado (`.nvmrc`); mínimo 22.18 para el ejecutor de pruebas TypeScript.
- npm 10+

## Variables de Entorno

Crea un archivo `.env.local` con:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

## Desarrollo Local

```bash
git clone https://github.com/AngelAleman15/powercool-app.git
cd powercool-app
npm ci
npm run dev
```

Abre http://localhost:3000.

## Scripts

```bash
npm run dev    # entorno de desarrollo
npm run build  # build de produccion
npm run start  # ejecutar build
npm run lint   # ESLint
```

## Base de Datos

Este proyecto usa Supabase.

Para una base nueva de desarrollo: seguir [Supabase staging](docs/engineering/STAGING.md).
La cadena en `supabase/migrations` y los comandos `staging:start`, `staging:status`
y `staging:seed` preparan un entorno local con cuatro roles y datos ficticios.
Configurar la URL y la clave pública en `.env.local`. Nunca usar `service_role`
ni `sb_secret_` en variables `NEXT_PUBLIC_`.
En producción, `NEXT_PUBLIC_APP_URL` debe coincidir con el dominio autorizado de Auth.

No ejecutar el setup sobre producción: restablece permisos por defecto. La propuesta
SQL requiere revisión, ensayo en staging y autorización humana antes de producción.
Las cuatro migraciones remotas se preservan en `supabase/history` y se reconciliaron
en el baseline local. La aplicación futura se detalla en el [plan de migraciones](docs/engineering/MIGRATION_PLAN.md).
Consultar [auditoría](docs/engineering/AUDIT.md) y [pruebas](docs/engineering/TEST_REPORT.md).

Tablas de negocio principales:

- `clientes`
- `equipos`
- `tramites`
- `repuestos`
- `movimientos_repuestos`

## Seguridad y Produccion

- RLS esta habilitado en la base de datos.
- Auth por magic link esta integrado con perfiles y roles (`admin`, `tecnico`, `visor`).
- La auditoría detectó brechas en permisos por módulo, inserción de perfiles y autorización de la RPC de inventario en producción.
- La corrección SQL está preparada y probada aisladamente; requiere aprobación antes de aplicarse a producción. No se considera cerrada por existir en esta rama.
- Arquitectura privada single-tenant para una única empresa, confirmada en [ADR-001](docs/architecture/ADR-001-single-tenant.md). Sin registro público, organizaciones ni tenants; permisos por roles y módulos aplicados en Supabase mediante RLS.

## Arquitectura (Resumen)

- Frontend: App Router en carpeta `app/`.
- Componentes reutilizables en `components/`.
- Integraciones y hooks de negocio en `lib/`.
- Configuracion PWA en `public/manifest.json` y `public/sw.js`.

## Documentacion Relacionada

- [INSTALAR-PWA.md](./INSTALAR-PWA.md)
- [HTTPS-DEVELOPMENT.md](./HTTPS-DEVELOPMENT.md)
- [DEPLOY-VERCEL.md](./DEPLOY-VERCEL.md)
- [SOLUCION-NOTIFICACIONES.md](./SOLUCION-NOTIFICACIONES.md)
- [VERCEL-TROUBLESHOOTING.md](./VERCEL-TROUBLESHOOTING.md)

## Siguiente Sprint Recomendado

1. Verificar el cierre de registro público y la autorización RLS en el entorno aprobado, según ADR-001.
2. Inventario transaccional unido a tramites (consumo por OT, kardex, auditoria).
3. Auditoria de cambios en entidades criticas.
4. Refactor de pantallas grandes en componentes reutilizables.

## Licencia

MIT
