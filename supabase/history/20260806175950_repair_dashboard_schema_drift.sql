alter table public.equipos add column if not exists created_at timestamp with time zone default timezone('utc', now());
alter table public.equipos add column if not exists updated_at timestamp with time zone default timezone('utc', now());

drop trigger if exists trg_equipos_updated_at on public.equipos;
create trigger trg_equipos_updated_at
before update on public.equipos
for each row execute function public.set_updated_at();

create table if not exists public.role_permissions (
  role text not null check (role in ('admin', 'tecnico', 'visor')),
  module text not null check (module in ('dashboard', 'clientes', 'equipos', 'tramites', 'repuestos', 'admin')),
  can_access boolean not null default false,
  created_at timestamp with time zone default timezone('utc', now()),
  updated_at timestamp with time zone default timezone('utc', now()),
  primary key (role, module)
);

alter table public.role_permissions enable row level security;
grant select, insert, update, delete on public.role_permissions to authenticated;

drop policy if exists "role_permissions_select_authenticated" on public.role_permissions;
create policy "role_permissions_select_authenticated" on public.role_permissions
for select to authenticated using (true);

drop policy if exists "role_permissions_write_admin" on public.role_permissions;
create policy "role_permissions_write_admin" on public.role_permissions
for all to authenticated
using ((select public.current_user_role()) = 'admin')
with check ((select public.current_user_role()) = 'admin');

drop trigger if exists trg_role_permissions_updated_at on public.role_permissions;
create trigger trg_role_permissions_updated_at
before update on public.role_permissions
for each row execute function public.set_updated_at();

insert into public.role_permissions (role, module, can_access)
values
  ('admin', 'dashboard', true), ('admin', 'clientes', true), ('admin', 'equipos', true), ('admin', 'tramites', true), ('admin', 'repuestos', true), ('admin', 'admin', true),
  ('tecnico', 'dashboard', true), ('tecnico', 'clientes', false), ('tecnico', 'equipos', true), ('tecnico', 'tramites', true), ('tecnico', 'repuestos', false), ('tecnico', 'admin', false),
  ('visor', 'dashboard', true), ('visor', 'clientes', false), ('visor', 'equipos', true), ('visor', 'tramites', false), ('visor', 'repuestos', false), ('visor', 'admin', false)
on conflict (role, module) do nothing;
