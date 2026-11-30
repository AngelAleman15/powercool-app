BEGIN;
-- Trusted maintenance is determined by the database role, never JWT user metadata.
ALTER FUNCTION public.prevent_non_admin_role_change() SECURITY INVOKER;
CREATE OR REPLACE FUNCTION public.prevent_non_admin_role_change() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF current_user IN ('postgres','service_role') THEN RETURN NEW; END IF;
  IF NEW.role IS DISTINCT FROM OLD.role AND NOT public.can_manage_roles() THEN
    RAISE EXCEPTION 'No tienes permisos para cambiar el rol.' USING ERRCODE='42501';
  END IF;
  IF NEW.role = 'admin' AND COALESCE(public.current_user_role(),'visor') <> 'admin' THEN
    RAISE EXCEPTION 'Solo admin puede asignar el rol admin.' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
ALTER FUNCTION public.registrar_movimiento_repuesto(uuid,text,integer,text,text,uuid,uuid,uuid,text) SET SCHEMA private;
ALTER FUNCTION private.registrar_movimiento_repuesto(uuid,text,integer,text,text,uuid,uuid,uuid,text) RENAME TO registrar_movimiento_repuesto_core;
REVOKE ALL ON FUNCTION private.registrar_movimiento_repuesto_core(uuid,text,integer,text,text,uuid,uuid,uuid,text) FROM PUBLIC, anon, authenticated;
CREATE TABLE private.inventory_requests (
  user_id uuid NOT NULL REFERENCES auth.users(id), request_id uuid NOT NULL,
  payload jsonb NOT NULL, movement_id uuid REFERENCES public.movimientos_repuestos(id),
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,request_id)
);
ALTER TABLE private.inventory_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.inventory_requests FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.registrar_movimiento_repuesto(
 p_repuesto_id uuid, p_tipo text, p_cantidad integer, p_motivo text DEFAULT NULL,
 p_referencia_tipo text DEFAULT 'manual', p_referencia_id uuid DEFAULT NULL,
 p_equipo_id uuid DEFAULT NULL, p_cliente_id uuid DEFAULT NULL, p_usuario text DEFAULT NULL,
 p_idempotency_key uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE request_payload jsonb; prior private.inventory_requests%ROWTYPE; result uuid; related_client uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.can_manage_data() OR NOT public.can_access_module('repuestos') THEN
   RAISE EXCEPTION 'No tienes permisos para registrar movimientos.' USING ERRCODE='42501';
 END IF;
 IF p_equipo_id IS NOT NULL THEN
   SELECT cliente_id INTO related_client FROM public.equipos WHERE id=p_equipo_id FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Equipo no encontrado' USING ERRCODE='23503'; END IF;
   IF p_cliente_id IS NOT NULL AND p_cliente_id IS DISTINCT FROM related_client THEN
     RAISE EXCEPTION 'El equipo no pertenece al cliente indicado' USING ERRCODE='23514';
   END IF;
 END IF;
 IF p_referencia_tipo IN ('tramite','mantenimiento') THEN
   IF NOT public.can_access_module('tramites') THEN RAISE EXCEPTION 'Sin acceso al trámite' USING ERRCODE='42501'; END IF;
   IF p_referencia_id IS NULL OR NOT EXISTS (
     SELECT 1 FROM public.tramites t WHERE t.id=p_referencia_id
       AND (p_equipo_id IS NULL OR t.equipo_id=p_equipo_id)
       AND (p_cliente_id IS NULL OR t.cliente_id=p_cliente_id)
   ) THEN RAISE EXCEPTION 'Referencia de trámite inválida' USING ERRCODE='23514'; END IF;
 END IF;
 request_payload=jsonb_build_array(p_repuesto_id,p_tipo,p_cantidad,p_motivo,COALESCE(p_referencia_tipo,'manual'),p_referencia_id,p_equipo_id,p_cliente_id);
 IF p_idempotency_key IS NOT NULL THEN
   INSERT INTO private.inventory_requests(user_id,request_id,payload) VALUES(auth.uid(),p_idempotency_key,request_payload) ON CONFLICT DO NOTHING;
   SELECT * INTO prior FROM private.inventory_requests WHERE user_id=auth.uid() AND request_id=p_idempotency_key FOR UPDATE;
   IF prior.payload IS DISTINCT FROM request_payload THEN RAISE EXCEPTION 'La clave de idempotencia ya corresponde a otro movimiento' USING ERRCODE='23505'; END IF;
   IF prior.movement_id IS NOT NULL THEN RETURN prior.movement_id; END IF;
 END IF;
 result=private.registrar_movimiento_repuesto_core(p_repuesto_id,p_tipo,p_cantidad,p_motivo,p_referencia_tipo,p_referencia_id,p_equipo_id,p_cliente_id,NULL);
 IF p_idempotency_key IS NOT NULL THEN UPDATE private.inventory_requests SET movement_id=result WHERE user_id=auth.uid() AND request_id=p_idempotency_key; END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.registrar_movimiento_repuesto(uuid,text,integer,text,text,uuid,uuid,uuid,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.registrar_movimiento_repuesto(uuid,text,integer,text,text,uuid,uuid,uuid,text,uuid) TO authenticated;

-- Reject inconsistent history before tightening constraints; never rewrite production rows silently.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.tramites WHERE estado IS NULL OR tipo NOT IN ('mantenimiento','abono') OR estado NOT IN ('pendiente','en_proceso','completado','cancelado') OR monto<0 OR moneda IS NULL OR moneda NOT IN ('USD','UYU')) THEN
   RAISE EXCEPTION 'Preflight: trámites inválidos; detener y revisar datos';
 END IF;
 IF EXISTS(SELECT 1 FROM public.tramites t JOIN public.equipos e ON e.id=t.equipo_id WHERE t.cliente_id IS DISTINCT FROM e.cliente_id) THEN
   RAISE EXCEPTION 'Preflight: relaciones de trámites inconsistentes';
 END IF;
END $$;
ALTER TABLE public.tramites ALTER COLUMN estado SET NOT NULL;
ALTER TABLE public.tramites ALTER COLUMN moneda SET NOT NULL;
ALTER TABLE public.tramites ADD CONSTRAINT tramites_monto_nonnegative CHECK(monto IS NULL OR monto>=0);
CREATE FUNCTION private.check_tramite_equipment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE equipment_client uuid;
BEGIN
 IF NEW.equipo_id IS NOT NULL THEN
   SELECT cliente_id INTO equipment_client FROM public.equipos WHERE id=NEW.equipo_id FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Equipo no encontrado' USING ERRCODE='23503'; END IF;
   IF NEW.cliente_id IS DISTINCT FROM equipment_client THEN RAISE EXCEPTION 'Cliente y equipo del trámite no coinciden' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER trg_tramites_integrity BEFORE INSERT OR UPDATE ON public.tramites FOR EACH ROW EXECUTE FUNCTION private.check_tramite_equipment();
CREATE FUNCTION private.check_equipment_transfer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.cliente_id IS DISTINCT FROM OLD.cliente_id AND EXISTS(SELECT 1 FROM public.tramites WHERE equipo_id=OLD.id AND cliente_id IS DISTINCT FROM NEW.cliente_id) THEN
   RAISE EXCEPTION 'No se puede cambiar el cliente de un equipo con trámites vinculados' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER trg_equipment_transfer BEFORE UPDATE OF cliente_id ON public.equipos FOR EACH ROW EXECUTE FUNCTION private.check_equipment_transfer();
REVOKE ALL ON FUNCTION private.check_tramite_equipment(),private.check_equipment_transfer() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER trg_tramites_updated_at BEFORE UPDATE ON public.tramites FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_clientes_updated_at BEFORE UPDATE ON public.clientes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
NOTIFY pgrst,'reload schema';
COMMIT;
