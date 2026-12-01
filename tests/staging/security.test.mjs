import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { clients, database, login, config } from '../../scripts/staging/runtime.mjs'
let db, cfg, admin, owner, tecnico, visor, anon
const clientA='10000000-0000-4000-8000-000000000001', clientB='10000000-0000-4000-8000-000000000002', equipment='20000000-0000-4000-8000-000000000001'
async function part(stock=5) {
 const id=randomUUID();const result=await admin.from('repuestos').insert({id,nombre:'Fixture '+id,stock_actual:stock}).select('id').single();assert.equal(result.error,null);return id
}
const movement=(client,id,quantity,key=randomUUID(),type='ingreso')=>client.rpc('registrar_movimiento_repuesto',{p_repuesto_id:id,p_tipo:type,p_cantidad:quantity,p_idempotency_key:key,p_usuario:'Suplantado'})
async function counts(id){return (await db.query('select stock_actual,(select count(*)::int from movimientos_repuestos where repuesto_id=$1) as movements,(select count(*)::int from inventario_auditoria where repuesto_id=$1) as audits from repuestos where id=$1',[id])).rows[0]}
before(async()=>{cfg=await config();db=await database();({anon}=await clients());({client:admin}=await login('admin'));({client:owner}=await login('owner'));({client:tecnico}=await login('tecnico'));({client:visor}=await login('visor'))})
after(async()=>{await db?.end()})

test('Real Auth passwords, refresh rotation, logout and rejected refresh reuse',async()=>{
 const {client,session}=await login('visor');assert.equal((await client.auth.getUser()).error,null)
 const refreshed=await client.auth.refreshSession();assert.equal(refreshed.error,null);assert.ok(refreshed.data.session.refresh_token)
 assert.equal((await client.auth.signOut({scope:'local'})).error,null)
 assert.ok((await client.auth.refreshSession({refresh_token:refreshed.data.session.refresh_token})).error)
 const {create}=await clients();assert.ok((await create().auth.signInWithPassword({email:cfg.users.visor.email,password:'intentionally-wrong-password'})).error)
 const response=await fetch(cfg.url+'/rest/v1/equipos?select=id',{headers:{apikey:cfg.anonKey,Authorization:'Bearer '+session.access_token.slice(0,-5)+'xxxxx'}});assert.equal(response.status,401)
})

test('Profiles deny self-promotion and owner cannot promote or edit admin',async()=>{
 assert.ok((await visor.from('profiles').update({role:'admin'}).eq('id',cfg.users.visor.id)).error)
 assert.ok((await owner.from('profiles').update({role:'admin'}).eq('id',cfg.users.owner.id)).error)
 const attempted=await owner.from('profiles').update({full_name:'No permitido'}).eq('id',cfg.users.admin.id).select('id');assert.equal(attempted.error,null);assert.deepEqual(attempted.data,[])
 const {admin:service}=await clients();const created=await service.auth.admin.createUser({email:randomUUID()+'@powercool.example.invalid',password:randomUUID()+'aA1!',email_confirm:true});assert.equal(created.error,null)
 // Missing-profile attack is exercised inside a local transaction and rolled back.
 await db.query('begin');try{
 await db.query('delete from profiles where id=$1',[created.data.user.id]);await db.query("select set_config('request.jwt.claim.sub',$1,true)",[created.data.user.id]);await db.query('set local role authenticated')
 await assert.rejects(db.query("insert into profiles(id,role) values($1,'admin')",[created.data.user.id]),/row-level security/)
 }finally{await db.query('rollback')}
})

test('Anon, visor and technician without module cannot write inventory',async()=>{
 const id=await part()
 for(const client of [anon,visor,tecnico])assert.ok((await movement(client,id,1)).error)
 assert.ok((await anon.from('clientes').select('id')).error)
 assert.deepEqual((await visor.from('clientes').select('id')).data,[])
 assert.deepEqual((await tecnico.from('repuestos').select('id')).data,[])
 assert.ok((await visor.from('repuestos').insert({nombre:'Forbidden'})).error)
})

test('Owner writes authorized modules; history and direct stock are immutable',async()=>{
 const id=await part();assert.equal((await movement(owner,id,1)).error,null)
 assert.ok((await admin.from('repuestos').update({stock_actual:99}).eq('id',id)).error)
 assert.ok((await admin.from('movimientos_repuestos').insert({repuesto_id:id,tipo:'ingreso',cantidad:1})).error)
 assert.ok((await admin.from('inventario_auditoria').delete().eq('repuesto_id',id)).error)
 const result=await db.query('select user_id,usuario from inventario_auditoria where repuesto_id=$1 order by created_at desc limit 1',[id]);assert.equal(result.rows[0].user_id,cfg.users.owner.id);assert.equal(result.rows[0].usuario,cfg.users.owner.id)
})

test('Concurrent identical keys produce one movement; conflicting payload is rejected',async()=>{
 const id=await part(),key=randomUUID();const responses=await Promise.all(Array.from({length:8},()=>movement(admin,id,2,key)))
 assert.ok(responses.every(r=>!r.error));assert.equal(new Set(responses.map(r=>r.data)).size,1)
 assert.deepEqual(await counts(id),{stock_actual:7,movements:2,audits:2})
 const mismatch=await movement(admin,id,3,key);assert.equal(mismatch.error.code,'23505')
 assert.ok((await movement(visor,id,2,key)).error)
})

test('Independent PostgreSQL connections serialize stock and prevent overselling',async()=>{
 const id=await part(5),a=await database(),b=await database()
 try {
 for(const c of [a,b]){await c.query('begin');await c.query("select set_config('request.jwt.claim.sub',$1,true)",[cfg.users.admin.id]);await c.query('set local role authenticated')}
 const sql="select registrar_movimiento_repuesto($1,'salida',4,p_idempotency_key:=$2)"
 await a.query(sql,[id,randomUUID()]);const second=b.query(sql,[id,randomUUID()]);const rejection=assert.rejects(second,/insuficiente/)
 await new Promise(resolve=>setTimeout(resolve,100));await a.query('commit');await rejection;await b.query('rollback')
 assert.deepEqual(await counts(id),{stock_actual:1,movements:2,audits:2})
 }finally{await a.end();await b.end()}
})

test('Invalid movement leaves no partial stock, audit or idempotency request',async()=>{
 const id=await part(),key=randomUUID(),initial=await counts(id)
 for(const [type,qty]of [['salida',999],['ingreso',0],['invalid',1],['ingreso',1.5]])assert.ok((await movement(admin,id,qty,key,type)).error)
 assert.deepEqual(await counts(id),initial)
 assert.equal((await db.query('select count(*)::int as n from private.inventory_requests where request_id=$1',[key])).rows[0].n,0)
 assert.equal((await movement(admin,id,1,key)).error,null)
})

test('Tramite type, state, amount, currency and equipment/client integrity',async()=>{
 const base={tipo:'mantenimiento',estado:'pendiente',moneda:'UYU',monto:10,equipo_id:equipment,cliente_id:clientA}
 for(const bad of [{tipo:'historial'},{estado:'inventado'},{estado:null},{monto:-1},{moneda:'EUR'},{cliente_id:clientB}])assert.ok((await admin.from('tramites').insert({...base,...bad})).error)
 for(const client of [admin,owner,tecnico])assert.equal((await client.from('tramites').insert({...base,id:randomUUID()})).error,null)
 assert.ok((await visor.from('tramites').insert(base)).error)
 assert.ok((await admin.from('equipos').update({cliente_id:clientB}).eq('id',equipment)).error)
})

test('Denied joins return null without granting access to related clients',async()=>{
 const result=await visor.from('equipos').select('id,clientes(id,nombre)').eq('id',equipment).single();assert.equal(result.error,null);assert.equal(result.data.clientes,null)
 const full=await admin.from('equipos').select('id,clientes(id,nombre)').eq('id',equipment).single();assert.equal(full.error,null);assert.equal(full.data.clientes.id,clientA)
})

test('Timestamps change and hidden private RPC is not exposed through Data API',async()=>{
 const result=await admin.from('clientes').update({nombre:'Cliente ficticio actualizado'}).eq('id',clientA).select('updated_at').single();assert.equal(result.error,null);assert.ok(result.data.updated_at)
 assert.ok((await admin.rpc('registrar_movimiento_repuesto_core',{})).error)
})

test('Legacy RPC remains compatible and module revocation affects existing JWT immediately',async()=>{
 const id=await part(),key=randomUUID()
 const legacy=await admin.rpc('registrar_movimiento_repuesto',{p_repuesto_id:id,p_tipo:'ingreso',p_cantidad:1,p_usuario:'Operador'});assert.equal(legacy.error,null)
 try {
 assert.equal((await admin.from('role_permissions').update({can_access:true}).eq('role','tecnico').eq('module','repuestos')).error,null)
 assert.equal((await movement(tecnico,id,1,key)).error,null)
 }finally{assert.equal((await admin.from('role_permissions').update({can_access:false}).eq('role','tecnico').eq('module','repuestos')).error,null)}
 assert.ok((await movement(tecnico,id,1,key)).error)
 assert.deepEqual((await tecnico.from('repuestos').select('id').eq('id',id)).data,[])
})
