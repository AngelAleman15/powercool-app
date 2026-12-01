-- OPERATOR ACTION, not an automatic production migration. Configure Vault first.
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE OR REPLACE FUNCTION private.invoke_push_worker() RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE target text; secret text; request_id bigint;
BEGIN
 SELECT decrypted_secret INTO target FROM vault.decrypted_secrets WHERE name='powercool_push_dispatch_url' LIMIT 1;
 SELECT decrypted_secret INTO secret FROM vault.decrypted_secrets WHERE name='powercool_push_dispatch_secret' LIMIT 1;
 IF target IS NULL OR length(secret)<32 OR NOT (target ~ '^https://[a-zA-Z0-9.-]+/api/push/dispatch$' OR target ~ '^http://(127[.]0[.]0[.]1|localhost|172[.]17[.]0[.]1):43201/api/push/dispatch$')
 THEN RAISE EXCEPTION 'push_scheduler_not_configured'; END IF;
 SELECT net.http_post(url:=target,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||secret),body:='{}'::jsonb,timeout_milliseconds:=55000) INTO request_id;
 RETURN request_id;
END $$;
REVOKE ALL ON FUNCTION private.invoke_push_worker() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA net FROM PUBLIC,anon,authenticated;
SELECT cron.schedule('powercool-push-every-five-minutes','*/5 * * * *','SELECT private.invoke_push_worker();');
