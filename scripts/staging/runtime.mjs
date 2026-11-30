import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'

export function requireLoopback(value, label) {
  const url = new URL(value)
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error(label + ' must point to local isolated staging')
  return value
}
export async function config() {
  const cfg = JSON.parse(await readFile(new URL('../../.staging/config.json', import.meta.url), 'utf8'))
  requireLoopback(cfg.url, 'API'); requireLoopback(cfg.dbUrl, 'DB')
  return cfg
}
export async function database() {
  const cfg = await config()
  const db = new pg.Client({ connectionString: cfg.dbUrl })
  await db.connect()
  return db
}
export async function clients() {
  const cfg = await config()
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
  return { cfg, anon: createClient(cfg.url, cfg.anonKey, options), admin: createClient(cfg.url, cfg.serviceKey, options), create: () => createClient(cfg.url, cfg.anonKey, options) }
}
export async function login(role) {
  const { cfg, create } = await clients()
  const user = cfg.users[role], client = create()
  const { data, error } = await client.auth.signInWithPassword({ email: user.email, password: user.password })
  if (error) throw new Error('Local staging login failed: ' + role + ' (' + error.status + ')')
  return { client, session: data.session, user: data.user }
}
