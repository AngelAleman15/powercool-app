import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHmac} from 'node:crypto'
import {config,requireLoopback} from '../../scripts/staging/runtime.mjs'
test('Local-only guard refuses production and JWT expiration is enforced by PostgREST',async()=>{
 assert.throws(()=>requireLoopback('https://iqzhfkdesvqlevlyqtjx.supabase.co','API'))
 assert.throws(()=>requireLoopback('postgresql://postgres@production.example.invalid/postgres','DB'))
 const cfg=await config(),status=JSON.parse(await readFile('.local-tools/status.json','utf8'))
 const header=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')
 const body=Buffer.from(JSON.stringify({sub:cfg.users.visor.id,aud:'authenticated',role:'authenticated',exp:Math.floor(Date.now()/1000)-60})).toString('base64url')
 const payload=header+'.'+body,signature=createHmac('sha256',status.JWT_SECRET).update(payload).digest('base64url')
 const response=await fetch(cfg.url+'/rest/v1/equipos?select=id',{headers:{apikey:cfg.anonKey,Authorization:'Bearer '+payload+'.'+signature}})
 assert.equal(response.status,401)
})
