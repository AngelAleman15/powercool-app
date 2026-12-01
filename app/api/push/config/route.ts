import { pushAdmin, pushSettings } from '@/lib/pushServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export async function GET() {
  const settings = pushSettings()
  let ready = false
  if (settings) {
    try {
      const result = await pushAdmin().rpc('autorizar_envio_push', { p_id: '00000000-0000-4000-8000-000000000000', p_lease: '00000000-0000-4000-8000-000000000000' })
      ready = !result.error
    } catch { console.error('push_readiness_failed') }
  }
  return Response.json({ ready, publicKey: ready ? settings?.publicKey : null }, { headers: { 'Cache-Control': 'private, no-store' } })
}
