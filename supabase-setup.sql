-- BASELINE HISTÓRICO: usar únicamente en base nueva de desarrollo/pruebas.
-- Ejecutar después supabase/proposals/stabilization.sql para completar seguridad.
-- NO ejecutar este setup sobre producción: puede restablecer permisos configurados.
-- Baseline de equipos para instalaciones vacías (no modifica tablas existentes).
CREATE TABLE IF NOT EXISTS public.equipos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), modelo text, marca text,
  ubicacion text, fecha_instalacion date
);
-- Script SQL para configurar las tablas necesarias en Supabase
-- Ejecuta este script en tu panel de Supabase (SQL Editor)

-- Tabla de clientes
CREATE TABLE IF NOT EXISTS clientes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre TEXT NOT NULL,
  email TEXT,
  telefono TEXT,
  direccion TEXT,
  ciudad TEXT,
  latitud DOUBLE PRECISION,
  longitud DOUBLE PRECISION,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW())
);

ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS contacto text;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS rut text;
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'activo'
  CHECK (estado IN ('activo','inactivo','suspendido'));

-- Asegura coordenadas en clientes para mapas sin geocoding en cliente.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT FROM information_schema.columns
    WHERE table_name = 'clientes' AND column_name = 'latitud'
  ) THEN
    ALTER TABLE clientes ADD COLUMN latitud DOUBLE PRECISION;
  END IF;

  IF NOT EXISTS (
    SELECT FROM information_schema.columns
    WHERE table_name = 'clientes' AND column_name = 'longitud'
  ) THEN
    ALTER TABLE clientes ADD COLUMN longitud DOUBLE PRECISION;
  END IF;
END $$;

-- Agregar columna cliente_id a la tabla equipos si no existe
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT FROM information_schema.columns 
    WHERE table_name = 'equipos' AND column_name = 'cliente_id'
  ) THEN
    ALTER TABLE equipos ADD COLUMN cliente_id UUID REFERENCES clientes(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Agregar columnas adicionales a equipos si no existen
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT FROM information_schema.columns 
    WHERE table_name = 'equipos' AND column_name = 'tipo'
  ) THEN
    ALTER TABLE equipos ADD COLUMN tipo TEXT DEFAULT 'split';
  END IF;
  
  IF NOT EXISTS (
    SELECT FROM information_schema.columns 
    WHERE table_name = 'equipos' AND column_name = 'capacidad'
  ) THEN
    ALTER TABLE equipos ADD COLUMN capacidad TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT FROM information_schema.columns 
    WHERE table_name = 'equipos' AND column_name = 'estado_operativo'
  ) THEN
    ALTER TABLE equipos ADD COLUMN estado_operativo TEXT DEFAULT 'operativo'
      CHECK (estado_operativo IN ('operativo', 'atencion', 'mantenimiento', 'critico'));
  END IF;

  IF NOT EXISTS (
    SELECT FROM information_schema.columns 
    WHERE table_name = 'equipos' AND column_name = 'prioridad'
  ) THEN
    ALTER TABLE equipos ADD COLUMN prioridad TEXT DEFAULT 'normal'
      CHECK (prioridad IN ('normal', 'atencion', 'critico'));
  END IF;

  IF NOT EXISTS (
    SELECT FROM information_schema.columns
    WHERE table_name = 'equipos' AND column_name = 'created_at'
  ) THEN
    ALTER TABLE equipos ADD COLUMN created_at TIMESTAMP WITH TIME ZONE
      DEFAULT TIMEZONE('utc', NOW());
  END IF;

  IF NOT EXISTS (
    SELECT FROM information_schema.columns
    WHERE table_name = 'equipos' AND column_name = 'updated_at'
  ) THEN
    ALTER TABLE equipos ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE
      DEFAULT TIMEZONE('utc', NOW());
  END IF;
END $$;

-- Índices para mejorar el rendimiento
CREATE INDEX IF NOT EXISTS idx_equipos_cliente_id ON equipos(cliente_id);
CREATE INDEX IF NOT EXISTS idx_equipos_estado_operativo ON equipos(estado_operativo);
CREATE INDEX IF NOT EXISTS idx_equipos_prioridad ON equipos(prioridad);
CREATE INDEX IF NOT EXISTS idx_clientes_nombre ON clientes(nombre);
CREATE INDEX IF NOT EXISTS idx_clientes_email ON clientes(email);

-- Tabla de perfiles para autenticación y roles
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'visor' CHECK (role IN ('admin', 'owner', 'tecnico', 'visor')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW())
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- Trigger de actualización de timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = TIMEZONE('utc', NOW());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON profiles;
CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_equipos_updated_at ON equipos;
CREATE TRIGGER trg_equipos_updated_at
BEFORE UPDATE ON equipos
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-creación de perfil cuando se registra un usuario nuevo
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Helpers de rol para políticas RLS
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.can_manage_data()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('admin', 'owner', 'tecnico'), false);
$$;

CREATE OR REPLACE FUNCTION public.can_manage_roles()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('admin', 'owner'), false);
$$;

CREATE OR REPLACE FUNCTION public.can_access_module(p_module TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := COALESCE(public.current_user_role(), 'visor');
  v_allowed BOOLEAN;
BEGIN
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

-- Bloquea cambios de role para usuarios no admin, incluso sobre su propio perfil.
CREATE OR REPLACE FUNCTION public.prevent_non_admin_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

-- Habilitar Row Level Security (RLS)
ALTER TABLE clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipos ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable all access for clientes" ON clientes;
DROP POLICY IF EXISTS "clientes_select_authenticated" ON clientes;
DROP POLICY IF EXISTS "clientes_write_staff" ON clientes;
CREATE POLICY "clientes_select_authenticated" ON clientes
  FOR SELECT TO authenticated
  USING (public.can_access_module('clientes'));

CREATE POLICY "clientes_write_staff" ON clientes
  FOR ALL TO authenticated
  USING (public.can_manage_data())
  WITH CHECK (public.can_manage_data());

DROP POLICY IF EXISTS "equipos_select_authenticated" ON equipos;
DROP POLICY IF EXISTS "equipos_write_staff" ON equipos;
CREATE POLICY "equipos_select_authenticated" ON equipos
  FOR SELECT TO authenticated
  USING (public.can_access_module('equipos'));

CREATE POLICY "equipos_write_staff" ON equipos
  FOR ALL TO authenticated
  USING (public.can_manage_data())
  WITH CHECK (public.can_manage_data());

DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON profiles;
DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON profiles;
DROP POLICY IF EXISTS "profiles_insert_own_or_admin" ON profiles;
CREATE POLICY "profiles_select_own_or_admin" ON profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.current_user_role() = 'admin'
    OR (public.current_user_role() = 'owner' AND role <> 'admin')
  );

CREATE POLICY "profiles_update_own_or_admin" ON profiles
  FOR UPDATE TO authenticated
  USING (
    id = auth.uid()
    OR public.current_user_role() = 'admin'
    OR (public.current_user_role() = 'owner' AND role <> 'admin')
  )
  WITH CHECK (
    id = auth.uid()
    OR public.current_user_role() = 'admin'
    OR (public.current_user_role() = 'owner' AND role <> 'admin')
  );

CREATE POLICY "profiles_insert_own_or_admin" ON profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    id = auth.uid()
    OR public.current_user_role() = 'admin'
    OR public.current_user_role() = 'owner'
  );

-- Permisos por modulo para roles no privilegiados.
CREATE TABLE IF NOT EXISTS role_permissions (
  role TEXT NOT NULL CHECK (role IN ('admin', 'owner', 'tecnico', 'visor')),
  module TEXT NOT NULL CHECK (module IN ('dashboard', 'clientes', 'equipos', 'tramites', 'repuestos', 'admin')),
  can_access BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()),
  PRIMARY KEY (role, module)
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role ON role_permissions(role);
CREATE INDEX IF NOT EXISTS idx_role_permissions_module ON role_permissions(module);

DROP TRIGGER IF EXISTS trg_role_permissions_updated_at ON role_permissions;
CREATE TRIGGER trg_role_permissions_updated_at
BEFORE UPDATE ON role_permissions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DO $$
BEGIN
  INSERT INTO public.role_permissions (role, module, can_access)
  VALUES
    ('admin', 'dashboard', true),
    ('admin', 'clientes', true),
    ('admin', 'equipos', true),
    ('admin', 'tramites', true),
    ('admin', 'repuestos', true),
    ('admin', 'admin', true),
    ('owner', 'dashboard', true),
    ('owner', 'clientes', true),
    ('owner', 'equipos', true),
    ('owner', 'tramites', true),
    ('owner', 'repuestos', true),
    ('owner', 'admin', true),
    ('tecnico', 'dashboard', true),
    ('tecnico', 'clientes', false),
    ('tecnico', 'equipos', true),
    ('tecnico', 'tramites', true),
    ('tecnico', 'repuestos', false),
    ('tecnico', 'admin', false),
    ('visor', 'dashboard', true),
    ('visor', 'clientes', false),
    ('visor', 'equipos', true),
    ('visor', 'tramites', false),
    ('visor', 'repuestos', false),
    ('visor', 'admin', false)
  ON CONFLICT (role, module)
  DO UPDATE SET can_access = EXCLUDED.can_access,
                updated_at = TIMEZONE('utc', NOW());
END $$;

ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE role_permissions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE role_permissions TO authenticated;

DROP POLICY IF EXISTS "role_permissions_select_authenticated" ON role_permissions;
DROP POLICY IF EXISTS "role_permissions_write_privileged" ON role_permissions;
CREATE POLICY "role_permissions_select_authenticated" ON role_permissions
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "role_permissions_write_privileged" ON role_permissions
  FOR ALL TO authenticated
  USING (public.can_manage_roles())
  WITH CHECK (public.can_manage_roles());

-- Comentarios informativos
COMMENT ON TABLE clientes IS 'Tabla de clientes para el sistema PowerCool';
COMMENT ON COLUMN equipos.cliente_id IS 'Relación con el cliente propietario del equipo';
COMMENT ON COLUMN equipos.estado_operativo IS 'Estado operativo del equipo: operativo, atencion, mantenimiento o critico';
COMMENT ON COLUMN equipos.prioridad IS 'Prioridad de atención del equipo: normal, atencion o critico';

-- Tabla de trámites (mantenimientos y abonos)
CREATE TABLE IF NOT EXISTS tramites (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('mantenimiento', 'abono')),
  equipo_id UUID REFERENCES equipos(id) ON DELETE CASCADE,
  cliente_id UUID REFERENCES clientes(id) ON DELETE SET NULL,
  descripcion TEXT,
  monto DECIMAL(10, 2),
  fecha_programada DATE,
  estado TEXT DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'en_proceso', 'completado', 'cancelado')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW())
);

-- Agregar columna moneda a la tabla tramites si no existe
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT FROM information_schema.columns 
    WHERE table_name = 'tramites' AND column_name = 'moneda'
  ) THEN
    ALTER TABLE tramites ADD COLUMN moneda TEXT DEFAULT 'USD' CHECK (moneda IN ('USD', 'UYU'));
  END IF;
END $$;

-- Índices para la tabla de trámites
CREATE INDEX IF NOT EXISTS idx_tramites_equipo_id ON tramites(equipo_id);
CREATE INDEX IF NOT EXISTS idx_tramites_cliente_id ON tramites(cliente_id);
CREATE INDEX IF NOT EXISTS idx_tramites_tipo ON tramites(tipo);
CREATE INDEX IF NOT EXISTS idx_tramites_estado ON tramites(estado);
CREATE INDEX IF NOT EXISTS idx_tramites_fecha ON tramites(fecha_programada);

-- Habilitar Row Level Security (RLS) para trámites
ALTER TABLE tramites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable all access for tramites" ON tramites;
DROP POLICY IF EXISTS "tramites_select_authenticated" ON tramites;
DROP POLICY IF EXISTS "tramites_write_staff" ON tramites;
CREATE POLICY "tramites_select_authenticated" ON tramites
  FOR SELECT TO authenticated
  USING (public.can_access_module('tramites'));

CREATE POLICY "tramites_write_staff" ON tramites
  FOR ALL TO authenticated
  USING (public.can_manage_data())
  WITH CHECK (public.can_manage_data());

-- Comentarios para la tabla de trámites
COMMENT ON TABLE tramites IS 'Tabla de trámites (mantenimientos y abonos) para equipos';
COMMENT ON COLUMN tramites.tipo IS 'Tipo de trámite: mantenimiento o abono';
COMMENT ON COLUMN tramites.estado IS 'Estado actual del trámite';
COMMENT ON COLUMN tramites.moneda IS 'Moneda del monto: USD (dólares) o UYU (pesos uruguayos)';

-- Tabla de repuestos
CREATE TABLE IF NOT EXISTS repuestos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo TEXT UNIQUE,
  nombre TEXT NOT NULL,
  descripcion TEXT,
  categoria TEXT,
  unidad TEXT DEFAULT 'unidad',
  stock_actual INTEGER NOT NULL DEFAULT 0 CHECK (stock_actual >= 0),
  stock_minimo INTEGER NOT NULL DEFAULT 0 CHECK (stock_minimo >= 0),
  ubicacion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW())
);

-- Tabla de movimientos de repuestos (constancia)
CREATE TABLE IF NOT EXISTS movimientos_repuestos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  repuesto_id UUID NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('ingreso', 'salida', 'ajuste')),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  motivo TEXT,
  referencia_tipo TEXT DEFAULT 'manual' CHECK (referencia_tipo IN ('manual', 'tramite', 'mantenimiento', 'compra', 'ajuste')),
  referencia_id UUID,
  equipo_id UUID REFERENCES equipos(id) ON DELETE SET NULL,
  cliente_id UUID REFERENCES clientes(id) ON DELETE SET NULL,
  usuario TEXT,
  fecha_movimiento TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW())
);

-- Tabla de auditoría de inventario (kardex extendido)
CREATE TABLE IF NOT EXISTS inventario_auditoria (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  movimiento_id UUID REFERENCES movimientos_repuestos(id) ON DELETE SET NULL,
  repuesto_id UUID NOT NULL REFERENCES repuestos(id) ON DELETE CASCADE,
  accion TEXT NOT NULL CHECK (accion IN ('ingreso', 'salida', 'ajuste')),
  detalle TEXT,
  stock_anterior INTEGER NOT NULL,
  stock_nuevo INTEGER NOT NULL,
  user_id UUID,
  usuario TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW())
);

-- Función transaccional para registrar movimientos de repuestos con validación de stock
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
SET search_path = public
AS $$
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
$$;

-- Índices para repuestos y movimientos
CREATE INDEX IF NOT EXISTS idx_repuestos_nombre ON repuestos(nombre);
CREATE INDEX IF NOT EXISTS idx_repuestos_codigo ON repuestos(codigo);
CREATE INDEX IF NOT EXISTS idx_repuestos_categoria ON repuestos(categoria);
CREATE INDEX IF NOT EXISTS idx_repuestos_activo ON repuestos(activo);

CREATE INDEX IF NOT EXISTS idx_mov_repuestos_repuesto_id ON movimientos_repuestos(repuesto_id);
CREATE INDEX IF NOT EXISTS idx_mov_repuestos_tipo ON movimientos_repuestos(tipo);
CREATE INDEX IF NOT EXISTS idx_mov_repuestos_fecha ON movimientos_repuestos(fecha_movimiento);
CREATE INDEX IF NOT EXISTS idx_mov_repuestos_equipo_id ON movimientos_repuestos(equipo_id);
CREATE INDEX IF NOT EXISTS idx_mov_repuestos_cliente_id ON movimientos_repuestos(cliente_id);
CREATE INDEX IF NOT EXISTS idx_inv_auditoria_repuesto_id ON inventario_auditoria(repuesto_id);
CREATE INDEX IF NOT EXISTS idx_inv_auditoria_movimiento_id ON inventario_auditoria(movimiento_id);
CREATE INDEX IF NOT EXISTS idx_inv_auditoria_fecha ON inventario_auditoria(created_at);

-- Habilitar Row Level Security (RLS) para repuestos y movimientos
ALTER TABLE repuestos ENABLE ROW LEVEL SECURITY;
ALTER TABLE movimientos_repuestos ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventario_auditoria ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable all access for repuestos" ON repuestos;
DROP POLICY IF EXISTS "repuestos_select_authenticated" ON repuestos;
DROP POLICY IF EXISTS "repuestos_write_staff" ON repuestos;
CREATE POLICY "repuestos_select_authenticated" ON repuestos
  FOR SELECT TO authenticated
  USING (public.can_access_module('repuestos'));

CREATE POLICY "repuestos_write_staff" ON repuestos
  FOR ALL TO authenticated
  USING (public.can_manage_data())
  WITH CHECK (public.can_manage_data());

DROP POLICY IF EXISTS "Enable all access for movimientos_repuestos" ON movimientos_repuestos;
DROP POLICY IF EXISTS "movimientos_select_authenticated" ON movimientos_repuestos;
DROP POLICY IF EXISTS "movimientos_write_staff" ON movimientos_repuestos;
CREATE POLICY "movimientos_select_authenticated" ON movimientos_repuestos
  FOR SELECT TO authenticated
  USING (public.can_access_module('repuestos'));

CREATE POLICY "movimientos_write_staff" ON movimientos_repuestos
  FOR ALL TO authenticated
  USING (public.can_manage_data())
  WITH CHECK (public.can_manage_data());

DROP POLICY IF EXISTS "inv_auditoria_select_authenticated" ON inventario_auditoria;
DROP POLICY IF EXISTS "inv_auditoria_write_staff" ON inventario_auditoria;
CREATE POLICY "inv_auditoria_select_authenticated" ON inventario_auditoria
  FOR SELECT TO authenticated
  USING (public.can_access_module('repuestos'));

CREATE POLICY "inv_auditoria_write_staff" ON inventario_auditoria
  FOR ALL TO authenticated
  USING (public.can_manage_data())
  WITH CHECK (public.can_manage_data());

-- Comentarios para repuestos y movimientos
COMMENT ON TABLE repuestos IS 'Inventario de repuestos consumibles y de mantenimiento';
COMMENT ON TABLE movimientos_repuestos IS 'Constancia histórica de ingresos, salidas y ajustes de repuestos';
COMMENT ON COLUMN movimientos_repuestos.referencia_tipo IS 'Origen del movimiento: manual, tramite, mantenimiento, compra o ajuste';
COMMENT ON TABLE inventario_auditoria IS 'Auditoría de movimientos y stock de inventario de repuestos';
COMMENT ON FUNCTION public.registrar_movimiento_repuesto(UUID, TEXT, INTEGER, TEXT, TEXT, UUID, UUID, UUID, TEXT) IS 'Registra movimiento de inventario en forma transaccional y valida stock para salidas';
