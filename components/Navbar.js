"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState } from "react"
import { useAuthSession } from "@/lib/useAuthSession"
import { canAccessPath, isPublicPath } from "@/lib/roleAccess"
import { useModalBehavior } from "@/lib/useModalBehavior"

const icons = {
  panel: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h6v6h-6v-6Z" />,
  clientes: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m16-10a4 4 0 1 0 0-8m-8 8a4 4 0 1 0 0-8m8 10a4 4 0 0 1 4 4v2" />,
  equipos: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M5 5h14v4H5V5Zm2 4v10m10-10v10M9 13h6m-3-4v8" />,
  inventario: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="m12 3 7 4v8l-7 4-7-4V7l7-4Zm-7 4 7 4 7-4M12 11v8" />,
  tramites: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2m-6 0a3 3 0 0 0 6 0m-6 0a3 3 0 0 1 6 0m-6 7h6m-6 4h4" />,
  qr: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 9V5h4m8 0h4v4M4 15v4h4m8 0h4v-4M8 8h3v3H8zM13 8h3v3h-3zM8 13h3v3H8zM13 13h3v3h-3z" />,
  admin: <><circle cx="12" cy="12" r="3" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.1 2.1-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.2h-3v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-2.1-2.1.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H5.3v-3h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 2.1-2.1.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5v-.2h3v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1 2.1 2.1-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.2v3h-.2a1.7 1.7 0 0 0-1.5 1Z" /></>,
}

const ROLE_LABELS = { admin: "Administrador", owner: "Propietario", tecnico: "Técnico", visor: "Solo lectura" }

function NavIcon({ name }) {
  return <svg aria-hidden="true" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">{icons[name]}</svg>
}

function ScanIcon({ className = "h-4 w-4" }) {
  return <svg aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 9V5h4m8 0h4v4M4 15v4h4m8 0h4v-4M8 8h3v3H8zM13 8h3v3h-3zM8 13h3v3H8zM13 13h3v3h-3z" /></svg>
}

function Brand({ compact = false }) {
  return (
    <div className={`flex items-center gap-3 ${compact ? "" : "px-3"}`}>
      <div className={`${compact ? "h-9 w-9 rounded-lg" : "h-11 w-11 rounded-xl"} grid place-items-center bg-[#1463d8] shadow-sm shadow-blue-950/20`}>
        <svg aria-hidden="true" className={`${compact ? "h-5 w-5" : "h-7 w-7"} text-white`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M12 2v20M4.1 6l15.8 12M4.1 18 19.9 6M2 12h20M7 3.3l10 17.4M17 3.3 7 20.7" /></svg>
      </div>
      <div>
        <p className={`${compact ? "text-base" : "text-lg"} font-bold tracking-[-0.03em] ${compact ? "text-slate-900" : "text-white"}`}>PowerCool</p>
        <p className={`${compact ? "text-[11px]" : "text-sm"} ${compact ? "text-slate-500" : "text-slate-400"}`}>Gestión técnica</p>
      </div>
    </div>
  )
}

export default function Navbar() {
  const pathname = usePathname()
  const router = useRouter()
  const { loading, user, displayName, role, permissions, signOut } = useAuthSession()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [signOutError, setSignOutError] = useState(false)
  const shouldShowNav = !isPublicPath(pathname || "/")
  useModalBehavior(mobileMenuOpen, () => setMobileMenuOpen(false))

  if (!shouldShowNav) return null

  const isActive = (path) => path === "/" ? pathname === "/" : pathname.startsWith(path)
  const handleSignOut = async () => {
    // Contrato con Codex: si signOut() devuelve false la sesión sigue activa; no redirigir.
    setSignOutError(false)
    const result = await signOut()
    if (result === false) {
      setSignOutError(true)
      return
    }
    router.replace("/auth")
  }
  // Solo se ocultan accesos visuales; la validación real sigue en AuthGate y en Supabase (RLS).
  // Permisos cerrados mientras se valida la sesión o si la validación falla (contrato Codex).
  const canSee = (href) => !loading && !!user && canAccessPath(href, role, permissions)
  const navItems = [
    { href: "/", label: "Panel", icon: "panel" },
    { href: "/clientes", label: "Clientes", icon: "clientes" },
    { href: "/equipos", label: "Equipos", icon: "equipos" },
    { href: "/tramites", label: "Servicios", icon: "tramites" },
    { href: "/inventario", label: "Inventario", icon: "inventario" },
    { href: "/configuracion", label: "Configuración", icon: "admin" },
  ].filter((item) => canSee(item.href))
  const mobileNavItems = [
    { href: "/", label: "Panel", icon: "panel" },
    { href: "/escanear-qr", label: "Escanear", icon: "qr" },
    { href: "/equipos", label: "Equipos", icon: "equipos" },
  ].filter((item) => canSee(item.href))

  return (
    <>
      <aside
        className="fixed inset-y-0 left-0 z-50 hidden w-[280px] flex-col overflow-hidden border-r border-white/10 bg-[#061426] px-4 py-7 lg:flex"
        style={{ backgroundImage: "linear-gradient(180deg,rgba(3,16,32,.94) 0%,rgba(3,17,34,.92) 52%,rgba(3,17,34,.96) 100%),url('/sidebar-mountains.png')", backgroundPosition: "center", backgroundSize: "cover" }}
      >
        <Link href="/" aria-label="Ir al panel" className="mb-9 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white"><Brand /></Link>
        <nav aria-label="Navegación principal" className="space-y-2">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined} className={`flex min-h-12 items-center gap-4 rounded-lg border-l-2 px-4 py-3 text-[15px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/90 focus-visible:ring-offset-2 focus-visible:ring-offset-[#061426] ${isActive(item.href) ? "border-blue-400 bg-white/10 text-white" : "border-transparent text-slate-300 hover:bg-white/[.06] hover:text-white"}`}>
              <NavIcon name={item.icon} />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/10 px-3 pt-6">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-white/10 text-sm font-bold text-white">{(displayName || "U").slice(0, 2).toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{loading ? "Cargando..." : displayName}</p>
              <p className="truncate text-xs text-slate-400">{ROLE_LABELS[role] || "Usuario"}</p>
            </div>
            {!loading && user && <button type="button" onClick={handleSignOut} aria-label="Cerrar sesión" title="Cerrar sesión" className="rounded-lg p-2 text-slate-400 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white"><svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4m-5-4 4-5-4-5m4 5H3" /></svg></button>}
          </div>
        </div>
      </aside>

      {signOutError && <div role="alert" className="fixed inset-x-3 top-3 z-[70] rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-[var(--pc-shadow-float)] lg:left-[296px] lg:right-auto">No se pudo cerrar la sesión. Inténtalo nuevamente. <button type="button" onClick={() => setSignOutError(false)} className="ml-2 font-semibold underline-offset-4 hover:underline">Cerrar</button></div>}
      <header className="sticky top-0 z-50 flex min-h-16 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur lg:hidden sm:px-6">
        <Link href="/" aria-label="Ir al panel" className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><Brand compact /></Link>
        <div className="flex items-center gap-2">
          <Link href="/escanear-qr" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 outline-none transition hover:bg-blue-700 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2" aria-label="Escanear código QR"><ScanIcon /><span className="hidden sm:inline">Escanear</span></Link>
          {!loading && user && <button type="button" onClick={handleSignOut} className="min-h-10 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 outline-none transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2">Salir</button>}
        </div>
      </header>
      {mobileMenuOpen && <div className="fixed inset-0 z-[60] animate-pc-overlay-in bg-slate-950/30 backdrop-blur-[1px] sm:hidden" onClick={() => setMobileMenuOpen(false)}>
        <section role="dialog" aria-modal="true" aria-label="Más opciones" className="animate-pc-modal-in absolute inset-x-3 bottom-[5.25rem] rounded-xl border border-slate-200 bg-white p-3 shadow-[var(--pc-shadow-float)]" onClick={(event) => event.stopPropagation()}>
          <p className="px-2 pb-2 pt-1 text-xs font-semibold uppercase tracking-[.12em] text-slate-400">Más opciones</p>
          <div className="grid grid-cols-2 gap-2">
            {navItems.filter((item) => !["/", "/equipos"].includes(item.href)).map((item) => <Link key={item.href} href={item.href} onClick={() => setMobileMenuOpen(false)} className={`flex min-h-14 items-center gap-3 rounded-lg px-3 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-blue-600 ${isActive(item.href) ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-50"}`}><NavIcon name={item.icon} />{item.label}</Link>)}
          </div>
        </section>
      </div>}
      <nav aria-label="Navegación móvil" className="fixed inset-x-0 bottom-0 z-50 flex border-t border-slate-200 bg-white/95 px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_30px_rgba(15,23,42,.08)] backdrop-blur sm:hidden">
        {mobileNavItems.map((item) => (
          <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined} className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[10px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-600 ${isActive(item.href) ? "bg-blue-50 text-[#1264d5]" : "text-slate-500 hover:bg-slate-50"}`}><NavIcon name={item.icon} /><span>{item.label}</span></Link>
        ))}
        <button type="button" onClick={() => setMobileMenuOpen((open) => !open)} aria-expanded={mobileMenuOpen} aria-label="Abrir más opciones" className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[10px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-600 ${mobileMenuOpen ? "bg-blue-50 text-[#1264d5]" : "text-slate-500 hover:bg-slate-50"}`}><svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg><span>Más</span></button>
      </nav>
      <nav aria-label="Navegación para tablet" className="fixed inset-x-0 bottom-0 z-50 hidden overflow-x-auto border-t border-slate-200 bg-white/95 px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_30px_rgba(15,23,42,.08)] backdrop-blur sm:flex lg:hidden">
        {navItems.map((item) => (
          <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined} className={`flex min-h-12 min-w-[64px] flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[10px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-600 ${isActive(item.href) ? "bg-blue-50 text-[#1264d5]" : "text-slate-500 hover:bg-slate-50"}`}>
            <NavIcon name={item.icon} />
            <span className="truncate">{item.label}</span>
          </Link>
        ))}
      </nav>
    </>
  )
}
