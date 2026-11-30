# ADR-001 — PowerCool como aplicación interna single-tenant

Estado: **Aceptado**. Fecha: 2026-11-30.
Decisor: propietario de PowerCool. Responsable de documentación e integración: Codex.

## Contexto

El propietario confirmó que PowerCool es una aplicación privada de uso interno para una única empresa. Las auditorías anteriores trataban el alcance multiempresa como una pregunta pendiente y un riesgo condicional. Esa incertidumbre queda resuelta mediante esta decisión.

El comportamiento existente usa una base compartida por el personal autorizado, perfiles con roles y permisos por módulo. No hay selector de organizaciones, membresías de empresas ni identificadores tenant en el modelo de negocio.

## Decisión

- Mantener arquitectura **single-tenant**, con una única empresa por instalación de PowerCool.
- No implementar organizaciones, tenants, membresías ni aislamiento multiempresa. Su ausencia **no es un bloqueo de entrega** ni una vulnerabilidad respecto del alcance aceptado.
- Restringir el acceso a usuarios autorizados, provisionados por un operador o administrador autorizado. No permitir registro público ni creación automática de cuentas mediante enlaces de acceso.
- Mantener permisos granulares por roles y módulos. Los roles existentes son admin, owner, tecnico y visor; owner es un rol interno y no representa una organización o tenant.
- Aplicar autorización efectiva en Supabase mediante RLS y comprobaciones explícitas de rol/módulo en las RPC privilegiadas. La navegación y los botones del frontend no son la frontera de seguridad.
- No permitir autoasignación de roles desde el cliente. Un usuario no elige su rol al activar su acceso ni cambia su propio rol; las operaciones de mantenimiento privilegiadas y la administración de otras cuentas deben estar controladas y respetar la jerarquía de roles.

## Consecuencias para implementación y UX

Los usuarios autorizados pueden compartir datos de la misma empresa según sus permisos. No corresponde añadir tenant_id o filtros de empresa a las tablas. Staging y producción siguen siendo entornos independientes, no tenants del producto.

Claude debe mantener flujos de acceso y activación para cuentas previamente autorizadas, sin pantallas de registro público, creación/cambio de organización ni elección de rol durante el acceso. Ante falta de autorización, presentar denegación o contacto con el administrador; no crear cuentas ni ampliar permisos para completar una pantalla.

El cliente Auth debe solicitar enlaces con shouldCreateUser: false. También debe deshabilitarse el registro en la configuración de Supabase Auth: ocultar un formulario no impide llamadas directas a su API. Staging ya configura enable_signup: false. La configuración de Auth alojado requiere verificación separada; este ADR no afirma haberla cambiado ni autoriza modificaciones productivas.

## Auditorías y entrega

TENANT-01 queda **cerrado por definición de alcance** y se retira como bloqueo de entrega. Esto no cierra las brechas de profiles, inventario, RPC o RLS que todavía no se aplicaron en producción, ni elimina los bloqueos de notificaciones y validación del frontend.

La entrega requiere cuentas autorizadas, rechazo del registro público y pruebas positivas/negativas de permisos. Ningún cambio de producción, despliegue o merge en master queda autorizado por este documento.

## Revisión futura

Un eventual cambio para atender múltiples empresas requeriría una nueva decisión explícita del propietario que sustituya este ADR, diseño de datos y permisos, migraciones y pruebas. No se implementará anticipadamente.
