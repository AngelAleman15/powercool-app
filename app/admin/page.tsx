"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import { supabase } from "@/lib/supabase"
import { getDefaultPermissions } from "@/lib/roleAccess"
import { useAuthSession } from "@/lib/useAuthSession"
import Notice from "@/components/Notice"
import SwitchSessionButton from "@/components/SwitchSessionButton"

type RoleKey = "admin" | "owner" | "tecnico" | "visor"
type ModuleKey = "dashboard" | "clientes" | "equipos" | "tramites" | "repuestos" | "admin"

type ProfileRow = {
  id: string
  email: string | null
  full_name: string | null
  role: RoleKey
}

type PermissionRow = {
  role: RoleKey
  module: ModuleKey
  can_access: boolean
}

const ROLE_OPTIONS: Array<{ value: RoleKey; label: string }> = [
  { value: "admin", label: "Administrador" },
  { value: "owner", label: "Propietario" },
  { value: "tecnico", label: "Técnico" },
  { value: "visor", label: "Solo lectura" },
]

const MODULES: Array<{ key: ModuleKey; label: string; description: string }> = [
  { key: "dashboard", label: "Panel", description: "Inicio y resumen" },
  { key: "clientes", label: "Clientes", description: "Listado y detalle" },
  { key: "equipos", label: "Equipos", description: "Inventario y detalle" },
  { key: "tramites", label: "Servicios", description: "Mantenimientos y abonos" },
  { key: "repuestos", label: "Repuestos", description: "Stock y movimientos" },
  { key: "admin", label: "Administración", description: "Usuarios y permisos" },
]

function buildPermissionMap(rows: PermissionRow[], role: RoleKey) {
  const defaults = getDefaultPermissions(role) as Record<ModuleKey, boolean>
  const next = { ...defaults }

  rows.forEach((row) => {
    if (row.role === role) {
      next[row.module] = !!row.can_access
    }
  })

  return next
}

export default function AdminPage() {
  const { role: currentRole, loading: authLoading, user } = useAuthSession()
  const [profiles, setProfiles] = useState<ProfileRow[]>([])
  const [permissionsRows, setPermissionsRows] = useState<PermissionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  const canEditAdminRole = currentRole === "admin"
  const canManageRoles = currentRole === "admin" || currentRole === "owner"

  // Todos los setState ocurren en callbacks de la promesa (react-hooks/set-state-in-effect).
  const loadAdminData = useCallback(() => Promise.all([
    supabase.from("profiles").select("id, email, full_name, role").order("full_name", { ascending: true }),
    supabase.from("role_permissions").select("role, module, can_access").order("role", { ascending: true }),
  ])
    .then(([profilesRes, permissionsRes]) => {
      if (profilesRes.error) throw profilesRes.error
      if (permissionsRes.error) throw permissionsRes.error
      setError("")
      setProfiles((profilesRes.data || []) as ProfileRow[])
      setPermissionsRows((permissionsRes.data || []) as PermissionRow[])
    })
    .catch((loadError) => {
      console.error("No se pudo cargar el panel de admin", loadError)
      setProfiles([])
      setPermissionsRows([])
      setError("No se pudo cargar el panel de administración.")
    })
    .finally(() => setLoading(false)), [])

  useEffect(() => {
    void loadAdminData()
  }, [loadAdminData])

  const reloadAdminData = () => {
    setLoading(true)
    setError("")
    void loadAdminData()
  }

  const roleSummary = useMemo(() => {
    const counts = profiles.reduce<Record<RoleKey, number>>(
      (acc, profile) => {
        acc[profile.role] = (acc[profile.role] || 0) + 1
        return acc
      },
      { admin: 0, owner: 0, tecnico: 0, visor: 0 }
    )

    return counts
  }, [profiles])

  const updateRole = useCallback(
    async (profileId: string, nextRole: RoleKey) => {
      if (!canManageRoles || profileId === user?.id) return
      if (nextRole === "admin" && !canEditAdminRole) {
        setError("Solo un admin puede asignar el rol admin.")
        return
      }

      setSavingId(profileId)
      setError("")
      setMessage("")

      try {
        const { error: updateError } = await supabase
          .from("profiles")
          .update({ role: nextRole })
          .eq("id", profileId)

        if (updateError) {
          throw updateError
        }

        setMessage(`Rol actualizado a «${ROLE_OPTIONS.find((option) => option.value === nextRole)?.label || nextRole}».`)
        await loadAdminData()
      } catch (updateError) {
        console.error("No se pudo actualizar el rol", updateError)
        setError("No se pudo actualizar el rol.")
      } finally {
        setSavingId(null)
      }
    },
    [canEditAdminRole, canManageRoles, loadAdminData, user?.id]
  )

  const updatePermission = useCallback(
    async (role: RoleKey, module: ModuleKey, canAccess: boolean) => {
      if (!canManageRoles) return
      if (role === "admin" && !canEditAdminRole) {
        setError("No puedes cambiar los permisos del rol admin.")
        return
      }

      setSavingId(role)
      setError("")
      setMessage("")

      try {
        const { error: updateError } = await supabase.from("role_permissions").upsert(
          {
            role,
            module,
            can_access: canAccess,
          },
          { onConflict: "role,module" }
        )

        if (updateError) {
          throw updateError
        }

        setMessage(`${MODULES.find((item) => item.key === module)?.label || module}: ${canAccess ? "habilitado" : "deshabilitado"} para ${ROLE_OPTIONS.find((option) => option.value === role)?.label || role}.`)
        await loadAdminData()
      } catch (updateError) {
        console.error("No se pudo actualizar el permiso", updateError)
        setError("No se pudo actualizar el permiso del módulo.")
      } finally {
        setSavingId(null)
      }
    },
    [canEditAdminRole, canManageRoles, loadAdminData]
  )

  const busy = savingId !== null
  const roleLocked = (role: RoleKey) => !canManageRoles || (role === "admin" && !canEditAdminRole)

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 text-slate-900 sm:px-6 sm:py-8 lg:px-8">
      <div className="space-y-6">
        <section className="border-b border-slate-200 pb-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <Link href="/configuracion" className="text-sm font-medium text-slate-500 hover:text-blue-700">← Configuración</Link>
              <h1 className="mt-2 text-2xl font-semibold tracking-[-.04em] text-slate-950 sm:text-3xl">Usuarios y permisos</h1>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
                Cada usuario tiene un rol. Los permisos se definen por rol: un cambio en la matriz afecta a todos los usuarios con ese rol.
              </p>
            </div>
            <SwitchSessionButton className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60" />
          </div>
        </section>

        {error && <Notice tone="error" action={<button type="button" onClick={reloadAdminData} className="font-semibold underline-offset-4 hover:underline">Reintentar</button>}>{error}</Notice>}
        {message && !error && <Notice tone="success">{message}</Notice>}

        {authLoading || loading ? (
          <div className="space-y-3" aria-label="Cargando panel de administración">
            <div className="pc-skeleton h-56 rounded-xl" />
            <div className="pc-skeleton h-40 rounded-xl" />
          </div>
        ) : error && profiles.length === 0 && permissionsRows.length === 0 ? null : (
          <>
            <section aria-labelledby="matrix-title" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 id="matrix-title" className="text-base font-semibold text-slate-950">Permisos por rol</h2>
                <p className="mt-1 text-sm text-slate-500">Activa o desactiva el acceso de cada rol a los módulos. Administrador conserva siempre acceso completo.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500">
                      <th scope="col" className="px-5 py-3">Módulo</th>
                      {ROLE_OPTIONS.map((option) => (
                        <th key={option.value} scope="col" className="px-4 py-3 text-center">
                          {option.label}
                          <span className="ml-1 font-normal text-slate-400">({roleSummary[option.value]})</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {MODULES.map((module) => (
                      <tr key={module.key} className="border-b border-slate-100 last:border-0">
                        <th scope="row" className="px-5 py-3 text-left font-normal">
                          <span className="block font-semibold text-slate-800">{module.label}</span>
                          <span className="text-xs text-slate-500">{module.description}</span>
                        </th>
                        {ROLE_OPTIONS.map((option) => {
                          // El rol admin es de recuperación: siempre tiene acceso total (contrato Codex).
                          const isRecoveryRole = option.value === "admin"
                          const enabled = isRecoveryRole || !!buildPermissionMap(permissionsRows, option.value)[module.key]
                          const locked = isRecoveryRole || roleLocked(option.value)
                          const roleLabel = option.label
                          return (
                            <td key={option.value} className="px-4 py-3 text-center">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={enabled}
                                aria-label={`${module.label} para ${roleLabel}`}
                                title={isRecoveryRole ? "El rol Administrador siempre tiene acceso completo" : locked ? "No tienes permiso para cambiar este rol" : undefined}
                                onClick={() => updatePermission(option.value, module.key, !enabled)}
                                disabled={locked || busy}
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${enabled ? "bg-blue-600" : "bg-slate-300"}`}
                              >
                                <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${enabled ? "translate-x-5" : "translate-x-0.5"}`} />
                              </button>
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section aria-labelledby="users-title" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 id="users-title" className="text-base font-semibold text-slate-950">Usuarios</h2>
                <p className="mt-1 text-sm text-slate-500">{profiles.length === 1 ? "1 usuario registrado." : `${profiles.length} usuarios registrados.`} No hay registro público: las cuentas nuevas las crea un administrador.</p>
              </div>
              {profiles.length === 0 ? (
                <p className="px-5 py-12 text-center text-sm text-slate-500">No hay usuarios para mostrar.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {profiles.map((profile) => {
                    const selectId = `role-${profile.id}`
                    // ADR-001: nadie puede cambiar su propio rol desde la interfaz (la regla efectiva vive en RLS).
                    const isSelf = profile.id === user?.id
                    const locked = isSelf || !canManageRoles || (currentRole === "owner" && profile.role === "admin")
                    return (
                      <li key={profile.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">{profile.full_name || "Sin nombre"}{isSelf && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">Tú</span>}</p>
                          <p className="mt-0.5 break-all text-sm text-slate-500">{profile.email || "Sin email"}</p>
                        </div>
                        <div className="flex items-center gap-3 sm:w-56">
                          <label htmlFor={selectId} className="text-xs font-semibold text-slate-500">Rol</label>
                          <select
                            id={selectId}
                            value={profile.role}
                            onChange={(event) => updateRole(profile.id, event.target.value as RoleKey)}
                            disabled={locked || savingId === profile.id}
                            title={isSelf ? "No puedes cambiar tu propio rol" : undefined}
                            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:opacity-60"
                          >
                            {ROLE_OPTIONS.filter((option) => canEditAdminRole || option.value !== "admin" || profile.role === "admin").map((option) => (
                              <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                          </select>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
