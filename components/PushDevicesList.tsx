"use client"

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { getCurrentSubscription, unsubscribeFromPush } from '@/lib/pushClient'

type Device = { id: string; endpoint: string; user_agent: string; created_at: string; revoked_at: string | null; current_session: boolean }
export default function PushDevicesList({ onRevoked }: { onRevoked: () => Promise<unknown> }) {
  const [devices, setDevices] = useState<Device[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const load = useCallback(() => Promise.resolve(supabase.rpc('obtener_dispositivos_push')).then(({ data, error: failure }) => {
    if (failure) { setError('No se pudieron comprobar los dispositivos.'); return }
    setDevices(((data || []) as Device[]).filter((device) => !device.revoked_at))
  }).catch(() => setError('No se pudieron comprobar los dispositivos.')), [])
  useEffect(() => { void load() }, [load])

  const revoke = async (device: Device) => {
    setBusy(device.id); setError('')
    try {
      const current = await getCurrentSubscription()
      if (current?.endpoint === device.endpoint) await unsubscribeFromPush()
      else {
        const result = await supabase.rpc('revocar_dispositivo_push', { p_id: device.id })
        if (result.error) throw new Error('revocation_failed')
      }
      await load(); await onRevoked()
    } catch { setError('No se confirmó la revocación. Reintenta antes de dar el dispositivo por desactivado.') }
    finally { setBusy(null) }
  }

  return <section aria-label="Dispositivos con notificaciones" className="rounded-lg border border-slate-200 p-4">
    <h3 className="text-sm font-semibold text-slate-800">Tus dispositivos</h3>
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    {!devices.length && <p className="mt-2 text-sm text-slate-500">No tienes dispositivos activos registrados.</p>}
    <ul className="mt-3 space-y-3">{devices.map((device) => <li key={device.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
      <div className="min-w-0 flex-1"><p className="text-sm font-medium text-slate-700">{device.current_session ? 'Sesión actual' : 'Otra sesión autorizada'}</p>
        <p className="mt-1 break-words text-xs text-slate-500">{device.user_agent || 'Navegador registrado'}</p>
        <p className="mt-1 text-xs text-slate-500">Registrado el {new Date(device.created_at).toLocaleDateString('es-UY')}</p></div>
      <button type="button" disabled={busy !== null} onClick={() => void revoke(device)} className="min-h-10 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 disabled:opacity-50">{busy === device.id ? 'Revocando…' : 'Revocar dispositivo'}</button>
    </li>)}</ul>
  </section>
}
