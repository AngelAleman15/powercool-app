"use client"

// Cliente Web Push. Solo cubre el lado del navegador; el registro, las preferencias
// y el envío dependen del contrato propuesto a Codex (docs/product/BACKEND_REQUESTS.md,
// BR-13). Mientras ese backend no exista, `backendConfigured()` es false y la UI no
// ofrece activar push ni afirma que un aviso fue enviado.

import { supabase } from "@/lib/supabase"

export const PUSH_RPC = {
  register: "registrar_suscripcion_push",
  remove: "eliminar_suscripcion_push",
  getPreferences: "obtener_preferencias_notificacion",
  savePreferences: "guardar_preferencias_notificacion",
}

let configured = false
let configurationRequest
let configurationCheckedAt = 0

const VAPID_PUBLIC_KEY = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim()

/** True only after the server confirms matching configuration and migration readiness. */
export function backendConfigured() {
  return configured
}

/** @returns {{ supported: boolean, reason: null | "server" | "no-service-worker" | "no-push" | "no-notification" | "ios-install" | "insecure" }} */
export function getPushSupport() {
  if (typeof window === "undefined") return { supported: false, reason: "server" }
  if (!window.isSecureContext) return { supported: false, reason: "insecure" }
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || /** @type {any} */ (navigator).standalone === true
  if (isIOS && !standalone) return { supported: false, reason: "ios-install" }
  if (!("serviceWorker" in navigator)) return { supported: false, reason: "no-service-worker" }
  if (!("PushManager" in window)) return { supported: false, reason: "no-push" }
  if (!("Notification" in window)) return { supported: false, reason: "no-notification" }
  return { supported: true, reason: null }
}

export function getPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported"
  return Notification.permission
}

async function ensureConfiguration(force = false) {
  if (force || Date.now() - configurationCheckedAt > 30000) configurationRequest = undefined
  if (!VAPID_PUBLIC_KEY) return false
  if (!configurationRequest) configurationRequest = fetch("/api/push/config", { cache: "no-store" })
    .then((response) => response.ok ? response.json() : null)
    .then((value) => { configured = value?.ready === true && value.publicKey === VAPID_PUBLIC_KEY; configurationCheckedAt = Date.now(); return configured })
    .catch(() => { configured = false; configurationRequest = undefined; return false })
  return configurationRequest
}

async function getRegistration() {
  const existing = await navigator.serviceWorker.getRegistration()
  if (!existing) await navigator.serviceWorker.register("/sw.js")
  return navigator.serviceWorker.ready
}

export async function getCurrentSubscription() {
  if (!await ensureConfiguration() || !getPushSupport().supported) return null
  const registration = await getRegistration()
  const subscription = await registration.pushManager.getSubscription()
  if (!subscription) return null
  const { data, error } = await supabase.rpc("obtener_dispositivos_push")
  if (error) throw new Error("No se pudo comprobar el dispositivo.")
  return (data || []).some((device) => device.endpoint === subscription.endpoint && !device.revoked_at && device.current_session) ? subscription : null
}

function urlBase64ToUint8Array(base64) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"))
  return Uint8Array.from(raw, (char) => char.charCodeAt(0))
}

/**
 * Debe llamarse desde un gesto del usuario. La suscripción solo se considera activa
 * cuando el backend confirma el registro; si falla, se deshace en el navegador.
 */
export async function subscribeToPush() {
  if (!VAPID_PUBLIC_KEY) throw Object.assign(new Error("El servidor de avisos no está configurado."), { kind: "backend" })
  const permission = await Notification.requestPermission()
  if (permission !== "granted") throw Object.assign(new Error("Permiso de notificaciones no concedido."), { kind: "permission", permission })

  if (!await ensureConfiguration(true)) throw Object.assign(new Error("El servidor de avisos no está configurado."), { kind: "backend" })
  const registration = await getRegistration()
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) })
  const json = subscription.toJSON()
  const { error } = await supabase.rpc(PUSH_RPC.register, {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys?.p256dh,
    p_auth: json.keys?.auth,
    p_user_agent: navigator.userAgent.slice(0, 200),
  })
  if (error) {
    await subscription.unsubscribe().catch(() => {})
    throw Object.assign(new Error("El servidor no confirmó la suscripción."), { kind: "backend", cause: error })
  }
  return subscription
}

export async function unsubscribeFromPush() {
  const subscription = await getCurrentSubscription()
  if (!subscription) return
  if (backendConfigured()) {
    const { error } = await supabase.rpc(PUSH_RPC.remove, { p_endpoint: subscription.endpoint })
    if (error) throw Object.assign(new Error("El servidor no confirmó la baja."), { kind: "backend", cause: error })
  }
  await subscription.unsubscribe()
}

/** Revoke server registration before logout; do not claim success on a network failure. */
export async function preparePushLogout() {
  if (!VAPID_PUBLIC_KEY) return
  let deadline
  try {
    const response = await Promise.race([
      supabase.rpc("revocar_dispositivos_sesion_push"),
      new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error("push_revoke_timeout")), 3000) }),
    ])
    if (response.error) throw new Error("No se pudo revocar este dispositivo.")
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration()
      const subscription = await registration?.pushManager.getSubscription()
      await subscription?.unsubscribe().catch(() => {})
    }
  } finally { clearTimeout(deadline) }
}

export function clearPrivateNotifications() {
  try { localStorage.removeItem("powercool_reminders"); localStorage.removeItem("powercool_notification_history") } catch {}
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    void navigator.serviceWorker.getRegistration().then(async (registration) => {
      const notifications = await registration?.getNotifications()
      notifications?.forEach((notification) => notification.close())
    }).catch(() => {})
  }
}
