import type { Session, SupabaseClient, User } from '@supabase/supabase-js'

export type Role = 'admin' | 'owner' | 'tecnico' | 'visor'
export type Module = 'dashboard' | 'clientes' | 'equipos' | 'tramites' | 'repuestos' | 'admin'
export type Permissions = Record<Module, boolean>
export type Profile = { id: string; full_name: string | null; role: Role }
type ProfileAccess = { profile: Profile; permissions: Permissions }
export type AuthSessionState = {
  session: Session | null
  profile: Profile | null
  permissions: Permissions | null
  loading: boolean
  error: string | null
}
type AuthClient = Pick<SupabaseClient, 'auth'>

// Keep Supabase work outside onAuthStateChange: its callback runs under Auth's lock.
export function observeAuthSession(client: AuthClient, loadProfile: (user: User) => Promise<ProfileAccess>, publish: (state: AuthSessionState) => void, timeoutMs = 10_000) {
  let active = true
  let version = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let deadline: ReturnType<typeof setTimeout> | undefined
  const fail = (request: number, message: string) => {
    if (!active || version !== request) return
    ++version
    clearTimeout(timer)
    clearTimeout(deadline)
    publish({ session: null, profile: null, permissions: null, loading: false, error: message })
  }
  const armDeadline = () => {
    clearTimeout(deadline)
    const request = version
    deadline = setTimeout(() => fail(request, 'La validación de sesión agotó el tiempo de espera. Reintenta o cierra sesión.'), timeoutMs)
  }

  const accept = (session: Session | null) => {
    if (!active) return
    const request = ++version
    clearTimeout(timer)
    clearTimeout(deadline)
    publish({ session, profile: null, permissions: null, loading: !!session, error: null })
    if (!session) return
    armDeadline()
    timer = setTimeout(async () => {
      try {
        const { data, error } = await client.auth.getUser()
        if (error) throw error
        if (!data.user || data.user.id !== session.user.id) throw new Error('Sesión inválida.')
        const result = await loadProfile(data.user)
        if (active && version === request) {
          clearTimeout(deadline)
          publish({ session, ...result, loading: false, error: null })
        }
      } catch {
        fail(request, 'No se pudo validar el acceso. Intenta iniciar sesión nuevamente.')
      }
    }, 0)
  }

  const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => { accept(session) })
  const initialVersion = version
  if (version === 0) armDeadline()
  void client.auth.getSession().then(({ data, error }) => {
    if (!active || version !== initialVersion) return
    if (error) {
      fail(initialVersion, 'No se pudo recuperar la sesión.')
      return
    }
    accept(data.session)
  }).catch(() => {
    fail(initialVersion, 'No se pudo recuperar la sesión.')
  })

  return () => { active = false; ++version; clearTimeout(timer); clearTimeout(deadline); subscription.unsubscribe() }
}

export async function signOutLocally(client: AuthClient, timeoutMs = 10_000) {
  let deadline: ReturnType<typeof setTimeout> | undefined
  try {
    const { error } = await Promise.race([
      client.auth.signOut({ scope: 'local' }),
      new Promise<never>((_, reject) => { deadline = setTimeout(() => reject(new Error('Tiempo de espera agotado.')), timeoutMs) }),
    ])
    return { error: error || null }
  } catch {
    return { error: new Error('No se pudo cerrar la sesión. Intenta nuevamente.') }
  } finally {
    clearTimeout(deadline)
  }
}
