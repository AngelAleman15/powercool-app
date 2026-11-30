-- LOCAL/STAGING BASELINE ONLY. No personal data.
-- Original four migrations archived under supabase/history/.
BEGIN;
CREATE TABLE public."clientes" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "nombre" text NOT NULL,
  "email" text,
  "telefono" text,
  "direccion" text,
  "ciudad" text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "updated_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "latitud" double precision,
  "longitud" double precision,
  "contacto" text,
  "rut" text,
  "estado" text DEFAULT 'activo'::text NOT NULL
);
CREATE TABLE public."equipos" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "modelo" text,
  "marca" text,
  "ubicacion" text,
  "fecha_instalacion" date,
  "cliente_id" uuid,
  "tipo" text DEFAULT 'split'::text,
  "capacidad" text,
  "estado_operativo" text DEFAULT 'operativo'::text,
  "prioridad" text DEFAULT 'normal'::text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "updated_at" timestamp with time zone DEFAULT timezone('utc'::text, now())
);
CREATE TABLE public."inventario_auditoria" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "movimiento_id" uuid,
  "repuesto_id" uuid NOT NULL,
  "accion" text NOT NULL,
  "detalle" text,
  "stock_anterior" integer NOT NULL,
  "stock_nuevo" integer NOT NULL,
  "user_id" uuid,
  "usuario" text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now())
);
CREATE TABLE public."movimientos_repuestos" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "repuesto_id" uuid NOT NULL,
  "tipo" text NOT NULL,
  "cantidad" integer NOT NULL,
  "motivo" text,
  "referencia_tipo" text DEFAULT 'manual'::text,
  "referencia_id" uuid,
  "equipo_id" uuid,
  "cliente_id" uuid,
  "usuario" text,
  "fecha_movimiento" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now())
);
CREATE TABLE public."profiles" (
  "id" uuid NOT NULL,
  "email" text,
  "full_name" text,
  "role" text DEFAULT 'visor'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "updated_at" timestamp with time zone DEFAULT timezone('utc'::text, now())
);
CREATE TABLE public."repuestos" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "codigo" text,
  "nombre" text NOT NULL,
  "descripcion" text,
  "categoria" text,
  "unidad" text DEFAULT 'unidad'::text,
  "stock_actual" integer DEFAULT 0 NOT NULL,
  "stock_minimo" integer DEFAULT 0 NOT NULL,
  "ubicacion" text,
  "activo" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "updated_at" timestamp with time zone DEFAULT timezone('utc'::text, now())
);
CREATE TABLE public."role_permissions" (
  "role" text NOT NULL,
  "module" text NOT NULL,
  "can_access" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "updated_at" timestamp with time zone DEFAULT timezone('utc'::text, now())
);
CREATE TABLE public."tramites" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "tipo" text NOT NULL,
  "equipo_id" uuid,
  "cliente_id" uuid,
  "descripcion" text,
  "monto" numeric(10,2),
  "fecha_programada" date,
  "estado" text DEFAULT 'pendiente'::text,
  "created_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "updated_at" timestamp with time zone DEFAULT timezone('utc'::text, now()),
  "moneda" text DEFAULT 'USD'::text
);
ALTER TABLE public."clientes" ADD CONSTRAINT "clientes_estado_check" CHECK ((estado = ANY (ARRAY['activo'::text, 'inactivo'::text, 'suspendido'::text])));
ALTER TABLE public."clientes" ADD CONSTRAINT "clientes_pkey" PRIMARY KEY (id);
ALTER TABLE public."equipos" ADD CONSTRAINT "equipos_estado_operativo_check" CHECK ((estado_operativo = ANY (ARRAY['operativo'::text, 'atencion'::text, 'mantenimiento'::text, 'critico'::text])));
ALTER TABLE public."equipos" ADD CONSTRAINT "equipos_pkey" PRIMARY KEY (id);
ALTER TABLE public."equipos" ADD CONSTRAINT "equipos_prioridad_check" CHECK ((prioridad = ANY (ARRAY['normal'::text, 'atencion'::text, 'critico'::text])));
ALTER TABLE public."inventario_auditoria" ADD CONSTRAINT "inventario_auditoria_accion_check" CHECK ((accion = ANY (ARRAY['ingreso'::text, 'salida'::text, 'ajuste'::text])));
ALTER TABLE public."inventario_auditoria" ADD CONSTRAINT "inventario_auditoria_pkey" PRIMARY KEY (id);
ALTER TABLE public."movimientos_repuestos" ADD CONSTRAINT "movimientos_repuestos_cantidad_check" CHECK ((cantidad > 0));
ALTER TABLE public."movimientos_repuestos" ADD CONSTRAINT "movimientos_repuestos_pkey" PRIMARY KEY (id);
ALTER TABLE public."movimientos_repuestos" ADD CONSTRAINT "movimientos_repuestos_referencia_tipo_check" CHECK ((referencia_tipo = ANY (ARRAY['manual'::text, 'tramite'::text, 'mantenimiento'::text, 'compra'::text, 'ajuste'::text])));
ALTER TABLE public."movimientos_repuestos" ADD CONSTRAINT "movimientos_repuestos_tipo_check" CHECK ((tipo = ANY (ARRAY['ingreso'::text, 'salida'::text, 'ajuste'::text])));
ALTER TABLE public."profiles" ADD CONSTRAINT "profiles_pkey" PRIMARY KEY (id);
ALTER TABLE public."profiles" ADD CONSTRAINT "profiles_role_check" CHECK ((role = ANY (ARRAY['admin'::text, 'tecnico'::text, 'visor'::text])));
ALTER TABLE public."repuestos" ADD CONSTRAINT "repuestos_codigo_key" UNIQUE (codigo);
ALTER TABLE public."repuestos" ADD CONSTRAINT "repuestos_pkey" PRIMARY KEY (id);
ALTER TABLE public."repuestos" ADD CONSTRAINT "repuestos_stock_actual_check" CHECK ((stock_actual >= 0));
ALTER TABLE public."repuestos" ADD CONSTRAINT "repuestos_stock_minimo_check" CHECK ((stock_minimo >= 0));
ALTER TABLE public."role_permissions" ADD CONSTRAINT "role_permissions_module_check" CHECK ((module = ANY (ARRAY['dashboard'::text, 'clientes'::text, 'equipos'::text, 'tramites'::text, 'repuestos'::text, 'admin'::text])));
ALTER TABLE public."role_permissions" ADD CONSTRAINT "role_permissions_pkey" PRIMARY KEY (role, module);
ALTER TABLE public."role_permissions" ADD CONSTRAINT "role_permissions_role_check" CHECK ((role = ANY (ARRAY['admin'::text, 'tecnico'::text, 'visor'::text])));
ALTER TABLE public."tramites" ADD CONSTRAINT "tramites_estado_check" CHECK ((estado = ANY (ARRAY['pendiente'::text, 'en_proceso'::text, 'completado'::text, 'cancelado'::text])));
ALTER TABLE public."tramites" ADD CONSTRAINT "tramites_moneda_check" CHECK ((moneda = ANY (ARRAY['USD'::text, 'UYU'::text])));
ALTER TABLE public."tramites" ADD CONSTRAINT "tramites_pkey" PRIMARY KEY (id);
ALTER TABLE public."tramites" ADD CONSTRAINT "tramites_tipo_check" CHECK ((tipo = ANY (ARRAY['mantenimiento'::text, 'abono'::text])));
ALTER TABLE public."equipos" ADD CONSTRAINT "equipos_cliente_id_fkey" FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL;
ALTER TABLE public."inventario_auditoria" ADD CONSTRAINT "inventario_auditoria_movimiento_id_fkey" FOREIGN KEY (movimiento_id) REFERENCES movimientos_repuestos(id) ON DELETE SET NULL;
ALTER TABLE public."inventario_auditoria" ADD CONSTRAINT "inventario_auditoria_repuesto_id_fkey" FOREIGN KEY (repuesto_id) REFERENCES repuestos(id) ON DELETE CASCADE;
ALTER TABLE public."movimientos_repuestos" ADD CONSTRAINT "movimientos_repuestos_cliente_id_fkey" FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL;
ALTER TABLE public."movimientos_repuestos" ADD CONSTRAINT "movimientos_repuestos_equipo_id_fkey" FOREIGN KEY (equipo_id) REFERENCES equipos(id) ON DELETE SET NULL;
ALTER TABLE public."movimientos_repuestos" ADD CONSTRAINT "movimientos_repuestos_repuesto_id_fkey" FOREIGN KEY (repuesto_id) REFERENCES repuestos(id) ON DELETE CASCADE;
ALTER TABLE public."profiles" ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."tramites" ADD CONSTRAINT "tramites_cliente_id_fkey" FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE SET NULL;
ALTER TABLE public."tramites" ADD CONSTRAINT "tramites_equipo_id_fkey" FOREIGN KEY (equipo_id) REFERENCES equipos(id) ON DELETE CASCADE;
CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = TIMEZONE('utc', NOW());
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    'visor'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.prevent_non_admin_role_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND public.current_user_role() <> 'admin' THEN
    RAISE EXCEPTION 'No tienes permisos para cambiar el rol.';
  END IF;

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.current_user_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$function$
;
CREATE OR REPLACE FUNCTION public.can_manage_data()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(public.current_user_role() IN ('admin', 'tecnico'), false);
$function$
;
CREATE OR REPLACE FUNCTION public.registrar_movimiento_repuesto(p_repuesto_id uuid, p_tipo text, p_cantidad integer, p_motivo text DEFAULT NULL::text, p_referencia_tipo text DEFAULT 'manual'::text, p_referencia_id uuid DEFAULT NULL::uuid, p_equipo_id uuid DEFAULT NULL::uuid, p_cliente_id uuid DEFAULT NULL::uuid, p_usuario text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_stock_actual INTEGER;
  v_stock_nuevo INTEGER;
  v_movimiento_id UUID;
BEGIN
  IF p_cantidad IS NULL OR p_cantidad <= 0 THEN
    RAISE EXCEPTION 'La cantidad debe ser mayor a cero';
  END IF;

  IF p_tipo NOT IN ('ingreso', 'salida', 'ajuste') THEN
    RAISE EXCEPTION 'Tipo de movimiento no valido';
  END IF;

  SELECT stock_actual
    INTO v_stock_actual
  FROM repuestos
  WHERE id = p_repuesto_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Repuesto no encontrado';
  END IF;

  IF p_tipo = 'ingreso' THEN
    v_stock_nuevo := v_stock_actual + p_cantidad;
  ELSIF p_tipo = 'salida' THEN
    IF v_stock_actual < p_cantidad THEN
      RAISE EXCEPTION 'Stock insuficiente para salida. Disponible: %', v_stock_actual;
    END IF;
    v_stock_nuevo := v_stock_actual - p_cantidad;
  ELSE
    -- En ajuste se interpreta cantidad como ajuste positivo.
    v_stock_nuevo := v_stock_actual + p_cantidad;
  END IF;

  UPDATE repuestos
  SET stock_actual = v_stock_nuevo,
      updated_at = TIMEZONE('utc', NOW())
  WHERE id = p_repuesto_id;

  INSERT INTO movimientos_repuestos (
    repuesto_id,
    tipo,
    cantidad,
    motivo,
    referencia_tipo,
    referencia_id,
    equipo_id,
    cliente_id,
    usuario,
    fecha_movimiento
  )
  VALUES (
    p_repuesto_id,
    p_tipo,
    p_cantidad,
    p_motivo,
    COALESCE(p_referencia_tipo, 'manual'),
    p_referencia_id,
    p_equipo_id,
    p_cliente_id,
    COALESCE(p_usuario, current_setting('request.jwt.claim.email', true), 'Sistema'),
    TIMEZONE('utc', NOW())
  )
  RETURNING id INTO v_movimiento_id;

  INSERT INTO inventario_auditoria (
    movimiento_id,
    repuesto_id,
    accion,
    detalle,
    stock_anterior,
    stock_nuevo,
    user_id,
    usuario
  )
  VALUES (
    v_movimiento_id,
    p_repuesto_id,
    p_tipo,
    COALESCE(p_motivo, 'Movimiento inventario'),
    v_stock_actual,
    v_stock_nuevo,
    auth.uid(),
    COALESCE(p_usuario, current_setting('request.jwt.claim.email', true), 'Sistema')
  );

  RETURN v_movimiento_id;
END;
$function$
;
CREATE INDEX idx_equipos_cliente_id ON public.equipos USING btree (cliente_id);
CREATE INDEX idx_clientes_nombre ON public.clientes USING btree (nombre);
CREATE INDEX idx_clientes_email ON public.clientes USING btree (email);
CREATE INDEX idx_tramites_equipo_id ON public.tramites USING btree (equipo_id);
CREATE INDEX idx_tramites_cliente_id ON public.tramites USING btree (cliente_id);
CREATE INDEX idx_tramites_tipo ON public.tramites USING btree (tipo);
CREATE INDEX idx_tramites_estado ON public.tramites USING btree (estado);
CREATE INDEX idx_tramites_fecha ON public.tramites USING btree (fecha_programada);
CREATE INDEX idx_profiles_role ON public.profiles USING btree (role);
CREATE INDEX idx_profiles_email ON public.profiles USING btree (email);
CREATE INDEX idx_equipos_estado_operativo ON public.equipos USING btree (estado_operativo);
CREATE INDEX idx_equipos_prioridad ON public.equipos USING btree (prioridad);
CREATE INDEX idx_inv_auditoria_repuesto_id ON public.inventario_auditoria USING btree (repuesto_id);
CREATE INDEX idx_inv_auditoria_movimiento_id ON public.inventario_auditoria USING btree (movimiento_id);
CREATE INDEX idx_inv_auditoria_fecha ON public.inventario_auditoria USING btree (created_at);
CREATE INDEX idx_repuestos_nombre ON public.repuestos USING btree (nombre);
CREATE INDEX idx_repuestos_codigo ON public.repuestos USING btree (codigo);
CREATE INDEX idx_repuestos_categoria ON public.repuestos USING btree (categoria);
CREATE INDEX idx_repuestos_activo ON public.repuestos USING btree (activo);
CREATE INDEX idx_mov_repuestos_repuesto_id ON public.movimientos_repuestos USING btree (repuesto_id);
CREATE INDEX idx_mov_repuestos_tipo ON public.movimientos_repuestos USING btree (tipo);
CREATE INDEX idx_mov_repuestos_fecha ON public.movimientos_repuestos USING btree (fecha_movimiento);
CREATE INDEX idx_mov_repuestos_equipo_id ON public.movimientos_repuestos USING btree (equipo_id);
CREATE INDEX idx_mov_repuestos_cliente_id ON public.movimientos_repuestos USING btree (cliente_id);
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE TRIGGER trg_profiles_prevent_role_change BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION prevent_non_admin_role_change();
CREATE TRIGGER trg_equipos_updated_at BEFORE UPDATE ON public.equipos FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_role_permissions_updated_at BEFORE UPDATE ON public.role_permissions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE public."clientes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."equipos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."inventario_auditoria" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."movimientos_repuestos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."repuestos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."role_permissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tramites" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "clientes_select_authenticated" ON public."clientes" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "clientes_write_staff" ON public."clientes" AS PERMISSIVE FOR ALL TO "authenticated" USING (can_manage_data()) WITH CHECK (can_manage_data());
CREATE POLICY "equipos_select_authenticated" ON public."equipos" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "equipos_write_staff" ON public."equipos" AS PERMISSIVE FOR ALL TO "authenticated" USING (can_manage_data()) WITH CHECK (can_manage_data());
CREATE POLICY "profiles_select_own_or_admin" ON public."profiles" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((id = auth.uid()) OR (current_user_role() = 'admin'::text)));
CREATE POLICY "profiles_update_own_or_admin" ON public."profiles" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (((id = auth.uid()) OR (current_user_role() = 'admin'::text))) WITH CHECK (((id = auth.uid()) OR (current_user_role() = 'admin'::text)));
CREATE POLICY "profiles_insert_own_or_admin" ON public."profiles" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((id = auth.uid()) OR (current_user_role() = 'admin'::text)));
CREATE POLICY "tramites_select_authenticated" ON public."tramites" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "tramites_write_staff" ON public."tramites" AS PERMISSIVE FOR ALL TO "authenticated" USING (can_manage_data()) WITH CHECK (can_manage_data());
CREATE POLICY "repuestos_select_authenticated" ON public."repuestos" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "repuestos_write_staff" ON public."repuestos" AS PERMISSIVE FOR ALL TO "authenticated" USING (can_manage_data()) WITH CHECK (can_manage_data());
CREATE POLICY "movimientos_select_authenticated" ON public."movimientos_repuestos" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "movimientos_write_staff" ON public."movimientos_repuestos" AS PERMISSIVE FOR ALL TO "authenticated" USING (can_manage_data()) WITH CHECK (can_manage_data());
CREATE POLICY "inv_auditoria_select_authenticated" ON public."inventario_auditoria" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "inv_auditoria_write_staff" ON public."inventario_auditoria" AS PERMISSIVE FOR ALL TO "authenticated" USING (can_manage_data()) WITH CHECK (can_manage_data());
CREATE POLICY "role_permissions_select_authenticated" ON public."role_permissions" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "role_permissions_write_admin" ON public."role_permissions" AS PERMISSIVE FOR ALL TO "authenticated" USING ((( SELECT current_user_role() AS current_user_role) = 'admin'::text)) WITH CHECK ((( SELECT current_user_role() AS current_user_role) = 'admin'::text));
GRANT INSERT ON public."clientes" TO "authenticated";
GRANT SELECT ON public."clientes" TO "authenticated";
GRANT UPDATE ON public."clientes" TO "authenticated";
GRANT DELETE ON public."clientes" TO "authenticated";
GRANT TRUNCATE ON public."clientes" TO "authenticated";
GRANT REFERENCES ON public."clientes" TO "authenticated";
GRANT TRIGGER ON public."clientes" TO "authenticated";
GRANT INSERT ON public."clientes" TO "service_role";
GRANT SELECT ON public."clientes" TO "service_role";
GRANT UPDATE ON public."clientes" TO "service_role";
GRANT DELETE ON public."clientes" TO "service_role";
GRANT TRUNCATE ON public."clientes" TO "service_role";
GRANT REFERENCES ON public."clientes" TO "service_role";
GRANT TRIGGER ON public."clientes" TO "service_role";
GRANT INSERT ON public."tramites" TO "authenticated";
GRANT SELECT ON public."tramites" TO "authenticated";
GRANT UPDATE ON public."tramites" TO "authenticated";
GRANT DELETE ON public."tramites" TO "authenticated";
GRANT TRUNCATE ON public."tramites" TO "authenticated";
GRANT REFERENCES ON public."tramites" TO "authenticated";
GRANT TRIGGER ON public."tramites" TO "authenticated";
GRANT INSERT ON public."tramites" TO "service_role";
GRANT SELECT ON public."tramites" TO "service_role";
GRANT UPDATE ON public."tramites" TO "service_role";
GRANT DELETE ON public."tramites" TO "service_role";
GRANT TRUNCATE ON public."tramites" TO "service_role";
GRANT REFERENCES ON public."tramites" TO "service_role";
GRANT TRIGGER ON public."tramites" TO "service_role";
GRANT INSERT ON public."profiles" TO "authenticated";
GRANT SELECT ON public."profiles" TO "authenticated";
GRANT UPDATE ON public."profiles" TO "authenticated";
GRANT DELETE ON public."profiles" TO "authenticated";
GRANT TRUNCATE ON public."profiles" TO "authenticated";
GRANT REFERENCES ON public."profiles" TO "authenticated";
GRANT TRIGGER ON public."profiles" TO "authenticated";
GRANT INSERT ON public."profiles" TO "service_role";
GRANT SELECT ON public."profiles" TO "service_role";
GRANT UPDATE ON public."profiles" TO "service_role";
GRANT DELETE ON public."profiles" TO "service_role";
GRANT TRUNCATE ON public."profiles" TO "service_role";
GRANT REFERENCES ON public."profiles" TO "service_role";
GRANT TRIGGER ON public."profiles" TO "service_role";
GRANT INSERT ON public."equipos" TO "authenticated";
GRANT SELECT ON public."equipos" TO "authenticated";
GRANT UPDATE ON public."equipos" TO "authenticated";
GRANT DELETE ON public."equipos" TO "authenticated";
GRANT TRUNCATE ON public."equipos" TO "authenticated";
GRANT REFERENCES ON public."equipos" TO "authenticated";
GRANT TRIGGER ON public."equipos" TO "authenticated";
GRANT INSERT ON public."equipos" TO "service_role";
GRANT SELECT ON public."equipos" TO "service_role";
GRANT UPDATE ON public."equipos" TO "service_role";
GRANT DELETE ON public."equipos" TO "service_role";
GRANT TRUNCATE ON public."equipos" TO "service_role";
GRANT REFERENCES ON public."equipos" TO "service_role";
GRANT TRIGGER ON public."equipos" TO "service_role";
GRANT INSERT ON public."inventario_auditoria" TO "authenticated";
GRANT SELECT ON public."inventario_auditoria" TO "authenticated";
GRANT UPDATE ON public."inventario_auditoria" TO "authenticated";
GRANT DELETE ON public."inventario_auditoria" TO "authenticated";
GRANT TRUNCATE ON public."inventario_auditoria" TO "authenticated";
GRANT REFERENCES ON public."inventario_auditoria" TO "authenticated";
GRANT TRIGGER ON public."inventario_auditoria" TO "authenticated";
GRANT INSERT ON public."inventario_auditoria" TO "service_role";
GRANT SELECT ON public."inventario_auditoria" TO "service_role";
GRANT UPDATE ON public."inventario_auditoria" TO "service_role";
GRANT DELETE ON public."inventario_auditoria" TO "service_role";
GRANT TRUNCATE ON public."inventario_auditoria" TO "service_role";
GRANT REFERENCES ON public."inventario_auditoria" TO "service_role";
GRANT TRIGGER ON public."inventario_auditoria" TO "service_role";
GRANT INSERT ON public."repuestos" TO "authenticated";
GRANT SELECT ON public."repuestos" TO "authenticated";
GRANT UPDATE ON public."repuestos" TO "authenticated";
GRANT DELETE ON public."repuestos" TO "authenticated";
GRANT TRUNCATE ON public."repuestos" TO "authenticated";
GRANT REFERENCES ON public."repuestos" TO "authenticated";
GRANT TRIGGER ON public."repuestos" TO "authenticated";
GRANT INSERT ON public."repuestos" TO "service_role";
GRANT SELECT ON public."repuestos" TO "service_role";
GRANT UPDATE ON public."repuestos" TO "service_role";
GRANT DELETE ON public."repuestos" TO "service_role";
GRANT TRUNCATE ON public."repuestos" TO "service_role";
GRANT REFERENCES ON public."repuestos" TO "service_role";
GRANT TRIGGER ON public."repuestos" TO "service_role";
GRANT INSERT ON public."role_permissions" TO "authenticated";
GRANT SELECT ON public."role_permissions" TO "authenticated";
GRANT UPDATE ON public."role_permissions" TO "authenticated";
GRANT DELETE ON public."role_permissions" TO "authenticated";
GRANT TRUNCATE ON public."role_permissions" TO "authenticated";
GRANT REFERENCES ON public."role_permissions" TO "authenticated";
GRANT TRIGGER ON public."role_permissions" TO "authenticated";
GRANT INSERT ON public."role_permissions" TO "service_role";
GRANT SELECT ON public."role_permissions" TO "service_role";
GRANT UPDATE ON public."role_permissions" TO "service_role";
GRANT DELETE ON public."role_permissions" TO "service_role";
GRANT TRUNCATE ON public."role_permissions" TO "service_role";
GRANT REFERENCES ON public."role_permissions" TO "service_role";
GRANT TRIGGER ON public."role_permissions" TO "service_role";
GRANT INSERT ON public."movimientos_repuestos" TO "authenticated";
GRANT SELECT ON public."movimientos_repuestos" TO "authenticated";
GRANT UPDATE ON public."movimientos_repuestos" TO "authenticated";
GRANT DELETE ON public."movimientos_repuestos" TO "authenticated";
GRANT TRUNCATE ON public."movimientos_repuestos" TO "authenticated";
GRANT REFERENCES ON public."movimientos_repuestos" TO "authenticated";
GRANT TRIGGER ON public."movimientos_repuestos" TO "authenticated";
GRANT INSERT ON public."movimientos_repuestos" TO "service_role";
GRANT SELECT ON public."movimientos_repuestos" TO "service_role";
GRANT UPDATE ON public."movimientos_repuestos" TO "service_role";
GRANT DELETE ON public."movimientos_repuestos" TO "service_role";
GRANT TRUNCATE ON public."movimientos_repuestos" TO "service_role";
GRANT REFERENCES ON public."movimientos_repuestos" TO "service_role";
GRANT TRIGGER ON public."movimientos_repuestos" TO "service_role";

-- Reconcile the four already-deployed migrations, preserved verbatim in history/.
-- 20260806175950_repair_dashboard_schema_drift.sql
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

-- 20260806180148_secure_role_permissions_grants.sql
revoke all on table public.role_permissions from anon;
grant select, insert, update, delete on table public.role_permissions to authenticated;
notify pgrst, 'reload schema';

-- 20260808230250_add_client_management_fields.sql
alter table public.clientes add column if not exists contacto text, add column if not exists rut text, add column if not exists estado text not null default 'activo'; alter table public.clientes drop constraint if exists clientes_estado_check; alter table public.clientes add constraint clientes_estado_check check (estado in ('activo', 'inactivo', 'suspendido'));

-- 20260812154906_secure_production_data_access.sql
revoke all on table public.clientes, public.equipos, public.tramites, public.repuestos, public.movimientos_repuestos, public.inventario_auditoria, public.profiles, public.role_permissions from anon;
revoke execute on function public.current_user_role() from public, anon;
revoke execute on function public.can_manage_data() from public, anon;
revoke execute on function public.registrar_movimiento_repuesto(uuid, text, integer, text, text, uuid, uuid, uuid, text) from public, anon;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.can_manage_data() to authenticated;
grant execute on function public.registrar_movimiento_repuesto(uuid, text, integer, text, text, uuid, uuid, uuid, text) to authenticated;

COMMIT;
