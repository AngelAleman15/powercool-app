SELECT count(*) FILTER (WHERE tipo IS NULL OR tipo NOT IN ('mantenimiento','abono')) AS invalid_types,
 count(*) FILTER (WHERE estado IS NULL OR estado NOT IN ('pendiente','en_proceso','completado','cancelado')) AS invalid_states,
 count(*) FILTER (WHERE monto<0) AS negative_amounts,
 count(*) FILTER (WHERE moneda IS NULL OR moneda NOT IN ('USD','UYU')) AS invalid_currencies,
 count(*) FILTER (WHERE equipo_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.equipos e WHERE e.id=tramites.equipo_id AND e.cliente_id IS NOT DISTINCT FROM tramites.cliente_id)) AS mismatched_clients
FROM public.tramites;
SELECT version,name FROM supabase_migrations.schema_migrations ORDER BY version;
SELECT tablename,policyname,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname;
