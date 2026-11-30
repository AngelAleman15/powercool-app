import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {clients,config,login,database} from '../../scripts/staging/runtime.mjs'
test('ADR-001 rejects public signup and never lets an authorized user choose their own role',async()=>{
 const cfg=await config(),{create,admin}=await clients()
 const signup=await create().auth.signUp({email:randomUUID()+'@powercool.example.invalid',password:randomUUID()+'aA1!'})
 assert.ok(signup.error);assert.match(signup.error.message,/signup|sign up|registration/i);assert.equal(signup.data.session,null);assert.equal(signup.data.user,null)
 for(const role of ['admin','owner','tecnico','visor']){
  const {client}=await login(role)
  const requested=role==='visor'?'tecnico':'visor'
  const updated=await client.from('profiles').update({role:requested}).eq('id',cfg.users[role].id)
  assert.equal(updated.error?.code,'42501',role)
 }
 const {client:manager}=await login('admin')
 const changed=await manager.from('profiles').update({role:'tecnico'}).eq('id',cfg.users.visor.id);assert.equal(changed.error,null)
 assert.equal((await manager.from('profiles').update({role:'visor'}).eq('id',cfg.users.visor.id)).error,null)
 const user=await admin.auth.admin.createUser({email:randomUUID()+'@powercool.example.invalid',password:randomUUID()+'aA1!',email_confirm:true})
 assert.equal(user.error,null)
 const db=await database();try{
  await db.query('begin');await db.query('delete from profiles where id=$1',[user.data.user.id]);await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user.data.user.id]);await db.query('set local role authenticated')
  await assert.rejects(db.query("insert into profiles(id,role)values($1,'visor')",[user.data.user.id]),/row-level security/)
 }finally{await db.query('rollback');await db.end()}
})
