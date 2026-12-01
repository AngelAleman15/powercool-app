import { createClient } from '@supabase/supabase-js'
import { createECDH, createHash, timingSafeEqual } from 'node:crypto'
import { sendNotification } from 'web-push'
import { privateNotification, pushFailure, validPushEndpoint } from './pushPolicy'

type PushJob = { id: string; lease_id: string; attempts: number; receipt_token: string; endpoint: string; p256dh: string; auth: string }

export function pushSettings() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ''
  const privateKey = process.env.PUSH_VAPID_PRIVATE_KEY || ''
  const subject = process.env.PUSH_VAPID_SUBJECT || ''
  const workerSecret = process.env.PUSH_DISPATCH_SECRET || ''
  if (process.env.PUSH_ENABLED !== 'true' || !publicKey || !privateKey || !subject || workerSecret.length < 32) return null
  try {
    const curve = createECDH('prime256v1')
    curve.setPrivateKey(Buffer.from(privateKey, 'base64url'))
    if (curve.getPublicKey().toString('base64url') !== publicKey || !/^(mailto:|https:\/\/)/.test(subject)) return null
  } catch { return null }
  return { publicKey, privateKey, subject, workerSecret }
}

export function pushAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('push_server_not_configured')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
}

export function workerAuthorized(header: string | null) {
  const expected = process.env.PUSH_DISPATCH_SECRET || ''
  if (expected.length < 32 || !header?.startsWith('Bearer ')) return false
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(expected), digest(header.slice(7)))
}

export async function dispatchPush() {
  const settings = pushSettings()
  if (!settings) throw new Error('push_server_not_configured')
  const db = pushAdmin()
  const scheduled = await db.rpc('programar_avisos_push')
  if (scheduled.error) throw new Error('push_schedule_failed')
  const claimed = await db.rpc('reclamar_envios_push', { p_limit: 10 })
  if (claimed.error) throw new Error('push_claim_failed')
  const jobs = (claimed.data || []) as PushJob[]
  const stats = { accepted: 0, retry: 0, expired: 0, failed: 0, cancelled: 0 }
  const started = Date.now()
  let index = 0
  const run = async () => {
    while (index < jobs.length && Date.now() - started < 42_000) {
      const job = jobs[index++]
      const finish = async (result: string, code: string | null = null, retry = 60) => {
        const response = await db.rpc('finalizar_envio_push', { p_id: job.id, p_lease: job.lease_id, p_result: result, p_error: code, p_retry_seconds: retry })
        if (response.error) throw new Error('push_result_persistence_failed')
      }
      const allowed = await db.rpc('autorizar_envio_push', { p_id: job.id, p_lease: job.lease_id })
      if (allowed.error) throw new Error('push_authorization_check_failed')
      if (!allowed.data) { await finish('cancelled', 'authorization_changed'); stats.cancelled++; continue }
      if (!validPushEndpoint(job.endpoint)) { await finish('failed', 'endpoint_not_allowed'); stats.failed++; continue }
      try {
        await sendNotification({ endpoint: job.endpoint, keys: { p256dh: job.p256dh, auth: job.auth } }, JSON.stringify(privateNotification(job.id, job.receipt_token)), {
          TTL: 3600, urgency: 'normal', timeout: 8000, topic: job.id.replaceAll('-', '').slice(0, 32),
          vapidDetails: { subject: settings.subject, publicKey: settings.publicKey, privateKey: settings.privateKey },
        })
      } catch (error) {
        const failure = pushFailure(error, job.attempts)
        await finish(failure.result, failure.code, failure.retry)
        stats[failure.result]++
        continue
      }
      // Provider acceptance is deliberately distinct from receipt in the browser.
      await finish('accepted')
      stats.accepted++
    }
  }
  await Promise.all([run(), run()])
  return stats
}
