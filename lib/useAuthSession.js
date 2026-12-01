"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { supabase } from "@/lib/supabase"
import { getDefaultPermissions, getDeniedPermissions } from "@/lib/roleAccess"
import { observeAuthSession, signOutLocally } from "@/lib/authSessionObserver"
import { clearPrivateNotifications, preparePushLogout } from "@/lib/pushClient"

async function loadProfile(user) {
  const { data: profile, error } = await supabase.from("profiles")
    .select("id, full_name, role").eq("id", user.id).maybeSingle()
  if (error || !profile || !["admin", "owner", "tecnico", "visor"].includes(profile.role)) {
    throw new Error("No se pudo validar el perfil.")
  }
  const { data: rows, error: permissionsError } = await supabase.from("role_permissions")
    .select("module, can_access").eq("role", profile.role)
  if (permissionsError) throw permissionsError
  const permissions = getDefaultPermissions(profile.role)
  for (const row of rows || []) {
    if (Object.hasOwn(permissions, row.module)) permissions[row.module] = row.can_access === true
  }
  // Admin is the recovery role; module overrides cannot disable its access.
  return { profile, permissions: profile.role === "admin" ? getDefaultPermissions("admin") : permissions }
}

export function useAuthSession() {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState(/** @type {import('./authSessionObserver').AuthSessionState} */ ({ session: null, profile: null, permissions: null, loading: true, error: null }))
  useEffect(() => observeAuthSession(supabase, loadProfile, setState), [attempt])
  const retrySession = useCallback(() => {
    setState({ session: null, profile: null, permissions: null, loading: true, error: null })
    setAttempt((current) => current + 1)
  }, [])

  const signOut = useCallback(async () => {
    try { await preparePushLogout() } catch {
      setState((current) => ({ ...current, error: "No se pudo desactivar este dispositivo. Reintenta cerrar sesión." }))
      return false
    }
    const result = await signOutLocally(supabase)
    if (result.error) {
      setState((current) => ({ ...current, error: "No se pudo cerrar la sesión. Intenta nuevamente." }))
      return false
    }
    // SIGNED_OUT invalidates in-flight requests in every hook instance.
    clearPrivateNotifications()
    setState({ session: null, profile: null, permissions: null, loading: false, error: null })
    return true
  }, [])

  const user = state.session?.user || null
  const displayName = useMemo(() => state.profile?.full_name || user?.user_metadata?.full_name || user?.user_metadata?.name || "Usuario", [state.profile, user])
  return { ...state, user, displayName, role: state.profile?.role || "visor", permissions: state.permissions || getDeniedPermissions(), signOut, retrySession }
}
