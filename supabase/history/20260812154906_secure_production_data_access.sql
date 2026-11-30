revoke all on table public.clientes, public.equipos, public.tramites, public.repuestos, public.movimientos_repuestos, public.inventario_auditoria, public.profiles, public.role_permissions from anon;
revoke execute on function public.current_user_role() from public, anon;
revoke execute on function public.can_manage_data() from public, anon;
revoke execute on function public.registrar_movimiento_repuesto(uuid, text, integer, text, text, uuid, uuid, uuid, text) from public, anon;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.can_manage_data() to authenticated;
grant execute on function public.registrar_movimiento_repuesto(uuid, text, integer, text, text, uuid, uuid, uuid, text) to authenticated;
