BEGIN;
CREATE OR REPLACE FUNCTION public.prevent_non_admin_role_change() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
BEGIN
  IF current_user IN ('postgres','service_role') THEN RETURN NEW; END IF;
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF auth.uid() = OLD.id THEN
      RAISE EXCEPTION 'No puedes cambiar tu propio rol.' USING ERRCODE='42501';
    END IF;
    IF NOT public.can_manage_roles() THEN
      RAISE EXCEPTION 'No tienes permisos para cambiar el rol.' USING ERRCODE='42501';
    END IF;
    IF NEW.role='admin' AND COALESCE(public.current_user_role(),'visor') <> 'admin' THEN
      RAISE EXCEPTION 'Solo admin puede asignar el rol admin.' USING ERRCODE='42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP POLICY profiles_insert_own_or_admin ON public.profiles;
CREATE POLICY profiles_insert_own_or_admin ON public.profiles FOR INSERT TO authenticated
WITH CHECK (
  id <> (SELECT auth.uid())
  AND (public.current_user_role()='admin' OR (public.current_user_role()='owner' AND role<>'admin'))
);
REVOKE ALL ON FUNCTION public.prevent_non_admin_role_change() FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
