import { pushAdmin } from '@/lib/pushServer'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export async function POST(request: Request) {
  // The capability comes only in an encrypted push payload, not in the status RPC.
  if (Number(request.headers.get('content-length') || 0) > 1024) return new Response(null, { status: 413 })
  try {
    const reader = request.body?.getReader()
    if (!reader) return new Response(null, { status: 400 })
    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > 1024) { await reader.cancel(); return new Response(null, { status: 413 }) }
      chunks.push(chunk.value)
    }
    const text = Buffer.concat(chunks).toString('utf8')
    const body: unknown = JSON.parse(text)
    if (!body || typeof body !== 'object' || !('id' in body) || !('token' in body) || !('displayed' in body)
      || typeof body.id !== 'string' || !uuid.test(body.id) || typeof body.token !== 'string' || !uuid.test(body.token) || typeof body.displayed !== 'boolean') return new Response(null, { status: 400 })
    const result = await pushAdmin().rpc('confirmar_recepcion_push', { p_id: body.id, p_token: body.token, p_displayed: body.displayed })
    if (result.error) throw new Error('receipt_failed')
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
  } catch { console.error('push_receipt_failed'); return new Response(null, { status: 503 }) }
}
