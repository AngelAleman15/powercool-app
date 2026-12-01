"use client"

import { useCallback, useState } from 'react'

export function useNotifications() {
  const [permission, setPermission] = useState(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission
    }
    return 'default'
  })
  const [registration, setRegistration] = useState(null)

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      console.log('Este navegador no soporta notificaciones')
      return false
    }

    const result = await Notification.requestPermission()
    setPermission(result)
    return result === 'granted'
  }, [])

  const registerServiceWorker = useCallback(async () => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return null
    }
    
    try {
      const reg = await navigator.serviceWorker.register('/sw.js')
      setRegistration(reg)
      console.log('Service Worker registrado:', reg)
      return reg
    } catch (error) {
      console.error('Error al registrar Service Worker:', error)
      return null
    }
  }, [])

  const scheduleNotification = useCallback(async (title, body, delay = 0, url = '/') => {
    if (typeof window === 'undefined') return false
    const { getCurrentSubscription } = await import('@/lib/pushClient')
    try { if (await getCurrentSubscription()) return false } catch { return false }
    // Notifications can appear on a locked screen, including legacy local alerts.
    title = 'PowerCool'
    body = 'Hay avisos pendientes. Abre PowerCool para revisarlos.'
    
    if (permission !== 'granted') {
      const granted = await requestPermission()
      if (!granted) return false
    }

    setTimeout(() => {
      if (typeof window !== 'undefined' && 'serviceWorker' in navigator && registration) {
        registration.showNotification(title, {
          body,
          icon: '/icon-512.png',
          badge: '/icon-192.png',
          vibrate: [200, 100, 200],
          tag: `notification-${Date.now()}`,
          requireInteraction: false,
          renotify: false,
          data: { url }
        })
      } else if (typeof window !== 'undefined' && 'Notification' in window) {
        // Fallback a notificación nativa
        new Notification(title, {
          body,
          icon: '/icon-512.png',
          tag: `notification-${Date.now()}`
        })
      }
    }, delay)

    return true
  }, [permission, registration, requestPermission])

  return {
    permission,
    requestPermission,
    registerServiceWorker,
    scheduleNotification,
    isSupported: typeof window !== 'undefined' && 'Notification' in window
  }
}
