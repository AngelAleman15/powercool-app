"use client"

// Cliente Web Push. Solo cubre el lado del navegador; el registro, las preferencias
// y el envío dependen del contrato propuesto a Codex (docs/product/BACKEND_REQUESTS.md,
// BR-13). Mientras ese backend no exista, `backendConfigured()` es false y la UI no
// ofrece activar push ni afirma que un aviso fue enviado.

import { supabase } from "@/lib/supabase"

export const PUSH_RPC = {
  register: "registrar_suscripcion_push",
  remove: "eliminar_suscripcion_push",
  listDevices: "listar_dispositivos_push",
  getPreferences: "obtener_preferencias_notificacion",
  savePreferences: "guardar_preferencias_notificacion",
  sendTest: "enviar_push_prueba",
  testStatus: "estado_envio_push",
}

/** Estados de envío que puede informar el servidor. La UI no inventa otros. */
export const DELIVERY_LABELS = {
  pendiente: "En cola en el servidor",
  enviado: "Entregado al servicio de notificaciones del navegador",
  fallido: "El servidor no pudo enviarla",
  expirado: "La suscripción venció; vuelve a activar las notificaciones",
}

const VAPID_PUBLIC_KEY = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim()

/** Sin clave pública VAPID no hay servidor de envío configurado para este entorno. */
export function backendConfigured() {
  return VAPID_PUBLIC_KEY.length > 0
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

async function getRegistration() {
  const existing = await navigator.serviceWorker.getRegistration()
  return existing || navigator.serviceWorker.register("/sw.js")
}

export async function getCurrentSubscription() {
  if (!getPushSupport().supported) return null
  const registration = await getRegistration()
  return registration.pushManager.getSubscription()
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
  if (!backendConfigured()) throw Object.assign(new Error("El servidor de avisos no está configurado."), { kind: "backend" })
  const permission = await Notification.requestPermission()
  if (permission !== "granted") throw Object.assign(new Error("Permiso de notificaciones no concedido."), { kind: "permission", permission })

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

/** Dispositivos con notificaciones activas de la cuenta actual (según el servidor). */
export async function listDevices() {
  const { data, error } = await supabase.rpc(PUSH_RPC.listDevices)
  if (error) throw Object.assign(new Error("No se pudieron cargar los dispositivos."), { kind: "backend", cause: error })
  return Array.isArray(data) ? data : []
}

export async function removeDevice(endpoint) {
  const { error } = await supabase.rpc(PUSH_RPC.remove, { p_endpoint: endpoint })
  if (error) throw Object.assign(new Error("El servidor no confirmó la baja del dispositivo."), { kind: "backend", cause: error })
}

/** Pide al servidor una notificación de prueba para la cuenta actual. Devuelve el id del envío. */
export async function requestTestPush() {
  const { data, error } = await supabase.rpc(PUSH_RPC.sendTest)
  if (error) throw Object.assign(new Error("El servidor rechazó la prueba."), { kind: "backend", cause: error })
  return typeof data === "object" && data ? data.id : data
}

export async function getDeliveryStatus(id) {
  const { data, error } = await supabase.rpc(PUSH_RPC.testStatus, { p_id: id })
  if (error) throw Object.assign(new Error("No se pudo consultar el envío."), { kind: "backend", cause: error })
  const row = Array.isArray(data) ? data[0] : data
  return { estado: row?.estado || "pendiente", detalle: row?.detalle || "" }
}
