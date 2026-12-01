BEGIN;
CREATE TABLE public.push_preferences (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 mantenimientos boolean NOT NULL DEFAULT true, equipos_criticos boolean NOT NULL DEFAULT true,
 stock_bajo boolean NOT NULL DEFAULT true, dias_anticipacion integer NOT NULL DEFAULT 1 CHECK(dias_anticipacion BETWEEN 0 AND 7),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.push_subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 session_id uuid NOT NULL REFERENCES auth.sessions(id) ON DELETE CASCADE,
 endpoint text NOT NULL UNIQUE CHECK(length(endpoint) BETWEEN 20 AND 4096),
 p256dh text NOT NULL, auth_key text NOT NULL, user_agent text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz,
 failure_code text
);
CREATE INDEX push_subscriptions_user ON public.push_subscriptions(user_id);
CREATE INDEX push_subscriptions_session ON public.push_subscriptions(session_id);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY push_preferences_own ON public.push_preferences FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
CREATE POLICY push_subscriptions_own ON public.push_subscriptions FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
REVOKE ALL ON public.push_preferences,public.push_subscriptions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.push_preferences TO authenticated;
GRANT SELECT(id,user_id,user_agent,created_at,revoked_at) ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_preferences,public.push_subscriptions TO service_role;

CREATE TABLE private.push_sources (
 kind text NOT NULL CHECK(kind IN('equipos_criticos','stock_bajo')), source_id uuid NOT NULL,
 state text NOT NULL, active boolean NOT NULL, generation uuid NOT NULL DEFAULT gen_random_uuid(),
 PRIMARY KEY(kind,source_id)
);
CREATE TABLE private.push_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subscription_id uuid REFERENCES public.push_subscriptions(id) ON DELETE SET NULL,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 event_key text NOT NULL, kind text NOT NULL CHECK(kind IN('mantenimientos','equipos_criticos','stock_bajo','prueba')),
 module text NOT NULL, source_id uuid, event_day date,
 state text NOT NULL DEFAULT 'pendiente' CHECK(state IN('pendiente','procesando','entregado_al_servicio','recibido_en_dispositivo','fallido','cancelado')),
 attempts integer NOT NULL DEFAULT 0, next_attempt_at timestamptz NOT NULL DEFAULT now(),
 lease_id uuid, lease_until timestamptz, receipt_token uuid NOT NULL DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 provider_accepted_at timestamptz, received_at timestamptz, displayed_at timestamptz, last_error text,
 UNIQUE(subscription_id,event_key)
);
CREATE INDEX push_outbox_pending ON private.push_outbox(next_attempt_at) WHERE state IN('pendiente','procesando');
CREATE INDEX push_outbox_user ON private.push_outbox(user_id,created_at);
ALTER TABLE private.push_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.push_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.push_sources,private.push_outbox FROM PUBLIC,anon,authenticated;
GRANT ALL ON private.push_sources,private.push_outbox TO service_role;

CREATE FUNCTION private.push_session() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE sid uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acceso privado' USING ERRCODE='42501'; END IF;
 sid=NULLIF(auth.jwt()->>'session_id','')::uuid;
 IF sid IS NULL OR NOT EXISTS(
  SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id JOIN public.profiles p ON p.id=u.id
  WHERE s.id=sid AND s.user_id=auth.uid() AND (s.not_after IS NULL OR s.not_after>now())
    AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=now())
 ) THEN RAISE EXCEPTION 'Sesión no autorizada' USING ERRCODE='42501'; END IF;
 RETURN sid;
END $$;
CREATE FUNCTION private.push_endpoint_valid(endpoint text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT length(endpoint)<=4096 AND endpoint ~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|([a-z0-9-]+[.])+push[.]apple[.]com|[a-z0-9-]+[.]notify[.]windows[.]com)/[^[:space:]#\\]+$';
$$;
CREATE FUNCTION private.push_module_allowed(uid uuid, target text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT COALESCE((SELECT CASE WHEN p.role='admin' THEN true ELSE COALESCE(
  (SELECT r.can_access FROM public.role_permissions r WHERE r.role=p.role AND r.module=target),
  CASE WHEN p.role='owner' THEN true WHEN p.role='tecnico' THEN target IN('dashboard','equipos','tramites') ELSE target IN('dashboard','equipos') END)
 END FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE p.id=uid AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=now())),false);
$$;
CREATE FUNCTION public.registrar_suscripcion_push(p_endpoint text,p_p256dh text,p_auth text,p_user_agent text DEFAULT '') RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE sid uuid; result uuid;
BEGIN
 sid=private.push_session();
 PERFORM id FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF NOT COALESCE(private.push_endpoint_valid(p_endpoint),false) OR p_p256dh IS NULL OR p_p256dh !~ '^[A-Za-z0-9_-]{87}=?$' OR p_auth IS NULL OR p_auth !~ '^[A-Za-z0-9_-]{22}(==)?$'
 THEN RAISE EXCEPTION 'Suscripción inválida' USING ERRCODE='22023'; END IF;
 IF substring(decode(translate(p_p256dh,'-_','+/')||repeat('=',(4-length(p_p256dh)%4)%4),'base64') FROM 1 FOR 1) <> decode('04','hex') THEN
  RAISE EXCEPTION 'Clave de suscripción inválida' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM public.push_subscriptions WHERE endpoint=p_endpoint AND user_id<>auth.uid()) THEN RAISE EXCEPTION 'Suscripción no disponible' USING ERRCODE='42501'; END IF;
 IF (SELECT count(*) FROM public.push_subscriptions WHERE user_id=auth.uid() AND revoked_at IS NULL)>=10
   AND NOT EXISTS(SELECT 1 FROM public.push_subscriptions WHERE endpoint=p_endpoint AND user_id=auth.uid() AND revoked_at IS NULL)
 THEN RAISE EXCEPTION 'Límite de dispositivos alcanzado' USING ERRCODE='54000'; END IF;
 INSERT INTO public.push_preferences(user_id) VALUES(auth.uid()) ON CONFLICT DO NOTHING;
 INSERT INTO public.push_subscriptions(user_id,session_id,endpoint,p256dh,auth_key,user_agent)
 VALUES(auth.uid(),sid,p_endpoint,p_p256dh,p_auth,left(COALESCE(p_user_agent,''),200))
 ON CONFLICT(endpoint) DO UPDATE SET session_id=excluded.session_id,p256dh=excluded.p256dh,auth_key=excluded.auth_key,user_agent=excluded.user_agent,revoked_at=NULL,failure_code=NULL
 WHERE push_subscriptions.user_id=auth.uid() RETURNING id INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.eliminar_suscripcion_push(p_endpoint text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 PERFORM private.push_session();
 UPDATE public.push_subscriptions SET revoked_at=now() WHERE user_id=auth.uid() AND endpoint=p_endpoint;
END $$;
CREATE FUNCTION public.revocar_dispositivo_push(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN PERFORM private.push_session(); UPDATE public.push_subscriptions SET revoked_at=now() WHERE id=p_id AND user_id=auth.uid(); END $$;
CREATE FUNCTION public.revocar_dispositivos_sesion_push() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE sid uuid; BEGIN sid=private.push_session(); UPDATE public.push_subscriptions SET revoked_at=now() WHERE user_id=auth.uid() AND session_id=sid; END $$;
CREATE FUNCTION public.obtener_dispositivos_push() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE sid uuid; result jsonb; BEGIN sid=private.push_session();
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'endpoint',endpoint,'user_agent',user_agent,'created_at',created_at,'revoked_at',revoked_at,'current_session',session_id=sid) ORDER BY created_at),'[]'::jsonb) INTO result
 FROM public.push_subscriptions WHERE user_id=auth.uid(); RETURN result;
END $$;
CREATE FUNCTION public.obtener_preferencias_notificacion() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb; BEGIN PERFORM private.push_session();
 SELECT jsonb_build_object('mantenimientos',mantenimientos,'equipos_criticos',equipos_criticos,'stock_bajo',stock_bajo,'dias_anticipacion',dias_anticipacion) INTO result FROM public.push_preferences WHERE user_id=auth.uid();
 RETURN COALESCE(result,'{"mantenimientos":true,"equipos_criticos":true,"stock_bajo":true,"dias_anticipacion":1}'::jsonb);
END $$;
CREATE FUNCTION public.guardar_preferencias_notificacion(p_preferencias jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE pair record;
BEGIN
 PERFORM private.push_session();
 IF jsonb_typeof(p_preferencias) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Preferencias inválidas' USING ERRCODE='22023'; END IF;
 FOR pair IN SELECT * FROM jsonb_each(p_preferencias) LOOP
  IF pair.key NOT IN('mantenimientos','equipos_criticos','stock_bajo','dias_anticipacion') OR
    (pair.key<>'dias_anticipacion' AND jsonb_typeof(pair.value)<>'boolean') OR
    (pair.key='dias_anticipacion' AND (jsonb_typeof(pair.value)<>'number' OR pair.value::text !~ '^[0-7]$'))
  THEN RAISE EXCEPTION 'Preferencias inválidas' USING ERRCODE='22023'; END IF;
 END LOOP;
 INSERT INTO public.push_preferences(user_id) VALUES(auth.uid()) ON CONFLICT DO NOTHING;
 UPDATE public.push_preferences SET
  mantenimientos=COALESCE((p_preferencias->>'mantenimientos')::boolean,mantenimientos),
  equipos_criticos=COALESCE((p_preferencias->>'equipos_criticos')::boolean,equipos_criticos),
  stock_bajo=COALESCE((p_preferencias->>'stock_bajo')::boolean,stock_bajo),
  dias_anticipacion=COALESCE((p_preferencias->>'dias_anticipacion')::integer,dias_anticipacion),updated_at=now()
 WHERE user_id=auth.uid(); RETURN public.obtener_preferencias_notificacion();
END $$;

CREATE FUNCTION private.push_allowed(job private.push_outbox) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT job.expires_at>now() AND private.push_module_allowed(job.user_id,job.module) AND EXISTS(
  SELECT 1 FROM public.push_subscriptions sub JOIN auth.sessions ses ON ses.id=sub.session_id
  JOIN public.push_preferences pref ON pref.user_id=sub.user_id
  WHERE sub.id=job.subscription_id AND sub.user_id=job.user_id AND sub.revoked_at IS NULL
   AND ses.user_id=job.user_id AND (ses.not_after IS NULL OR ses.not_after>now())
   AND (job.kind NOT IN ('stock_bajo','equipos_criticos') OR EXISTS(SELECT 1 FROM private.push_sources src WHERE src.kind=job.kind AND src.source_id=job.source_id AND src.active AND job.event_key=src.kind||':'||src.source_id||':'||src.generation))
   AND CASE job.kind
    WHEN 'prueba' THEN true
    WHEN 'mantenimientos' THEN pref.mantenimientos AND job.event_day=(now() AT TIME ZONE 'America/Montevideo')::date AND EXISTS(
      SELECT 1 FROM public.tramites t WHERE t.id=job.source_id AND t.tipo='mantenimiento' AND t.estado IN('pendiente','en_proceso') AND t.fecha_programada<=(now() AT TIME ZONE 'America/Montevideo')::date+pref.dias_anticipacion)
    WHEN 'equipos_criticos' THEN pref.equipos_criticos AND EXISTS(SELECT 1 FROM public.equipos e WHERE e.id=job.source_id AND e.estado_operativo IN('critico','mantenimiento'))
    WHEN 'stock_bajo' THEN pref.stock_bajo AND EXISTS(SELECT 1 FROM public.repuestos r WHERE r.id=job.source_id AND r.activo AND r.stock_actual<=r.stock_minimo)
    ELSE false END
 );
$$;
CREATE FUNCTION public.programar_avisos_push(p_clock timestamptz DEFAULT now()) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE total integer:=0; added integer; day date:=(p_clock AT TIME ZONE 'America/Montevideo')::date;
BEGIN
 INSERT INTO private.push_sources(kind,source_id,state,active)
 SELECT 'equipos_criticos',id,COALESCE(estado_operativo,''),estado_operativo IN('critico','mantenimiento') FROM public.equipos
 UNION ALL SELECT 'stock_bajo',id,'bajo',activo AND stock_actual<=stock_minimo FROM public.repuestos
 ON CONFLICT(kind,source_id) DO UPDATE SET state=excluded.state,active=excluded.active,
 generation=CASE WHEN push_sources.state IS DISTINCT FROM excluded.state OR (NOT push_sources.active AND excluded.active) THEN gen_random_uuid() ELSE push_sources.generation END;
 INSERT INTO private.push_outbox(subscription_id,user_id,event_key,kind,module,source_id)
 SELECT s.id,s.user_id,src.kind||':'||src.source_id||':'||src.generation,src.kind,CASE WHEN src.kind='stock_bajo' THEN 'repuestos' ELSE 'equipos' END,src.source_id
 FROM private.push_sources src CROSS JOIN public.push_subscriptions s JOIN public.push_preferences p ON p.user_id=s.user_id
 WHERE src.active AND s.revoked_at IS NULL AND (CASE WHEN src.kind='stock_bajo' THEN p.stock_bajo ELSE p.equipos_criticos END)
 AND private.push_module_allowed(s.user_id,CASE WHEN src.kind='stock_bajo' THEN 'repuestos' ELSE 'equipos' END)
 ON CONFLICT(subscription_id,event_key) DO NOTHING;
 GET DIAGNOSTICS added=ROW_COUNT;total=total+added;
 IF (p_clock AT TIME ZONE 'America/Montevideo')::time >= '08:00'::time THEN
  INSERT INTO private.push_outbox(subscription_id,user_id,event_key,kind,module,source_id,event_day)
  SELECT s.id,s.user_id,'mantenimiento:'||t.id||':'||t.fecha_programada||':'||day,'mantenimientos','tramites',t.id,day
  FROM public.tramites t CROSS JOIN public.push_subscriptions s JOIN public.push_preferences p ON p.user_id=s.user_id
  WHERE t.tipo='mantenimiento' AND t.estado IN('pendiente','en_proceso') AND t.fecha_programada<=day+p.dias_anticipacion
   AND s.revoked_at IS NULL AND p.mantenimientos AND private.push_module_allowed(s.user_id,'tramites')
  ON CONFLICT(subscription_id,event_key) DO NOTHING;
  GET DIAGNOSTICS added=ROW_COUNT;total=total+added;
 END IF;
 RETURN total;
END $$;
CREATE FUNCTION public.solicitar_prueba_push(p_subscription_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE sid uuid; result uuid;
BEGIN
 sid=private.push_session();
 PERFORM id FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.push_subscriptions WHERE id=p_subscription_id AND user_id=auth.uid() AND session_id=sid AND revoked_at IS NULL)
 THEN RAISE EXCEPTION 'Dispositivo no autorizado' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM private.push_outbox WHERE user_id=auth.uid() AND kind='prueba' AND created_at>now()-interval '30 seconds')
 THEN RAISE EXCEPTION 'Espera antes de repetir la prueba' USING ERRCODE='54000'; END IF;
 INSERT INTO private.push_outbox(subscription_id,user_id,event_key,kind,module) VALUES(p_subscription_id,auth.uid(),'prueba:'||gen_random_uuid(),'prueba','dashboard') RETURNING id INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.obtener_envio_push(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;BEGIN PERFORM private.push_session();
 SELECT jsonb_build_object('id',id,'estado',state,'intentos',attempts,'aceptado_por_servicio',provider_accepted_at,'recibido_en_dispositivo',received_at,'mostrado_por_navegador',displayed_at) INTO result FROM private.push_outbox WHERE id=p_id AND user_id=auth.uid();RETURN result;
END $$;

CREATE FUNCTION public.reclamar_envios_push(p_limit integer DEFAULT 20) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 UPDATE private.push_outbox j SET state='cancelado',last_error='not_authorized_or_expired' WHERE state IN('pendiente','procesando') AND NOT private.push_allowed(j);
 UPDATE private.push_outbox SET state='fallido',last_error='attempt_limit' WHERE attempts>=5 AND state IN('pendiente','procesando') AND (lease_until IS NULL OR lease_until<now());
 WITH jobs AS (
  SELECT id FROM private.push_outbox WHERE attempts<5 AND next_attempt_at<=now()
   AND (state='pendiente' OR (state='procesando' AND lease_until<now())) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT LEAST(GREATEST(p_limit,1),50)
 ), claimed AS (
  UPDATE private.push_outbox j SET state='procesando',attempts=attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '2 minutes'
  FROM jobs WHERE j.id=jobs.id RETURNING j.*
 ) SELECT COALESCE(jsonb_agg(jsonb_build_object('id',c.id,'lease_id',c.lease_id,'attempts',c.attempts,'receipt_token',c.receipt_token,
  'endpoint',s.endpoint,'p256dh',s.p256dh,'auth',s.auth_key)),'[]'::jsonb) INTO result FROM claimed c JOIN public.push_subscriptions s ON s.id=c.subscription_id;
 RETURN result;
END $$;
CREATE FUNCTION public.autorizar_envio_push(p_id uuid,p_lease uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT COALESCE((SELECT state='procesando' AND lease_id=p_lease AND lease_until>now() AND private.push_allowed(j) FROM private.push_outbox j WHERE id=p_id),false);
$$;
CREATE FUNCTION public.finalizar_envio_push(p_id uuid,p_lease uuid,p_result text,p_error text DEFAULT NULL,p_retry_seconds integer DEFAULT 60) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE sub uuid;
BEGIN
 IF p_result NOT IN('accepted','retry','expired','failed','cancelled') THEN RAISE EXCEPTION 'Resultado inválido'; END IF;
 SELECT subscription_id INTO sub FROM private.push_outbox WHERE id=p_id AND lease_id=p_lease;
 IF p_result='expired' THEN UPDATE public.push_subscriptions SET revoked_at=now(),failure_code='expired' WHERE id=sub; END IF;
 UPDATE private.push_outbox SET
 state=CASE WHEN received_at IS NOT NULL THEN 'recibido_en_dispositivo' WHEN p_result='accepted' THEN 'entregado_al_servicio' WHEN p_result='retry' AND attempts<5 THEN 'pendiente' WHEN p_result='cancelled' THEN 'cancelado' ELSE 'fallido' END,
 provider_accepted_at=CASE WHEN p_result='accepted' THEN now() ELSE provider_accepted_at END,
 last_error=left(p_error,80),next_attempt_at=now()+make_interval(secs=>LEAST(GREATEST(p_retry_seconds,5),3600)),lease_until=NULL
 WHERE id=p_id AND lease_id=p_lease AND state IN('procesando','recibido_en_dispositivo');
END $$;
CREATE FUNCTION public.confirmar_recepcion_push(p_id uuid,p_token uuid,p_displayed boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE private.push_outbox SET received_at=COALESCE(received_at,now()),displayed_at=CASE WHEN p_displayed THEN COALESCE(displayed_at,now()) ELSE displayed_at END,state='recibido_en_dispositivo'
 WHERE id=p_id AND receipt_token=p_token AND expires_at>now() AND state IN('procesando','entregado_al_servicio','recibido_en_dispositivo');
END $$;

-- Explicit grants: private-schema code never becomes a user-callable write API.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC,anon,authenticated;
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure signature,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN(
 'registrar_suscripcion_push','eliminar_suscripcion_push','revocar_dispositivo_push','revocar_dispositivos_sesion_push','obtener_dispositivos_push',
 'obtener_preferencias_notificacion','guardar_preferencias_notificacion','solicitar_prueba_push','obtener_envio_push',
 'programar_avisos_push','reclamar_envios_push','autorizar_envio_push','finalizar_envio_push','confirmar_recepcion_push') LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f.signature);
  IF f.proname IN('programar_avisos_push','reclamar_envios_push','autorizar_envio_push','finalizar_envio_push','confirmar_recepcion_push') THEN
   EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.signature);
  ELSE EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.signature); END IF;
 END LOOP;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
