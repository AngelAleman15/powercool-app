"use client"

import { useEffect, useMemo, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { useAuthSession } from "@/lib/useAuthSession"
import { canAccessPath, isPublicPath } from "@/lib/roleAccess"

export default function AuthGate({ children }) {
  const router = useRouter()
  const pathname = usePathname()
  // `error` y `retrySession` vienen del hook de Codex (timeout de 10 s). Con el hook anterior son undefined.
  const { loading, user, role, permissions, error, retrySession, signOut } = useAuthSession()
  const [signingOut, setSigningOut] = useState(false)
  const [signOutFailed, setSignOutFailed] = useState(false)

  const currentPath = useMemo(() => pathname || "/", [pathname])
  const publicPath = useMemo(() => isPublicPath(currentPath), [currentPath])
  const hasAccess = useMemo(() => canAccessPath(currentPath, role, permissions), [currentPath, role, permissions])
  const sessionError = !loading && !publicPath && error ? error : ""

  useEffect(() => {
    // Ante un error de validación no se redirige: el usuario decide reintentar o cerrar sesión.
    if (loading || sessionError) return

    if (!user && !publicPath) {
      router.replace("/auth")
      return
    }

    if (user && !hasAccess) {
      router.replace("/sin-acceso")
    }
  }, [loading, sessionError, user, publicPath, hasAccess, router])

  if (sessionError) {
    const handleRetry = () => {
      setSignOutFailed(false)
      if (typeof retrySession === "function") retrySession()
      else window.location.reload()
    }
    const handleSignOut = async () => {
      setSigningOut(true)
      setSignOutFailed(false)
      const result = await signOut()
      setSigningOut(false)
      if (result === false) {
        setSignOutFailed(true)
        return
      }
      router.replace("/auth")
    }

    return (
      <div className="grid min-h-[65vh] place-items-center px-4">
        <div role="alert" className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center sm:p-8">
          <h1 className="text-lg font-semibold text-slate-950">No se pudo validar tu sesión</h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">{sessionError}</p>
          {signOutFailed && <p className="mt-3 text-sm text-red-700">No se pudo cerrar la sesión. Inténtalo nuevamente.</p>}
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <button type="button" onClick={handleRetry} className="min-h-11 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">Reintentar</button>
            <button type="button" onClick={handleSignOut} disabled={signingOut} className="min-h-11 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">{signingOut ? "Cerrando sesión…" : "Cerrar sesión"}</button>
          </div>
        </div>
      </div>
    )
  }

  if (loading && !publicPath) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center">
        <div role="status" className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600">
          <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
          Validando sesión…
        </div>
      </div>
    )
  }

  if (!user && !publicPath) {
    return null
  }

  if (user && !hasAccess) {
    return null
  }

  return children
}
