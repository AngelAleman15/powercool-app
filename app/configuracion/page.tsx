"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import InternalNotificationCenter from "@/components/InternalNotificationCenter"
import NotificationSettings from "@/components/NotificationSettings"
import PageHeader from "@/components/PageHeader"
import { useAuthSession } from "@/lib/useAuthSession"

// Solo se muestran ajustes con funcionalidad real. Las secciones planificadas
// (cuenta, empresa, integraciones, datos, auditoría, facturación…) se agregan
// cuando exista el backend correspondiente; ver docs/product/PROGRESS.md.

function Icon({ children }: { children: ReactNode }) {
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">{children}</svg>
}

function SectionHeading({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700">{icon}</span>
      <div>
        <h2 className="text-base font-semibold text-slate-950">{title}</h2>
        <p className="mt-0.5 text-sm text-slate-500">{description}</p>
      </div>
    </div>
  )
}

export default function ConfiguracionPage() {
  const { role, loading } = useAuthSession()
  // Mismo criterio que canAccessPath para el módulo admin (no depende de role_permissions).
  const canManageUsers = !loading && (role === "admin" || role === "owner")

  return (
    <div className="mx-auto max-w-[960px] px-5 py-7 text-slate-900 sm:px-7 lg:px-9">
      <PageHeader title="Configuración" description="Alertas operativas y administración de accesos." />

      <div className="space-y-5">
        <section aria-labelledby="settings-notifications" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div id="settings-notifications">
            <SectionHeading
              icon={<Icon><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></Icon>}
              title="Notificaciones"
              description="Alertas calculadas con los equipos, servicios y repuestos actuales."
            />
          </div>
          <div className="mt-5"><InternalNotificationCenter /></div>
          <div className="mt-5 border-t border-slate-100 pt-5"><NotificationSettings /></div>
        </section>

        {canManageUsers && (
          <section aria-labelledby="settings-users" className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div id="settings-users">
              <SectionHeading
                icon={<Icon><circle cx="9" cy="8" r="3" /><path d="M3 21v-1a6 6 0 0 1 12 0v1M16 4a3 3 0 0 1 0 6m2 11v-1a6 6 0 0 0-3-5.2" /></Icon>}
                title="Usuarios y permisos"
                description="Roles de cada usuario y módulos habilitados por rol."
              />
            </div>
            <Link href="/admin" className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700">Administrar</Link>
          </section>
        )}
      </div>
    </div>
  )
}
