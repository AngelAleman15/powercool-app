import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'
import { requireLoopback } from './runtime.mjs'
import { getDefaultPermissions } from '../../lib/roleAccess.js'

const raw = JSON.parse((await readFile('.local-tools/status.json', 'utf8')).replace(/^\uFEFF/, ''))
const url = requireLoopback(raw.API_URL, 'API'), dbUrl = requireLoopback(raw.DB_URL, 'DB')
const serviceKey = raw.SERVICE_ROLE_KEY || raw.SECRET_KEY
const anonKey = raw.ANON_KEY || raw.PUBLISHABLE_KEY
if (!serviceKey || !anonKey) throw new Error('Local CLI status is missing required keys')
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
const db = new pg.Client({ connectionString: dbUrl }); await db.connect()
try {
  const users = {}, listed = await admin.auth.admin.listUsers()
  if (listed.error) throw listed.error
  for (const role of ['admin', 'owner', 'tecnico', 'visor']) {
    const email = role + '@powercool.example.invalid', password = randomBytes(24).toString('base64url') + 'aA1!'
    let user = listed.data.users.find(u => u.email === email)
    const response = user ? await admin.auth.admin.updateUserById(user.id, { password, email_confirm: true }) : await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: 'Prueba ' + role } })
    if (response.error) throw new Error('Cannot seed local role ' + role + ': ' + response.error.message)
    user = response.data.user; users[role] = { id: user.id, email, password }
    await db.query('update public.profiles set role=$1 where id=$2', [role, user.id])
    for (const [module, allowed] of Object.entries(getDefaultPermissions(role))) await db.query('insert into role_permissions(role,module,can_access) values($1,$2,$3) on conflict(role,module) do update set can_access=excluded.can_access', [role, module, allowed])
  }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [users.admin.id])
  await db.query("insert into clientes(id,nombre,ciudad) values('10000000-0000-4000-8000-000000000001','Cliente ficticio A','Montevideo'),('10000000-0000-4000-8000-000000000002','Cliente ficticio B','Salto') on conflict do nothing")
  await db.query("insert into equipos(id,marca,modelo,cliente_id) values('20000000-0000-4000-8000-000000000001','Marca ficticia','Modelo prueba','10000000-0000-4000-8000-000000000001') on conflict do nothing")
  await db.query("insert into repuestos(id,nombre,stock_actual,stock_minimo) values('30000000-0000-4000-8000-000000000001','Filtro ficticio',10,2) on conflict do nothing")
  await db.query("insert into tramites(id,tipo,estado,moneda,monto,equipo_id,cliente_id) values('40000000-0000-4000-8000-000000000001','mantenimiento','pendiente','UYU',1200,'20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001') on conflict do nothing")
  await mkdir('.staging', { recursive: true })
  await writeFile('.staging/config.json', JSON.stringify({ url, dbUrl, anonKey, serviceKey, users }, null, 2) + '\n')
  await writeFile('.staging/app.env.local', 'NEXT_PUBLIC_SUPABASE_URL=' + url + '\nNEXT_PUBLIC_SUPABASE_ANON_KEY=' + anonKey + '\nNEXT_PUBLIC_APP_URL=http://127.0.0.1:3000\n')
  console.log('Seeded four fictitious roles and business fixtures. Credentials remain in ignored .staging/config.json.')
} finally { await db.end() }
