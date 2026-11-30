import test from 'node:test'
import assert from 'node:assert/strict'
import { clients,config } from '../../scripts/staging/runtime.mjs'
test('Real magic link email reaches local Mailpit and verifies Auth session',async()=>{
 const cfg=await config(),{create}=await clients(),client=create()
 const sent=await client.auth.signInWithOtp({email:cfg.users.visor.email,options:{shouldCreateUser:false,emailRedirectTo:'http://127.0.0.1:3000/auth'}})
 assert.equal(sent.error,null)
 let message
 for(let n=0;n<30;n++){
  const inbox=await fetch('http://127.0.0.1:55424/api/v1/messages').then(r=>r.json())
  message=inbox.messages?.find(m=>m.To?.some(to=>to.Address===cfg.users.visor.email))
  if(message)break
  await new Promise(resolve=>setTimeout(resolve,100))
 }
 assert.ok(message,'Local SMTP must deliver an actual email')
 const body=await fetch('http://127.0.0.1:55424/api/v1/message/'+message.ID).then(r=>r.json())
 const link=[...(body.HTML||body.Text).matchAll(/https?:[^\s"<>]+/g)].map(m=>m[0].replaceAll('&amp;','&')).find(s=>s.includes('/auth/v1/verify'))
 assert.ok(link)
 const url=new URL(link)
 assert.ok(['127.0.0.1','localhost','kong'].includes(url.hostname),'Verification must remain local')
 const verified=await client.auth.verifyOtp({token_hash:url.searchParams.get('token'),type:'magiclink'})
 assert.equal(verified.error,null);assert.equal(verified.data.user.id,cfg.users.visor.id)
 assert.equal((await client.auth.signOut({scope:'local'})).error,null)
})
