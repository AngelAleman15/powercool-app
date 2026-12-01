-- HISTÓRICO SPRINT 01: no es el upgrade vigente ni incorpora por sí solo ADR-001.
-- Usar la cadena revisada en supabase/migrations; nunca ejecutar esta propuesta en producción.
-- PROPUESTA LOCAL. No ejecutar en producción sin aprobación y validación en staging.
-- Parte del esquema remoto auditado; transaccional y sin eliminación de datos.
BEGIN;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK (role IN ('admin','owner','tecnico','visor'));
ALTER TABLE public.role_permissions DROP CONSTRAINT IF EXISTS role_permissions_role_check;
ALTER TABLE public.role_permissions ADD CONSTRAINT role_permissions_role_check CHECK (role IN ('admin','owner','tecnico','visor'));
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.can_manage_data()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(public.current_user_role() IN ('admin', 'owner', 'tecnico'), false);
$$;

CREATE OR REPLACE FUNCTION public.can_manage_roles()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(public.current_user_role() IN ('admin', 'owner'), false);
$$;

CREATE OR REPLACE FUNCTION public.can_access_module(p_module TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role TEXT := public.current_user_role();
  v_allowed BOOLEAN;
BEGIN
  IF auth.uid() IS NULL OR v_role IS NULL THEN RETURN false; END IF;
  IF v_role = 'admin' THEN
    RETURN true;
  END IF;

  SELECT rp.can_access
    INTO v_allowed
  FROM public.role_permissions rp
  WHERE rp.role = v_role
    AND rp.module = p_module
  LIMIT 1;

  IF FOUND THEN
    RETURN COALESCE(v_allowed, false);
  END IF;

  IF v_role = 'owner' THEN
    RETURN true;
  ELSIF v_role = 'tecnico' THEN
    RETURN p_module IN ('dashboard', 'equipos', 'tramites');
  END IF;

  RETURN p_module IN ('dashboard', 'equipos');
END;
$$;


CREATE OR REPLACE FUNCTION public.prevent_non_admin_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND NOT public.can_manage_roles() THEN
    RAISE EXCEPTION 'No tienes permisos para cambiar el rol.';
  END IF;

  IF NEW.role = 'admin' AND COALESCE(public.current_user_role(), 'visor') <> 'admin' THEN
    RAISE EXCEPTION 'Solo admin puede asignar el rol admin.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_prevent_role_change ON profiles;
CREATE TRIGGER trg_profiles_prevent_role_change
BEFORE UPDATE ON profiles
FOR EACH ROW
EXECUTE FUNCTION public.prevent_non_admin_role_change();


DROP POLICY IF EXISTS profiles_insert_own_or_admin ON public.profiles;
CREATE POLICY profiles_insert_own_or_admin ON public.profiles FOR INSERT TO authenticated
WITH CHECK ((id = (select auth.uid()) AND role = 'visor') OR public.current_user_role() = 'admin'
  OR (public.current_user_role() = 'owner' AND role <> 'admin'));
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin ON public.profiles FOR SELECT TO authenticated
USING (id = (select auth.uid()) OR public.current_user_role() = 'admin' OR (public.current_user_role() = 'owner' AND role <> 'admin'));
DROP POLICY IF EXISTS profiles_update_own_or_admin ON public.profiles;
CREATE POLICY profiles_update_own_or_admin ON public.profiles FOR UPDATE TO authenticated
USING (id = (select auth.uid()) OR public.current_user_role() = 'admin' OR (public.current_user_role() = 'owner' AND role <> 'admin'))
WITH CHECK (id = (select auth.uid()) OR public.current_user_role() = 'admin' OR (public.current_user_role() = 'owner' AND role <> 'admin'));
DROP POLICY IF EXISTS role_permissions_write_admin ON public.role_permissions;
DROP POLICY IF EXISTS role_permissions_write_privileged ON public.role_permissions;
CREATE POLICY role_permissions_write_privileged ON public.role_permissions FOR ALL TO authenticated
USING (public.current_user_role() = 'admin' OR (public.current_user_role() = 'owner' AND role <> 'admin'))
WITH CHECK (public.current_user_role() = 'admin' OR (public.current_user_role() = 'owner' AND role <> 'admin'));

ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS clientes_select_authenticated ON public.clientes;
CREATE POLICY clientes_select_authenticated ON public.clientes FOR SELECT TO authenticated USING (public.can_access_module('clientes'));
DROP POLICY IF EXISTS clientes_write_staff ON public.clientes;
CREATE POLICY clientes_write_staff ON public.clientes FOR ALL TO authenticated
USING (public.can_manage_data() AND public.can_access_module('clientes'))
WITH CHECK (public.can_manage_data() AND public.can_access_module('clientes'));

ALTER TABLE public.equipos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS equipos_select_authenticated ON public.equipos;
CREATE POLICY equipos_select_authenticated ON public.equipos FOR SELECT TO authenticated USING (public.can_access_module('equipos'));
DROP POLICY IF EXISTS equipos_write_staff ON public.equipos;
CREATE POLICY equipos_write_staff ON public.equipos FOR ALL TO authenticated
USING (public.can_manage_data() AND public.can_access_module('equipos'))
WITH CHECK (public.can_manage_data() AND public.can_access_module('equipos'));

ALTER TABLE public.tramites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tramites_select_authenticated ON public.tramites;
CREATE POLICY tramites_select_authenticated ON public.tramites FOR SELECT TO authenticated USING (public.can_access_module('tramites'));
DROP POLICY IF EXISTS tramites_write_staff ON public.tramites;
CREATE POLICY tramites_write_staff ON public.tramites FOR ALL TO authenticated
USING (public.can_manage_data() AND public.can_access_module('tramites'))
WITH CHECK (public.can_manage_data() AND public.can_access_module('tramites'));

ALTER TABLE public.repuestos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS repuestos_select_authenticated ON public.repuestos;
CREATE POLICY repuestos_select_authenticated ON public.repuestos FOR SELECT TO authenticated USING (public.can_access_module('repuestos'));
DROP POLICY IF EXISTS repuestos_write_staff ON public.repuestos;
CREATE POLICY repuestos_write_staff ON public.repuestos FOR ALL TO authenticated
USING (public.can_manage_data() AND public.can_access_module('repuestos'))
WITH CHECK (public.can_manage_data() AND public.can_access_module('repuestos'));

ALTER TABLE public.movimientos_repuestos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS movimientos_select_authenticated ON public.movimientos_repuestos;
CREATE POLICY movimientos_select_authenticated ON public.movimientos_repuestos FOR SELECT TO authenticated USING (public.can_access_module('repuestos'));
DROP POLICY IF EXISTS movimientos_write_staff ON public.movimientos_repuestos;

ALTER TABLE public.inventario_auditoria ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS inv_auditoria_select_authenticated ON public.inventario_auditoria;
CREATE POLICY inv_auditoria_select_authenticated ON public.inventario_auditoria FOR SELECT TO authenticated USING (public.can_access_module('repuestos'));
DROP POLICY IF EXISTS inv_auditoria_write_staff ON public.inventario_auditoria;

CREATE OR REPLACE FUNCTION public.registrar_movimiento_repuesto(
  p_repuesto_id UUID,
  p_tipo TEXT,
  p_cantidad INTEGER,
  p_motivo TEXT DEFAULT NULL,
  p_referencia_tipo TEXT DEFAULT 'manual',
  p_referencia_id UUID DEFAULT NULL,
  p_equipo_id UUID DEFAULT NULL,
  p_cliente_id UUID DEFAULT NULL,
  p_usuario TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_stock_actual INTEGER;
  v_stock_nuevo INTEGER;
  v_movimiento_id UUID;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_manage_data() OR NOT public.can_access_module('repuestos') THEN
    RAISE EXCEPTION 'No tienes permisos para registrar movimientos.' USING ERRCODE = '42501';
  END IF;
  IF p_cantidad IS NULL OR p_cantidad <= 0 THEN
    RAISE EXCEPTION 'La cantidad debe ser mayor a cero';
  END IF;

  IF p_tipo IS NULL OR p_tipo NOT IN ('ingreso', 'salida', 'ajuste') THEN
    RAISE EXCEPTION 'Tipo de movimiento no valido';
  END IF;

  SELECT stock_actual
    INTO v_stock_actual
  FROM repuestos
  WHERE id = p_repuesto_id AND activo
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
    auth.uid()::text,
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
    auth.uid()::text
  );

  RETURN v_movimiento_id;
END;
$$;


-- Definer intencional: única ruta transaccional de actualización del stock.
REVOKE ALL ON FUNCTION public.registrar_movimiento_repuesto(uuid,text,integer,text,text,uuid,uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_movimiento_repuesto(uuid,text,integer,text,text,uuid,uuid,uuid,text) TO authenticated;
REVOKE ALL ON public.movimientos_repuestos, public.inventario_auditoria FROM anon, authenticated;
GRANT SELECT ON public.movimientos_repuestos, public.inventario_auditoria TO authenticated;
REVOKE UPDATE, DELETE ON public.repuestos FROM authenticated;
GRANT UPDATE (codigo,nombre,descripcion,categoria,unidad,stock_minimo,ubicacion,activo) ON public.repuestos TO authenticated;

-- Registrar también stock inicial; no confiar en usuario suministrado por frontend.
CREATE OR REPLACE FUNCTION public.audit_initial_stock() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE movement uuid;
BEGIN
  IF NEW.stock_actual > 0 THEN
    INSERT INTO public.movimientos_repuestos (repuesto_id,tipo,cantidad,motivo,usuario)
      VALUES (NEW.id,'ingreso',NEW.stock_actual,'Stock inicial',auth.uid()::text) RETURNING id INTO movement;
    INSERT INTO public.inventario_auditoria (movimiento_id,repuesto_id,accion,detalle,stock_anterior,stock_nuevo,user_id,usuario)
      VALUES (movement,NEW.id,'ingreso','Stock inicial',0,NEW.stock_actual,auth.uid(),auth.uid()::text);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_initial_stock ON public.repuestos;
CREATE TRIGGER trg_initial_stock AFTER INSERT ON public.repuestos FOR EACH ROW EXECUTE FUNCTION public.audit_initial_stock();
REVOKE ALL ON FUNCTION public.audit_initial_stock() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user(), public.prevent_non_admin_role_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_role(), public.can_manage_data(), public.can_manage_roles(), public.can_access_module(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_role(), public.can_manage_data(), public.can_manage_roles(), public.can_access_module(text) TO authenticated;
ALTER FUNCTION public.set_updated_at() SET search_path = public, pg_temp;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM authenticated;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;
COMMIT;
