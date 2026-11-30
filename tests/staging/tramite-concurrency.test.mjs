import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {database,config} from '../../scripts/staging/runtime.mjs'
test('Concurrent equipment transfer cannot invalidate a newly inserted tramite',async()=>{
 const cfg=await config(),setup=await database(),a=await database(),b=await database(),id=randomUUID()
 try{
 await setup.query("insert into equipos(id,modelo,cliente_id)values($1,'Concurrency fixture','10000000-0000-4000-8000-000000000001')",[id])
 for(const c of [a,b]){await c.query('begin');await c.query("select set_config('request.jwt.claim.sub',$1,true)",[cfg.users.admin.id]);await c.query('set local role authenticated')}
 await a.query("insert into tramites(tipo,estado,moneda,equipo_id,cliente_id)values('mantenimiento','pendiente','UYU',$1,'10000000-0000-4000-8000-000000000001')",[id])
 const update=b.query("update equipos set cliente_id='10000000-0000-4000-8000-000000000002' where id=$1",[id]);const rejected=assert.rejects(update,/trámites vinculados/)
 await new Promise(resolve=>setTimeout(resolve,100));await a.query('commit');await rejected;await b.query('rollback')
 assert.equal((await setup.query('select cliente_id from equipos where id=$1',[id])).rows[0].cliente_id,'10000000-0000-4000-8000-000000000001')
 }finally{await a.end();await b.end();await setup.end()}
})
