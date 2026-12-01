import {readFile} from 'node:fs/promises'
import {database} from './runtime.mjs'
const db=await database()
try{
 const action=process.argv[2]
 if(action==='disable'){await db.query("select cron.unschedule(jobid) from cron.job where jobname='powercool-push-every-five-minutes'");console.log('Local push schedule disabled.')}
 else if(action==='enable'){
  const secret=JSON.parse(await readFile('.staging/push-secrets.json','utf8')).workerSecret
  for(const [name,value] of [['powercool_push_dispatch_url','http://172.17.0.1:43201/api/push/dispatch'],['powercool_push_dispatch_secret',secret]]){
   const existing=(await db.query('select id from vault.secrets where name=$1',[name])).rows[0]
   if(existing)await db.query('select vault.update_secret($1,$2,$3)',[existing.id,value,name])
   else await db.query('select vault.create_secret($1,$2)',[value,name])
  }
  await db.query(await readFile('supabase/ops/enable-push-schedule.sql','utf8'))
  console.log('Local-only pg_cron scheduled every five minutes; credentials stay in Vault.')
 }else throw new Error('Use enable or disable; remote targets are rejected by the database helper.')
}finally{await db.end()}
