"use client"

import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import Notice from "@/components/Notice"
import { supabase } from "@/lib/supabase"
import { DELIVERY_LABELS, PUSH_RPC, backendConfigured, getCurrentSubscription, getDeliveryStatus, getPermission, getPushSupport, listDevices, removeDevice, requestTestPush, subscribeToPush, unsubscribeFromPush } from "@/lib/pushClient"

type Preferences = { mantenimientos: boolean; equipos_criticos: boolean; stock_bajo: boolean; dias_anticipacion: number }
type SubscriptionState = "checking" | "active" | "inactive"
type Device = { id?: string; endpoint: string; user_agent?: string | null; created_at?: string | null; last_used_at?: string | null }
type TestState = { id: string; estado: string; detalle: string } | null

const DEFAULT_PREFERENCES: Preferences = { mantenimientos: true, equipos_criticos: true, stock_bajo: true, dias_anticipacion: 1 }

const UNSUPPORTED_REASON: Record<string, string> = {
  insecure: "Las notificaciones push requieren una conexión segura (HTTPS).",
  "ios-install": "En iPhone y iPad, primero agrega PowerCool a la pantalla de inicio y ábrelo desde allí.",
  "no-service-worker": "Este navegador no admite notificaciones push.",
  "no-push": "Este navegador no admite notificaciones push.",
  "no-notification": "Este navegador no admite notificaciones.",
  server: "",
}

const noopSubscribe = () => () => {}

function StatusPill({ tone, children }: { tone: "ok" | "warn" | "off"; children: React.ReactNode }) {
  const tones = { ok: "bg-emerald-50 text-emerald-700", warn: "bg-amber-50 text-amber-800", off: "bg-slate-100 text-slate-600" }
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>
}

function describeUserAgent(userAgent: string) {
  const browser = /Edg\//.test(userAgent) ? "Edge" : /Chrome\//.test(userAgent) ? "Chrome" : /Firefox\//.test(userAgent) ? "Firefox" : /Safari\//.test(userAgent) ? "Safari" : "Navegador"
  const system = /Android/.test(userAgent) ? "Android" : /iPhone|iPad/.test(userAgent) ? "iPhone/iPad" : /Windows/.test(userAgent) ? "Windows" : /Mac OS/.test(userAgent) ? "Mac" : /Linux/.test(userAgent) ? "Linux" : ""
  return system ? `${browser} en ${system}` : browser
}

export default function PushNotificationsPanel() {
  const support = useSyncExternalStore(noopSubscribe, () => JSON.stringify(getPushSupport()), () => JSON.stringify({ supported: false, reason: "server" }))
  const { supported, reason } = JSON.parse(support) as { supported: boolean; reason: string | null }
  const permission = useSyncExternalStore(noopSubscribe, getPermission, () => "default")
  const serverReady = backendConfigured()

  const [subscription, setSubscription] = useState<SubscriptionState>("checking")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES)
  const [savingPreferences, setSavingPreferences] = useState(false)
  const [devices, setDevices] = useState<Device[]>([])
  const [currentEndpoint, setCurrentEndpoint] = useState("")
  const [devicesError, setDevicesError] = useState("")
  const [testState, setTestState] = useState<TestState>(null)
  const [sendingTest, setSendingTest] = useState(false)

  const refreshSubscription = useCallback(() => getCurrentSubscription()
    .then((current) => {
      setCurrentEndpoint(current?.endpoint || "")
      setSubscription(current && serverReady ? "active" : "inactive")
    })
    .catch(() => setSubscription("inactive")), [serverReady])

  const refreshDevices = useCallback(() => {
    if (!serverReady) return Promise.resolve()
    return listDevices()
      .then((rows) => { setDevicesError(""); setDevices(rows as Device[]) })
      .catch(() => setDevicesError("No se pudieron cargar los dispositivos."))
  }, [serverReady])

  useEffect(() => { void refreshDevices() }, [refreshDevices])

  // Consulta el estado real del envío de prueba hasta que el servidor informe un resultado final.
  useEffect(() => {
    if (!testState || testState.estado !== "pendiente") return
    const timer = window.setTimeout(() => {
      void getDeliveryStatus(testState.id)
        .then((status) => setTestState({ id: testState.id, ...status }))
        .catch(() => setTestState({ ...testState, estado: "desconocido", detalle: "No se pudo consultar el estado del envío." }))
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [testState])

  useEffect(() => { void refreshSubscription() }, [refreshSubscription])

  useEffect(() => {
    if (!serverReady) return
    void Promise.resolve(supabase.rpc(PUSH_RPC.getPreferences)).then(({ data, error: loadError }) => {
      if (!loadError && data) setPreferences({ ...DEFAULT_PREFERENCES, ...(Array.isArray(data) ? data[0] : data) })
    })
  }, [serverReady])

  const enable = async () => {
    setBusy(true); setError(""); setNotice("")
    try {
      const created = await subscribeToPush()
      setCurrentEndpoint(created.endpoint)
      setSubscription("active")
      setNotice("Notificaciones push activadas en este dispositivo.")
      void refreshDevices()
    } catch (caught) {
      const failure = caught as { kind?: string; permission?: string }
      setError(failure.kind === "permission"
        ? failure.permission === "denied" ? "El navegador bloqueó las notificaciones. Habilítalas en la configuración del sitio y vuelve a intentarlo." : "No se concedió el permiso de notificaciones."
        : failure.kind === "backend" ? "El servidor no confirmó la suscripción. No se activaron las notificaciones." : "No se pudo activar en este dispositivo.")
      void refreshSubscription()
    } finally { setBusy(false) }
  }

  const disable = async () => {
    setBusy(true); setError(""); setNotice("")
    try {
      await unsubscribeFromPush()
      setSubscription("inactive")
      setCurrentEndpoint("")
      setNotice("Notificaciones push desactivadas en este dispositivo.")
      void refreshDevices()
    } catch {
      setError("El servidor no confirmó la baja. La suscripción sigue activa; inténtalo nuevamente.")
    } finally { setBusy(false) }
  }

  const forgetDevice = async (device: Device) => {
    setError(""); setNotice("")
    const isCurrent = device.endpoint === currentEndpoint
    try {
      if (isCurrent) await unsubscribeFromPush()
      else await removeDevice(device.endpoint)
      if (isCurrent) { setSubscription("inactive"); setCurrentEndpoint("") }
      setNotice("Dispositivo quitado.")
    } catch {
      setError("El servidor no confirmó la baja del dispositivo.")
    }
    void refreshDevices()
  }

  const sendTest = async () => {
    setSendingTest(true); setError(""); setNotice(""); setTestState(null)
    try {
      const id = await requestTestPush()
      setTestState({ id: String(id), estado: "pendiente", detalle: "" })
    } catch {
      setError("El servidor no aceptó la notificación de prueba.")
    } finally { setSendingTest(false) }
  }

  const savePreferences = async () => {
    setSavingPreferences(true); setError(""); setNotice("")
    const { error: saveError } = await supabase.rpc(PUSH_RPC.savePreferences, { p_preferencias: preferences })
    setSavingPreferences(false)
    if (saveError) setError("No se pudieron guardar las preferencias.")
    else setNotice("Preferencias guardadas.")
  }

  const canEnable = supported && serverReady && permission !== "denied" && subscription === "inactive"
  const preferencesDisabled = !serverReady || savingPreferences

  return (
    <div className="space-y-4">
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 px-3 py-2.5"><dt className="text-xs text-slate-500">Este dispositivo</dt><dd className="mt-1">{supported ? <StatusPill tone="ok">Compatible</StatusPill> : <StatusPill tone="warn">No compatible</StatusPill>}</dd></div>
        <div className="rounded-lg border border-slate-200 px-3 py-2.5"><dt className="text-xs text-slate-500">Permiso del navegador</dt><dd className="mt-1">{permission === "granted" ? <StatusPill tone="ok">Concedido</StatusPill> : permission === "denied" ? <StatusPill tone="warn">Bloqueado</StatusPill> : <StatusPill tone="off">Sin solicitar</StatusPill>}</dd></div>
        <div className="rounded-lg border border-slate-200 px-3 py-2.5"><dt className="text-xs text-slate-500">Suscripción</dt><dd className="mt-1">{subscription === "checking" ? <StatusPill tone="off">Comprobando…</StatusPill> : subscription === "active" ? <StatusPill tone="ok">Activa</StatusPill> : <StatusPill tone="off">Inactiva</StatusPill>}</dd></div>
      </dl>

      {!serverReady && <Notice tone="warning">El servidor de avisos push todavía no está configurado en este entorno. Hasta entonces, PowerCool no puede avisarte con la app cerrada; las alertas internas siguen disponibles al abrirla.</Notice>}
      {!supported && reason && UNSUPPORTED_REASON[reason] && <Notice tone="info">{UNSUPPORTED_REASON[reason]}</Notice>}
      {permission === "denied" && <Notice tone="warning">El navegador bloqueó las notificaciones para PowerCool. Debes habilitarlas desde la configuración del sitio.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {notice && !error && <Notice tone="success">{notice}</Notice>}

      <div className="flex flex-wrap gap-2">
        {subscription === "active"
          ? <button type="button" onClick={disable} disabled={busy} className="min-h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">{busy ? "Desactivando…" : "Desactivar en este dispositivo"}</button>
          : <button type="button" onClick={enable} disabled={!canEnable || busy} className="min-h-10 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Activando…" : "Activar notificaciones push"}</button>}
      </div>

      {subscription === "active" && (
        <div className="rounded-lg border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-sm font-semibold text-slate-800">Notificación de prueba</p><p className="mt-0.5 text-xs text-slate-500">El estado lo informa el servidor; que figure como entregada al servicio no garantiza que el dispositivo la muestre.</p></div>
            <button type="button" onClick={sendTest} disabled={sendingTest || testState?.estado === "pendiente"} className="min-h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">{sendingTest ? "Solicitando…" : "Enviar prueba"}</button>
          </div>
          {testState && <p role="status" className="mt-3 text-sm text-slate-700">Estado: <strong>{DELIVERY_LABELS[testState.estado as keyof typeof DELIVERY_LABELS] || "Sin confirmar"}</strong>{testState.detalle ? ` · ${testState.detalle}` : ""}</p>}
        </div>
      )}

      {serverReady && (
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="text-sm font-semibold text-slate-800">Dispositivos con notificaciones</p>
          {devicesError && <p role="alert" className="mt-2 text-sm text-red-700">{devicesError}</p>}
          {!devicesError && devices.length === 0 && <p className="mt-2 text-sm text-slate-500">Ningún dispositivo tiene las notificaciones activas.</p>}
          <ul className="mt-2 divide-y divide-slate-100">
            {devices.map((device) => (
              <li key={device.endpoint} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800">{device.user_agent ? describeUserAgent(device.user_agent) : "Dispositivo"}{device.endpoint === currentEndpoint && <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">Este dispositivo</span>}</p>
                  {device.created_at && <p className="text-xs text-slate-500">Activado el {new Date(device.created_at).toLocaleDateString("es-UY")}</p>}
                </div>
                <button type="button" onClick={() => forgetDevice(device)} className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Quitar</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <fieldset disabled={preferencesDisabled} className="rounded-lg border border-slate-200 p-4 disabled:opacity-60">
        <legend className="px-1 text-sm font-semibold text-slate-800">Qué avisos recibir</legend>
        {!serverReady && <p className="mb-3 text-xs text-slate-500">Las preferencias se guardarán en tu cuenta cuando el servidor de avisos esté activo.</p>}
        <div className="space-y-2.5 text-sm text-slate-700">
          {([["mantenimientos", "Mantenimientos próximos y vencidos"], ["equipos_criticos", "Equipos críticos o fuera de servicio"], ["stock_bajo", "Repuestos con stock bajo"]] as const).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2.5"><input type="checkbox" checked={preferences[key]} onChange={(event) => setPreferences((current) => ({ ...current, [key]: event.target.checked }))} className="h-4 w-4 rounded border-slate-300" />{label}</label>
          ))}
          <label className="flex flex-wrap items-center gap-2.5">Avisar
            <select value={preferences.dias_anticipacion} onChange={(event) => setPreferences((current) => ({ ...current, dias_anticipacion: Number(event.target.value) }))} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
              {[0, 1, 2, 3, 7].map((days) => <option key={days} value={days}>{days === 0 ? "el mismo día" : days === 1 ? "1 día antes" : `${days} días antes`}</option>)}
            </select>
            de un mantenimiento
          </label>
        </div>
        <button type="button" onClick={savePreferences} className="mt-4 min-h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">{savingPreferences ? "Guardando…" : "Guardar preferencias"}</button>
      </fieldset>
    </div>
  )
}
