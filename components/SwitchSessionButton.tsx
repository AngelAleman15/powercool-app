"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { useAuthSession } from "@/lib/useAuthSession"

type SwitchSessionButtonProps = {
  className?: string
  children?: React.ReactNode
}

/**
 * "Cambiar sesión" must sign the user out first: /auth redirects any active
 * session back to the dashboard, so a plain link never reached the login form.
 */
export default function SwitchSessionButton({ className = "", children = "Cambiar sesión" }: SwitchSessionButtonProps) {
  const router = useRouter()
  const { signOut } = useAuthSession()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  const handleClick = async () => {
    setPending(true)
    setFailed(false)
    // Contrato con Codex: signOut() puede devolver false si no se pudo cerrar la sesión local.
    const result: unknown = await signOut()
    if (result === false) {
      setFailed(true)
      setPending(false)
      return
    }
    router.replace("/auth")
  }

  return (
    <span className="inline-flex flex-col items-stretch gap-1">
      <button type="button" onClick={handleClick} disabled={pending} className={className}>
        {pending ? "Cerrando sesión…" : children}
      </button>
      {failed && <span role="alert" className="text-xs text-red-700">No se pudo cerrar la sesión. Inténtalo nuevamente.</span>}
    </span>
  )
}
