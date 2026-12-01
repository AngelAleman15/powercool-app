import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
let db
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0')
const part = uid(10)
async function actor(n, role='authenticated') {
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [n ? uid(n) : ''])
  await db.exec('set role ' + role)
}
async function scalar(sql) { return (await db.query(sql)).rows[0].value }
async function move(type,quantity,extra='') {
  return db.query('select public.registrar_movimiento_repuesto($1,$2,$3' + extra + ') as value',[part,type,quantity])
}
before(async () => {
  db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to anon,authenticated;
    grant execute on function auth.uid() to anon,authenticated;`)
  for (let n=1;n<=5;n++) await db.query('insert into auth.users values ($1,$2,$3)',[uid(n),'test'+n+'@example.invalid',{}])
  await db.exec(await readFile(new URL('../supabase-setup.sql',import.meta.url),'utf8'))
  for (const [n,role] of [[1,'admin'],[2,'tecnico'],[3,'visor'],[5,'owner']]) await db.query('insert into profiles (id,role) values ($1,$2)',[uid(n),role])
  await db.exec('grant usage on schema public to anon,authenticated; grant all on all tables in schema public to anon,authenticated;')
  const proposal = await readFile(new URL('../supabase/proposals/stabilization.sql',import.meta.url),'utf8')
  await db.exec(proposal); await db.exec(proposal)
  await db.exec(await readFile(new URL('../supabase/migrations/20261130224751_prohibit_self_role_assignment.sql',import.meta.url),'utf8'))
})
after(async () => { await db?.close() })
test('Unprofiled users cannot create their own privileged profile', async () => {
  await actor(4)
  assert.equal(await scalar("select public.can_access_module('equipos') as value"), false)
  for (const role of ['admin','owner','tecnico']) await assert.rejects(db.query('insert into profiles (id,role) values ($1,$2)',[uid(4),role]), /row-level security/)
  await assert.rejects(db.query('insert into profiles (id,role) values ($1,$2)',[uid(4),'visor']), /row-level security/)
  // The missing profile is not recoverable through a client-selected role.
})
test('Anonymous and visor cannot invoke inventory mutations', async () => {
  await actor(null,'anon'); await assert.rejects(move('ingreso',1), /permission denied/)
  await actor(3); await assert.rejects(move('ingreso',1), /permisos/)
})
test('Initial stock audited; manual stock/history mutations denied', async () => {
  await actor(1)
  await db.query("insert into repuestos (id,nombre,stock_actual) values ($1,'Prueba aislada',5)",[part])
  assert.equal(await scalar('select count(*)::int as value from inventario_auditoria'),1)
  await assert.rejects(db.query('update repuestos set stock_actual=99 where id=$1',[part]), /permission denied/)
  await assert.rejects(db.exec('delete from movimientos_repuestos'), /permission denied/)
  await assert.rejects(db.exec('truncate repuestos cascade'), /permission denied/)
})
test('Atomic movements, shortage prevention and invalid-reference rollback', async () => {
  await actor(1)
  await move('salida',2); await move('ingreso',4)
  assert.equal(await scalar('select stock_actual as value from repuestos'),7)
  const count = await scalar('select count(*)::int as value from movimientos_repuestos')
  await assert.rejects(move('salida',8), /insuficiente/)
  await assert.rejects(move(null,1), /no valido/)
  await assert.rejects(move('ingreso',0), /mayor a cero/)
  await assert.rejects(move('ingreso',1,",null,'manual',null,'"+uid(99)+"'"), /foreign key/)
  assert.equal(await scalar('select stock_actual as value from repuestos'),7)
  assert.equal(await scalar('select count(*)::int as value from movimientos_repuestos'),count)
  assert.equal(await scalar('select count(*)::int as value from inventario_auditoria'),count)
})
test('Module restrictions protect reads/RPC and actor cannot be spoofed', async () => {
  await actor(2)
  assert.equal(await scalar('select count(*)::int as value from repuestos'),0)
  await assert.rejects(move('ingreso',1), /permisos/)
  await actor(1)
  await db.exec("update role_permissions set can_access=true where role='tecnico' and module='repuestos'")
  await actor(2)
  await move('ingreso',1,",null,'manual',null,null,null,'Suplantado'")
  assert.equal(await scalar("select usuario as value from movimientos_repuestos where usuario='"+uid(2)+"' limit 1"),uid(2))
  await db.exec('reset role')
  await db.query('update repuestos set activo=false where id=$1',[part])
  await actor(1); await assert.rejects(move('ingreso',1), /no encontrado/)
})

test('ADR-001 blocks self-role changes for every role and permits authorized changes to others', async () => {
  for (const [n,role] of [[1,'owner'],[5,'tecnico'],[2,'visor'],[3,'tecnico']]) {
    await actor(n); await assert.rejects(db.query('update profiles set role=$1 where id=$2',[role,uid(n)]), /propio rol/)
  }
  await actor(1); await db.query("update profiles set role='tecnico' where id=$1",[uid(3)]); await db.query("update profiles set role='visor' where id=$1",[uid(3)])
})
