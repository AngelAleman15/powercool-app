import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,createECDH} from 'node:crypto'
import {clients,config,database,login} from '../../scripts/staging/runtime.mjs'
let db,service,anon,admin,visor,cfg,adminSub,visorSub
const ec=createECDH('prime256v1');ec.generateKeys();const keys={p_p256dh:ec.getPublicKey().toString('base64url'),p_auth:Buffer.alloc(16,7).toString('base64url')}
const endpoint=()=> 'https://fcm.googleapis.com/fcm/send/'+randomUUID()
const register=(client,url=endpoint())=>client.rpc('registrar_suscripcion_push',{p_endpoint:url,...keys,p_user_agent:'PowerCool isolated automated test'})
async function prefs(client,values){const r=await client.rpc('guardar_preferencias_notificacion',{p_preferencias:values});assert.equal(r.error,null);return r.data}
async function finishAllPending(){await db.query("update private.push_outbox set state='cancelado' where state in('pendiente','procesando')")}
before(async()=>{cfg=await config();db=await database();({admin:service,anon}=await clients());({client:admin}=await login('admin'));({client:visor}=await login('visor'));await db.query("update private.push_outbox set created_at=now()-interval '1 minute' where user_id=$1 AND kind='prueba'",[cfg.users.admin.id]);await prefs(admin,{mantenimientos:false,equipos_criticos:false,stock_bajo:false});await prefs(visor,{mantenimientos:false,equipos_criticos:false,stock_bajo:false});adminSub=await register(admin);visorSub=await register(visor);assert.equal(adminSub.error,null);assert.equal(visorSub.error,null)})
after(async()=>{for(const client of [admin,visor])if(client)await client.rpc('revocar_dispositivos_sesion_push');await db?.end()})

test('Push subscription validation rejects anon, SSRF destinations, invalid keys and cross-user binding',async()=>{
 assert.ok((await register(anon)).error)
 for(const value of ['http://127.0.0.1/internal','https://fcm.googleapis.com.evil.invalid/x','https://user@fcm.googleapis.com/x','https://fcm.googleapis.com:444/x','https://[::1]/x','https://updates.push.services.mozilla.com/x#bad','https://fcm.googleapis.com/x\\bad'])assert.ok((await register(admin,value)).error,value)
 assert.ok((await admin.rpc('registrar_suscripcion_push',{p_endpoint:endpoint(),p_p256dh:'invalid',p_auth:'invalid'})).error)
 const own=await admin.rpc('obtener_dispositivos_push');assert.equal(own.error,null);const url=own.data.find(d=>d.id===adminSub.data).endpoint
 assert.ok((await register(visor,url)).error)
 assert.ok((await admin.from('push_subscriptions').select('p256dh,auth_key')).error)
 assert.deepEqual((await visor.from('push_subscriptions').select('id').eq('id',adminSub.data)).data,[])
 assert.equal((await visor.rpc('revocar_dispositivo_push',{p_id:adminSub.data})).error,null)
 assert.equal((await db.query('select revoked_at from push_subscriptions where id=$1',[adminSub.data])).rows[0].revoked_at,null)
})
test('Preferences persist, validate fields/ranges, and remain private',async()=>{
 assert.equal((await prefs(admin,{dias_anticipacion:7})).dias_anticipacion,7)
 assert.equal((await admin.rpc('obtener_preferencias_notificacion')).data.dias_anticipacion,7)
 for(const bad of [{role:'admin'},{dias_anticipacion:8},{dias_anticipacion:1.5},{dias_anticipacion:'1'},{stock_bajo:null},[]])assert.ok((await admin.rpc('guardar_preferencias_notificacion',{p_preferencias:bad})).error)
 assert.deepEqual((await visor.from('push_preferences').select('user_id').eq('user_id',cfg.users.admin.id)).data,[])
 assert.ok((await visor.from('push_preferences').update({stock_bajo:true}).eq('user_id',cfg.users.admin.id)).error)
})
test('Dispatch functions cannot be called by authenticated users',async()=>{
 for(const name of ['programar_avisos_push','reclamar_envios_push'])assert.ok((await admin.rpc(name)).error)
 assert.ok((await visor.rpc('solicitar_prueba_push',{p_subscription_id:adminSub.data})).error)
})
test('Claim leases are exclusive, receipt differs from provider acceptance, and capability is private',async()=>{
 await finishAllPending();const requested=await admin.rpc('solicitar_prueba_push',{p_subscription_id:adminSub.data});assert.equal(requested.error,null)
 const id=requested.data
 const claims=await Promise.all([service.rpc('reclamar_envios_push',{p_limit:50}),service.rpc('reclamar_envios_push',{p_limit:50})]);assert.ok(claims.every(r=>!r.error));const jobs=claims.flatMap(r=>r.data).filter(j=>j.id===id);assert.equal(jobs.length,1);const job=jobs[0]
 assert.equal((await service.rpc('autorizar_envio_push',{p_id:id,p_lease:job.lease_id})).data,true)
 await service.rpc('finalizar_envio_push',{p_id:id,p_lease:job.lease_id,p_result:'accepted'})
 const accepted=(await admin.rpc('obtener_envio_push',{p_id:id})).data;assert.equal(accepted.estado,'entregado_al_servicio');assert.equal(accepted.recibido_en_dispositivo,null);assert.equal('receipt_token' in accepted,false)
 assert.equal((await visor.rpc('obtener_envio_push',{p_id:id})).data,null)
 await service.rpc('confirmar_recepcion_push',{p_id:id,p_token:randomUUID(),p_displayed:true});assert.equal((await admin.rpc('obtener_envio_push',{p_id:id})).data.recibido_en_dispositivo,null)
 await service.rpc('confirmar_recepcion_push',{p_id:id,p_token:job.receipt_token,p_displayed:true});const received=(await admin.rpc('obtener_envio_push',{p_id:id})).data;assert.equal(received.estado,'recibido_en_dispositivo');assert.ok(received.mostrado_por_navegador)
})
test('Scheduler deduplicates condition episodes and checks fresh preferences and permissions',async()=>{
 await finishAllPending();const id=randomUUID();await db.query("insert into repuestos(id,nombre,stock_actual,stock_minimo)values($1,'PRIVATE NAME MUST NOT BE PUSHED',0,1)",[id]);await prefs(admin,{stock_bajo:true});await prefs(visor,{stock_bajo:true});
 assert.equal((await service.rpc('programar_avisos_push')).error,null);const before=(await db.query("select count(*)::int n from private.push_outbox where source_id=$1 AND subscription_id=$2",[id,adminSub.data])).rows[0].n;assert.equal(before,1)
 await service.rpc('programar_avisos_push');assert.equal((await db.query('select count(*)::int n from private.push_outbox where source_id=$1 AND subscription_id=$2',[id,adminSub.data])).rows[0].n,before)
 const jobId=(await db.query('select id from private.push_outbox where source_id=$1 AND subscription_id=$2',[id,adminSub.data])).rows[0].id;const job=(await service.rpc('reclamar_envios_push',{p_limit:50})).data.find(j=>j.id===jobId);assert.ok(job)
 await prefs(admin,{stock_bajo:false});assert.equal((await service.rpc('autorizar_envio_push',{p_id:job.id,p_lease:job.lease_id})).data,false)
 await db.query('update repuestos set stock_actual=5 where id=$1',[id]);await service.rpc('programar_avisos_push');await db.query('update repuestos set stock_actual=0 where id=$1',[id]);await prefs(admin,{stock_bajo:true});await service.rpc('programar_avisos_push');assert.equal((await db.query('select count(*)::int n from private.push_outbox where source_id=$1 AND subscription_id=$2',[id,adminSub.data])).rows[0].n,2)
 await prefs(admin,{stock_bajo:false});await prefs(visor,{stock_bajo:false})
})
test('Retry is bounded; expired providers revoke devices; logout removes session-bound subscriptions',async()=>{
 await finishAllPending();const sub=await register(admin);assert.equal(sub.error,null)
 // A scheduled job avoids test-button throttling while remaining isolated to a fake local fixture.
 const id=randomUUID();await db.query("insert into private.push_outbox(id,subscription_id,user_id,event_key,kind,module)values($1,$2,$3,$4,'prueba','dashboard')",[id,sub.data,cfg.users.admin.id,randomUUID()])
 const job=(await service.rpc('reclamar_envios_push',{p_limit:50})).data.find(j=>j.id===id)
 await service.rpc('finalizar_envio_push',{p_id:id,p_lease:job.lease_id,p_result:'retry',p_error:'provider_rate_limit',p_retry_seconds:600});assert.equal((await admin.rpc('obtener_envio_push',{p_id:id})).data.estado,'pendiente')
 await db.query("update private.push_outbox set next_attempt_at=now()-interval '1 second' where id=$1",[id]);const retry=(await service.rpc('reclamar_envios_push',{p_limit:50})).data.find(j=>j.id===id)
 await service.rpc('finalizar_envio_push',{p_id:id,p_lease:retry.lease_id,p_result:'expired'});assert.ok((await db.query('select revoked_at from push_subscriptions where id=$1',[sub.data])).rows[0].revoked_at)
 const {client}=await login('visor');const device=await register(client);assert.equal(device.error,null);await client.auth.signOut({scope:'local'});assert.equal((await db.query('select count(*)::int n from push_subscriptions where id=$1',[device.data])).rows[0].n,0)
})

test('Daily maintenance schedule uses Montevideo time, deduplicates and honors completion',async()=>{
 await finishAllPending();await prefs(admin,{mantenimientos:true,dias_anticipacion:1});const id=randomUUID();
 await db.query("insert into tramites(id,tipo,estado,moneda,cliente_id,fecha_programada) values($1,'mantenimiento','pendiente','UYU','10000000-0000-4000-8000-000000000001',(now() at time zone 'America/Montevideo')::date+1)",[id]);
 const day=(await db.query("select (now() at time zone 'America/Montevideo')::date::text test_day")).rows[0].test_day;
 const schedule=async(hour)=>{const r=await service.rpc('programar_avisos_push',{p_clock:day+'T'+hour+':00:00-03:00'});assert.equal(r.error,null)};
 await schedule('07');assert.equal((await db.query('select count(*)::int n from private.push_outbox where source_id=$1',[id])).rows[0].n,0);
 await schedule('08');await schedule('08');assert.equal((await db.query('select count(*)::int n from private.push_outbox where source_id=$1 AND subscription_id=$2',[id,adminSub.data])).rows[0].n,1);
 const jobs=(await service.rpc('reclamar_envios_push',{p_limit:50})).data;const jobId=(await db.query('select id from private.push_outbox where source_id=$1 AND subscription_id=$2',[id,adminSub.data])).rows[0].id;const job=jobs.find(j=>j.id===jobId);assert.ok(job);
 await db.query("update tramites set estado='completado' where id=$1",[id]);assert.equal((await service.rpc('autorizar_envio_push',{p_id:job.id,p_lease:job.lease_id})).data,false);await prefs(admin,{mantenimientos:false});
});

test('Banned recipients and exhausted retries cannot be dispatched',async()=>{
 await finishAllPending();const id=randomUUID();await db.query("insert into private.push_outbox(id,subscription_id,user_id,event_key,kind,module) values($1,$2,$3,$4,'prueba','dashboard')",[id,adminSub.data,cfg.users.admin.id,randomUUID()]);
 const job=(await service.rpc('reclamar_envios_push',{p_limit:50})).data.find(j=>j.id===id);assert.ok(job);
 try{await db.query("update auth.users set banned_until=now()+interval '1 hour' where id=$1",[cfg.users.admin.id]);assert.equal((await service.rpc('autorizar_envio_push',{p_id:id,p_lease:job.lease_id})).data,false)}finally{await db.query('update auth.users set banned_until=null where id=$1',[cfg.users.admin.id])}
 await db.query("update private.push_outbox set attempts=5,lease_until=now()-interval '1 second' where id=$1",[id]);await service.rpc('reclamar_envios_push');assert.equal((await admin.rpc('obtener_envio_push',{p_id:id})).data.estado,'fallido');
});

test('Queued inventory notice loses authorization immediately after module revocation',async()=>{
 await finishAllPending();const {client}=await login('owner');const sub=await register(client);assert.equal(sub.error,null);await prefs(client,{stock_bajo:true});
 const source=randomUUID();await db.query("insert into repuestos(id,nombre,stock_actual,stock_minimo)values($1,'Push module fixture',0,1)",[source]);await service.rpc('programar_avisos_push');
 const id=(await db.query('select id from private.push_outbox where source_id=$1 AND subscription_id=$2',[source,sub.data])).rows[0].id;const job=(await service.rpc('reclamar_envios_push',{p_limit:50})).data.find(j=>j.id===id);assert.ok(job);
 const old=(await db.query("select can_access from role_permissions where role='owner' AND module='repuestos'")).rows[0];
 try{await db.query("insert into role_permissions(role,module,can_access)values('owner','repuestos',false) on conflict(role,module) do update set can_access=false");assert.equal((await service.rpc('autorizar_envio_push',{p_id:id,p_lease:job.lease_id})).data,false)}finally{
  if(old)await db.query("update role_permissions set can_access=$1 where role='owner' AND module='repuestos'",[old.can_access]);else await db.query("delete from role_permissions where role='owner' AND module='repuestos'");await prefs(client,{stock_bajo:false});await client.rpc('revocar_dispositivos_sesion_push');
 }
});
