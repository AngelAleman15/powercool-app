import { dispatchPush, workerAuthorized } from '@/lib/pushServer'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60
export async function POST(request: Request) {
  if (!workerAuthorized(request.headers.get('authorization'))) return Response.json({ error: 'unauthorized' }, { status: 401 })
  try { return Response.json(await dispatchPush(), { headers: { 'Cache-Control': 'no-store' } }) }
  catch { console.error('push_dispatch_failed'); return Response.json({ error: 'dispatch_failed' }, { status: 503 }) }
}
