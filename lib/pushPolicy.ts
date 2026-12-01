export function validPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value)
    if (value.length > 4096 || url.protocol !== 'https:' || url.username || url.password || url.hash || url.port) return false
    return url.hostname === 'fcm.googleapis.com' || url.hostname === 'updates.push.services.mozilla.com'
      || /^(?:[a-z0-9-]+\.)+push\.apple\.com$/.test(url.hostname)
      || /^[a-z0-9-]+\.notify\.windows\.com$/.test(url.hostname)
  } catch { return false }
}

export function pushFailure(error: unknown, attempt: number) {
  const status = error && typeof error === 'object' && 'statusCode' in error ? Number(error.statusCode) : 0
  if (status === 404 || status === 410) return { result: 'expired', code: 'subscription_expired', retry: 0 } as const
  if (status === 429 || status >= 500 || status === 0) {
    let retry = Math.min(3600, 30 * 2 ** attempt)
    if (error && typeof error === 'object' && 'headers' in error && error.headers && typeof error.headers === 'object' && 'retry-after' in error.headers) {
      const value = String(error.headers['retry-after'])
      const seconds = /^\d+$/.test(value) ? Number(value) : Math.ceil((Date.parse(value) - Date.now()) / 1000)
      if (Number.isFinite(seconds)) retry = Math.min(3600, Math.max(retry, seconds))
    }
    return { result: 'retry', code: status === 429 ? 'provider_rate_limit' : 'provider_temporary_failure', retry } as const
  }
  return { result: 'failed', code: status === 401 || status === 403 ? 'provider_authorization_failure' : 'provider_rejected', retry: 0 } as const
}

export function privateNotification(id: string, receiptToken: string) {
  return { version: 1, id, receiptToken, title: 'PowerCool', body: 'Hay avisos pendientes. Abre PowerCool para revisarlos.', url: '/' }
}
