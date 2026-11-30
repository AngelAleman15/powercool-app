import test from 'node:test'
import assert from 'node:assert/strict'
import {readdir} from 'node:fs/promises'
import { database } from '../../scripts/staging/runtime.mjs'
test('Failed migration transaction rolls back DDL without changing permissions',async()=>{
 const db=await database()
 try{
 const before=(await db.query("select pg_get_functiondef('public.registrar_movimiento_repuesto(uuid,text,integer,text,text,uuid,uuid,uuid,text,uuid)'::regprocedure) as source")).rows[0].source
 await assert.rejects(db.query('BEGIN; CREATE TABLE public.powercool_rollback_probe(id integer); SELECT 1/0; COMMIT;'),/division by zero/)
 await db.query('ROLLBACK')
 assert.equal((await db.query("select to_regclass('public.powercool_rollback_probe') as probe")).rows[0].probe,null)
 assert.equal((await db.query("select pg_get_functiondef('public.registrar_movimiento_repuesto(uuid,text,integer,text,text,uuid,uuid,uuid,text,uuid)'::regprocedure) as source")).rows[0].source,before)
 assert.equal((await db.query('select count(*)::int as n from supabase_migrations.schema_migrations')).rows[0].n,(await readdir(new URL('../../supabase/migrations',import.meta.url))).filter(file=>file.endsWith('.sql')).length)
 }finally{await db.end()}
})
