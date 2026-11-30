export function validateSupabaseConfig(url?: string, key?: string) {
  if (!url || !key || /placeholder|your-project|your-anon/i.test(url + key)) throw new Error('Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.')
  let parsed
  try { parsed = new URL(url) } catch { throw new Error('NEXT_PUBLIC_SUPABASE_URL debe ser una URL válida.') }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
  if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) throw new Error('Supabase requiere HTTPS salvo en localhost.')
  if (key.startsWith('sb_secret_')) throw new Error('No se permite una clave privada en NEXT_PUBLIC_SUPABASE_ANON_KEY.')
  if (key.split('.').length === 3) {
    let claims: unknown
    try { claims = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) } catch { throw new Error('La clave pública Supabase no es válida.') }
    if (!claims || typeof claims !== 'object' || !('role' in claims) || claims.role !== 'anon') throw new Error('Solo se permite la clave anon o publishable en el navegador.')
  } else if (!key.startsWith('sb_publishable_')) throw new Error('La clave debe ser anon o publishable.')
  return { url, key }
}
