import test from 'node:test'
import assert from 'node:assert/strict'
import { observeAuthSession, signOutLocally } from '../lib/authSessionObserver.ts'
import { getDefaultPermissions, getDeniedPermissions, canAccessPath } from '../lib/roleAccess.js'
import { validateSupabaseConfig } from '../lib/supabaseConfig.ts'
const tick = () => new Promise(resolve => setTimeout(resolve, 15))
const session = { user: { id: 'user-a' } }
function fakeClient() {
  let listener, resolveSession, reads = 0
  return {
    auth: {
      onAuthStateChange(callback) { listener = callback; return { data: { subscription: { unsubscribe() { listener = null } } } } },
      getSession() { return new Promise(resolve => { resolveSession = resolve }) },
      async getUser() { reads++; return { data: { user: session.user }, error: null } },
      async signOut() { listener?.('SIGNED_OUT', null); return { error: null } },
    },
    event(next) { return listener?.('SIGNED_IN', next) },
    initial(next) { resolveSession({ data: { session: next }, error: null }) },
    get reads() { return reads },
  }
}
test('Auth callback is synchronous; profile work starts after it returns', async () => {
  const client = fakeClient(); const states = []; let profileReads = 0
  const stop = observeAuthSession(client, async () => { profileReads++; return { profile: { role: 'tecnico' }, permissions: {} } }, state => states.push(state))
  assert.equal(client.event(session), undefined)
  assert.equal(client.reads, 0); assert.equal(profileReads, 0)
  await tick(); assert.equal(states.at(-1).profile.role, 'tecnico'); stop()
})
test('Logout invalidates in-flight profile and old bootstrap response', async () => {
  const client = fakeClient(); const states = []; let resolveProfile
  const stop = observeAuthSession(client, () => new Promise(resolve => { resolveProfile = resolve }), state => states.push(state))
  client.event(session); await tick(); client.event(null)
  resolveProfile({ profile: { role: 'admin' }, permissions: { admin: true } })
  client.initial(session); await tick()
  assert.equal(states.at(-1).session, null); assert.equal(states.at(-1).profile, null); stop()
})
test('Profile errors fail closed; unmount cancels publication', async () => {
  const client = fakeClient(); const states = []
  const stop = observeAuthSession(client, async () => { throw new Error('offline') }, state => states.push(state))
  client.initial(session); await tick()
  assert.equal(states.at(-1).session, null); assert.equal(states.at(-1).permissions, null); assert.ok(states.at(-1).error)
  client.event(session); stop(); const count = states.length; await tick(); assert.equal(states.length, count)
})
test('Revoked server session cannot authorize cached session', async () => {
  const client = fakeClient(); const states = []
  client.auth.getUser = async () => ({ data: { user: null }, error: new Error('expired') })
  const stop = observeAuthSession(client, async () => { throw new Error('must not load') }, state => states.push(state))
  client.initial(session); await tick(); assert.equal(states.at(-1).session, null); stop()
})
test('signOut reports returned and thrown errors', async () => {
  const error = new Error('network')
  assert.equal((await signOutLocally({ auth: { signOut: async () => ({ error }) } })).error, error)
  assert.ok((await signOutLocally({ auth: { signOut: async () => { throw error } } })).error)
  assert.equal((await signOutLocally(fakeClient())).error, null)
})
test('Independent permissions and home/QR denials', () => {
  const first = getDefaultPermissions('visor'); first.admin = true
  assert.equal(getDefaultPermissions('visor').admin, false)
  assert.equal(canAccessPath('/', 'visor', getDeniedPermissions()), false)
  assert.equal(canAccessPath('/escanear-qr', 'visor', getDeniedPermissions()), false)
  assert.equal(canAccessPath('/admin', 'tecnico', { admin: true }), false)
  assert.equal(canAccessPath('/equipos', 'visor'), true)
})
test('Configuration rejects missing values, insecure URLs, privileged keys', () => {
  for (const [url,key] of [[null,null],['https://placeholder.supabase.co','placeholder'],['http://example.com','sb_publishable_test'],['https://example.com','sb_secret_test']]) assert.throws(() => validateSupabaseConfig(url,key))
  const jwt = role => 'a.' + btoa(JSON.stringify({role})) + '.signature'
  assert.throws(() => validateSupabaseConfig('https://example.com',jwt('service_role')))
  assert.equal(validateSupabaseConfig('http://127.0.0.1:54321',jwt('anon')).url,'http://127.0.0.1:54321')
})
