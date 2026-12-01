# Checklist de lanzamiento — pendiente de autorización

No hay despliegue ni SQL productivo autorizado. Responsable de integración: Codex. Rama oficial `integration/sprint-03`, derivada de `integration/sprint-02` 486d6b9, incorpora Claude 76e3b3a y backend Sprint 03. No fusionar master automáticamente.

- [ ] Aprobar PR #1, PR #2 y commit exacto integrado; congelar alcance de release.
- [ ] Confirmar dispositivos del propietario y aceptación push física, además de Chrome Windows ya probado.
- [ ] Autorizar entorno remoto de staging y hosting comercial apropiado; verificar cupos/costos antes de crear recursos. Local no permite previews compartidos de Vercel por Internet.
- [ ] Confirmar plan real Supabase, Cron/Net/Vault y mecanismo de respaldo/restauración soportado; ensayar restauración en destino aprobado. Ensayo local no acredita permisos alojados.
- [ ] Aprobar ventana de mantenimiento y responsable de restauración. Respaldo cifrado, hash, prueba de lectura y restauración, acceso restringido, fuera del repositorio y del staging de QA.
- [ ] Ejecutar preflight de solo lectura y revisar drift de esquema/grants/historial; cero incompatibilidades o reparación de negocio aprobada previamente.
- [ ] Deshabilitar registro público en Auth alojado; revisar cuentas autorizadas, roles, URLs de redirección y SMTP/recuperación. No permitir que metadata de signup cree privilegios.
- [ ] Aplicar solo cuatro upgrades en orden indicado en PRODUCTION_RUNBOOK.md. Nunca baseline, setup, reset ni db push sin reconciliación.
- [ ] Variables separadas por entorno y protección de previews. No usar producción en Preview; guard de build lo rechaza. No compartir claves service_role ni VAPID privada.
- [ ] Generar VAPID y secreto dispatch productivos en gestor seguro; configurar variables servidor y Vault sin logs. Verificar `/api/push/config` antes de habilitar UI.
- [ ] Desplegar versión integrada a Vercel, con plan apto para uso empresarial y timeouts comprobados. Mantener PUSH_ENABLED=false hasta verificar backend/migraciones.
- [ ] Habilitar push y job cada cinco minutos mediante acción explícita autorizada. Confirmar job, respuesta HTTP y cola; no marcar recepción por HTTP 201 del proveedor.
- [ ] Verificar Auth, cuatro roles, autoasignación denegada, RLS módulos, inventario concurrente/idempotente, trámites, joins nulos y push privado por dispositivo.
- [ ] Probar recepción con pestaña cerrada, bajas/logout, 404/410, preferencias, vencimiento y revocación del módulo en el entorno autorizado.
- [ ] Guardar evidencia sanitizada y aprobación del propietario. Revisar atraso de cola y errores durante la ventana de observación.
- [ ] Ensayar rollback de aplicación y desactivar cron/worker sin reabrir vulnerabilidades ni borrar auditoría.

Repositorio privado: técnicamente viable con permiso administrador. Revisar plan, colaboradores, CI, Pages, protección de ramas y licencias antes de cambiarlo. Los forks públicos previos e historial ya copiado pueden permanecer públicos: privatizar no revoca secretos. No se modificó visibilidad. [Documentación GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility).
