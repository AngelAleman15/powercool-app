# Sprint 02 — resultados y estado vigente

Se trabajó en feature/codex-stabilization. integration/sprint-02 integra el PR de Claude (eb403c8, actualizado desde f16ecca) y el backend, en un worktree separado. No hubo conflictos de merge, cambios en master ni modificaciones a la rama remota de Claude.

## Validación ejecutada

- Supabase CLI 3.4.0 y Docker 29.1.3 instalados localmente; PostgreSQL 17.12.0.002, Auth, PostgREST, Kong y Mailpit reales. Ya no se usa PGlite como prueba de Auth/RLS/concurrencia de este sprint.
- Reset completo desde cero con cuatro migraciones, incluyendo reconciliación local de las cuatro migraciones históricas, y seed ficticio de cuatro roles. Sin datos personales de producción.
- 17 pruebas rápidas pasan; 16 pruebas Supabase real pasan; ocho Chromium de integración pasan (cuatro roles × escritorio/móvil).
- Auth: contraseña, error de contraseña, magic link entregado por SMTP local, verificación del enlace, getUser, rotación de refresh, logout y refresh revocado, JWT con firma inválida y JWT local correctamente firmado pero expirado.
- Permisos: anon, visor, técnico, owner y admin; perfil propio no puede promoverse; owner no administra admin; revocación del módulo afecta al JWT existente; joins relacionados devuelven null sin filtrar clientes.
- Inventario: actor real, stock inicial auditado, historial inmutable, RPC anterior compatible, idempotencia concurrente de ocho solicitudes, conflicto de payload, rollback sin consumir clave, salida con dos conexiones sin sobregiro y bloqueo de técnico sin módulo.
- Trámites: restricciones de tipo/estado/moneda/monto, relación cliente-equipo y carrera con dos conexiones contra transferencia de equipo.
- Recuperación: rollback DDL fallido conserva función y elimina tabla transitoria; pg_dump custom restaurado en una segunda DB desechable local. La primera restauración con rol postgres falló en objetos administrados; se corrigió usando supabase_admin local. El restore alojado aún requiere ensayo con el mecanismo real del proveedor.
- TypeScript y build de integración pasan. Lint de lógica/config/pruebas pasa. Lint completo de integración pasa con la nueva entrega de Claude, sin desactivar reglas. La rama backend sola conserva el frontend base con los seis errores históricos; las correcciones están en PR #2.
- Advisors locales: cinco WARN multiple_permissive_policies de performance; sin avisos de seguridad en la ejecución realizada. La ausencia de avisos no sustituye las pruebas negativas ejecutadas.

## Fallos detectados durante preparación y su resolución

Primer baseline tenía FKs antes de PKs de tablas referenciadas: se reordenó y se reconstruyó exitosamente. Windows/WSL suspendía servicios entre comandos: se mantuvo sesión WSL durante pruebas. Build de integración se intentó mientras npm ci aún ejecutaba: tras completar instalación, compiló. Restore de esquemas administrados requirió el rol local correcto. Estos fallos no se ocultaron ni se tomaron como verificación aprobada.

## Producción y límites

Solo se ejecutaron SELECT de metadatos/historial y conteos agregados de integridad. Cero SQL de modificación, correos reales, compras, recursos remotos nuevos, merges o despliegues productivos. Los P0 de profiles/RPC y la lectura excesiva por módulo siguen abiertos en producción. El preflight de tipos/estados/importes/monedas/vínculos dio cero anomalías, sin copiar filas.

La prueba de correo es real dentro de Mailpit local, no prueba un proveedor SMTP externo. No se verificaron Storage, Realtime, cámara física, push remoto ni todos los CRUD desde navegador. Build usa configuración pública de staging, no certifica variables de Production. El propietario confirmó el alcance interno single-tenant mediante ADR-001; multiempresa no es un bloqueo de entrega.

El cliente confirmó avisos con la app cerrada: las notificaciones actuales no satisfacen el requisito y siguen como bloqueo P1. No se anunció soporte push remoto. Staging remoto gratuito no fue creado; la organización ya muestra dos proyectos activos y hace falta confirmar plan/cupo y autorización.

Los resultados se consolidan en evidence/sprint02-results.json, staging-advisors.json, staging-recovery.json y npm-audit-after-sprint02.json. Los logs detallados con potenciales credenciales permanecen ignorados en .local-tools y test-results.


ADR-001 aceptado: single-tenant confirmado y TENANT-01 cerrado. Cuarta migración local aplicada desde reset y semilla: Auth rechaza registro público; los cuatro roles no pueden cambiarse a sí mismos ni insertar su perfil por API; administración de otras cuentas continúa funcionando. Regresión equivalente añadida a PGlite. Solo se verificó signup en Auth local; configuración de Auth alojado aún no certificada.
