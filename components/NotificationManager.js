"use client"

import { useCallback, useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { useNotifications } from "@/lib/useNotifications"
import { parseLocalDate } from "@/lib/dates"

const NOTIFICATION_COOLDOWN_MS = 12 * 60 * 60 * 1000

export default function NotificationManager() {
  const { permission, registerServiceWorker, scheduleNotification } = useNotifications()

  const canNotifyNow = useCallback((key) => {
    try {
      const history = JSON.parse(localStorage.getItem("powercool_notification_history") || "{}")
      return !history[key] || Date.now() - history[key] >= NOTIFICATION_COOLDOWN_MS
    } catch {
      return true
    }
  }, [])

  const markNotified = useCallback((key) => {
    try {
      const history = JSON.parse(localStorage.getItem("powercool_notification_history") || "{}")
      history[key] = Date.now()
      localStorage.setItem("powercool_notification_history", JSON.stringify(history))
    } catch {
      // Si el almacenamiento local no está disponible, no bloqueamos las alertas.
    }
  }, [])

  useEffect(() => { registerServiceWorker() }, [registerServiceWorker])

  useEffect(() => {
    if (permission !== "granted") return

    const sendAlert = (key, title, body, url) => {
      if (!canNotifyNow(key)) return
      scheduleNotification(title, body, 0, url)
      markNotified(key)
    }

    const checkAlerts = async () => {
      const [maintenanceRes, equipmentRes, partsRes] = await Promise.all([
        supabase.from("tramites").select("id, fecha_programada, equipos(marca, modelo)").eq("tipo", "mantenimiento").eq("estado", "pendiente"),
        supabase.from("equipos").select("id, marca, modelo, estado_operativo").in("estado_operativo", ["critico", "mantenimiento"]),
        supabase.from("repuestos").select("id, nombre, stock_actual, stock_minimo").eq("activo", true),
      ])

      // Fechas de calendario (YYYY-MM-DD) en hora local: new Date("2026-12-05") sería UTC y en Uruguay caería el día anterior.
      const today = new Date(); today.setHours(0, 0, 0, 0)
      const twoDaysFromNow = new Date(today); twoDaysFromNow.setDate(today.getDate() + 2)
      ;(maintenanceRes.data || []).forEach((item) => {
        if (!item.fecha_programada) return
        const scheduled = parseLocalDate(item.fecha_programada)
        if (!scheduled || scheduled > twoDaysFromNow) return
        const equipment = Array.isArray(item.equipos) ? item.equipos[0] : item.equipos
        const name = equipment ? `${equipment.marca || "Equipo"} ${equipment.modelo || ""}`.trim() : "Equipo"
        const days = Math.round((scheduled.getTime() - today.getTime()) / 86400000)
        const when = days < 0 ? `vencido hace ${-days} día${days === -1 ? "" : "s"}` : days === 0 ? "programado para hoy" : `en ${days} día${days === 1 ? "" : "s"}`
        sendAlert(`maintenance:${item.id}:${item.fecha_programada}`, days < 0 ? "Mantenimiento vencido" : "Mantenimiento próximo", `${name}: ${when}.`, `/tramites/${item.id}`)
      })
      ;(equipmentRes.data || []).forEach((item) => {
        const name = `${item.marca || "Equipo"} ${item.modelo || ""}`.trim()
        sendAlert(`equipment:${item.id}:${item.estado_operativo}`, "Equipo fuera de servicio", `${name} está marcado como ${item.estado_operativo === "critico" ? "crítico" : "en mantenimiento"}.`, `/equipos/${item.id}`)
      })
      ;(partsRes.data || []).filter((item) => Number(item.stock_actual) <= Number(item.stock_minimo)).forEach((item) => {
        sendAlert(`stock:${item.id}:${item.stock_actual}`, "Stock bajo", `${item.nombre}: quedan ${item.stock_actual} unidades (mínimo ${item.stock_minimo}).`, "/inventario")
      })
    }

    void checkAlerts()
    const interval = window.setInterval(checkAlerts, 60 * 60 * 1000)
    window.addEventListener("focus", checkAlerts)
    return () => { window.clearInterval(interval); window.removeEventListener("focus", checkAlerts) }
  }, [permission, scheduleNotification, canNotifyNow, markNotified])

  return null
}
