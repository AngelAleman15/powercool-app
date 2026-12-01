import { generateVAPIDKeys } from 'web-push'
import { randomBytes } from 'node:crypto'
import { readFile,writeFile } from 'node:fs/promises'
import { config } from './runtime.mjs'
const cfg=await config()
let secrets
try{secrets=JSON.parse(await readFile('.staging/push-secrets.json','utf8'))}catch{const keys=generateVAPIDKeys();secrets={publicKey:keys.publicKey,privateKey:keys.privateKey,subject:'mailto:push-test@example.invalid',workerSecret:randomBytes(32).toString('base64url')};await writeFile('.staging/push-secrets.json',JSON.stringify(secrets,null,2)+'\n')}
const env=[['NEXT_PUBLIC_SUPABASE_URL',cfg.url],['NEXT_PUBLIC_SUPABASE_ANON_KEY',cfg.anonKey],['NEXT_PUBLIC_APP_URL','http://127.0.0.1:43200'],['PUSH_ENABLED','true'],['NEXT_PUBLIC_VAPID_PUBLIC_KEY',secrets.publicKey],['PUSH_VAPID_PRIVATE_KEY',secrets.privateKey],['PUSH_VAPID_SUBJECT',secrets.subject],['PUSH_DISPATCH_SECRET',secrets.workerSecret],['SUPABASE_SERVICE_ROLE_KEY',cfg.serviceKey]]
await writeFile('.staging/push.env.local',env.map(([key,value])=>key+'='+value).join('\n')+'\n')
console.log('Local-only push secrets prepared in ignored .staging files; no key values printed.')
