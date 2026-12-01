-- Emergency stop: operator action in an approved target only.
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname='powercool-push-every-five-minutes';
-- Also set PUSH_ENABLED=false in server configuration. Retain outbox/audit and RLS.
