revoke all on table public.role_permissions from anon;
grant select, insert, update, delete on table public.role_permissions to authenticated;
notify pgrst, 'reload schema';
