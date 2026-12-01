"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { supabase } from "@/lib/supabase"
import LoadErrorState from "@/components/LoadErrorState"
import { useAuthSession } from "@/lib/useAuthSession"
import { canWriteModule } from "@/lib/writeAccess"
import { describeBackendError } from "@/lib/backendErrors"
import { clientLabel, equipmentLabel } from "@/lib/relations"

const statusStyles = {
  pendiente: "bg-amber-50 text-amber-700 ring-amber-200",
  en_proceso: "bg-blue-50 text-blue-700 ring-blue-200",
  completado: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  cancelado: "bg-rose-50 text-rose-700 ring-rose-200",
}

const statusNames = { pendiente: "Pendiente", en_proceso: "En proceso", completado: "Completado", cancelado: "Cancelado" }
const inputClass = "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"

function localDate(value) {
  if (!value) return "Sin programar"
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number)
  return new Date(year, month - 1, day).toLocaleDateString("es-UY", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
}

export default function TramiteDetalle() {
  const { id } = useParams()
  const { role: accessRole, permissions: accessPermissions } = useAuthSession()
  const canWrite = canWriteModule(accessRole, accessPermissions, "tramites")
  const router = useRouter()
  const [tramite, setTramite] = useState(null)
  const [form, setForm] = useState(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [loadFailed, setLoadFailed] = useState(false)
  const editButtonRef = useRef(null)

  const closeEditor = useCallback(() => {
    setEditing(false)
    window.setTimeout(() => editButtonRef.current?.focus(), 0)
  }, [])

  useEffect(() => {
    if (!editing) return undefined

    const previouslyFocused = document.activeElement
    const editButton = editButtonRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.setTimeout(() => document.querySelector('textarea[name="descripcion"]')?.focus(), 0)

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault()
        closeEditor()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      document.body.style.overflow = previousOverflow
      window.setTimeout(() => editButton?.focus() || previouslyFocused?.focus?.(), 0)
    }
  }, [closeEditor, editing])

  const load = useCallback(async () => {
    setLoading(true); setError(""); setLoadFailed(false)
    const { data, error: queryError } = await supabase
      .from("tramites")
      .select("*, equipos(id, marca, modelo, tipo, capacidad, ubicacion), clientes(id, nombre, email, telefono)")
      .eq("id", id).maybeSingle()
    if (queryError) setLoadFailed(true)
    if (!data && !queryError) router.replace("/tramites")
    if (data) {
      setTramite(data)
      setForm({ descripcion: data.descripcion || "", monto: data.monto ?? "", moneda: data.moneda || "UYU", fecha_programada: data.fecha_programada || "", estado: data.estado || "pendiente" })
    }
    setLoading(false)
  }, [id, router])

  useEffect(() => {
    if (!id) return undefined
    const timer = window.setTimeout(load, 0)
    return () => window.clearTimeout(timer)
  }, [id, load])

  const save = async (event) => {
    event.preventDefault(); setSaving(true); setError("")
    const payload = { ...form, monto: form.monto === "" ? null : Number(form.monto), fecha_programada: form.fecha_programada || null }
    const { data, error: updateError } = await supabase.from("tramites").update(payload).eq("id", id).select("*").single()
    if (updateError) setError(describeBackendError(updateError, { validation: "Revisa los datos: el monto no puede ser negativo y el estado y la moneda son obligatorios." }).message)
    if (data) { setTramite((previous) => ({ ...previous, ...data })); closeEditor() }
    setSaving(false)
  }

  if (loading) return <div className="grid min-h-[50vh] place-items-center"><span className="h-9 w-9 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" /></div>
  if (loadFailed && !tramite) return <LoadErrorState title="No se pudo cargar el servicio" description="Revisa tu conexión o tus permisos e inténtalo nuevamente." backHref="/tramites" backLabel="Volver a servicios" onRetry={() => void load()} />
  if (!tramite || !form) return null

  const isMaintenance = tramite.tipo === "mantenimiento"
  const status = statusStyles[tramite.estado] || statusStyles.pendiente
  const amount = tramite.monto !== null && tramite.monto !== undefined && tramite.monto !== "" ? new Intl.NumberFormat("es-UY", { style: "currency", currency: tramite.moneda || "UYU", maximumFractionDigits: 0 }).format(Number(tramite.monto)) : "Sin importe"

  return <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
    <div className="mb-7 flex flex-col gap-5 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-start gap-3">
        <Link href="/tramites" aria-label="Volver a servicios" className="mt-1 grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"><svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" /></svg></Link>
        <div><p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-blue-600">{isMaintenance ? "Mantenimiento" : "Abono"}</p><h1 className="text-3xl font-bold tracking-tight text-slate-950">Detalle del servicio</h1><p className="mt-1.5 text-sm text-slate-500">Gestiona su programación, importe y estado.</p></div>
      </div>
      <button ref={editButtonRef} type="button" hidden={!canWrite} onClick={() => { setError(""); setEditing(true) }} className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 sm:w-auto">Editar servicio</button>
    </div>
    {error && <p role="alert" className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
    <section className="mb-6 grid gap-3 sm:grid-cols-3">
      <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-medium text-slate-500">Estado actual</p><span className={`mt-3 inline-flex rounded-full px-3 py-1 text-sm font-semibold ring-1 ${status}`}>{statusNames[tramite.estado] || "Pendiente"}</span></article>
      <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-medium text-slate-500">Fecha programada</p><p className="mt-2 text-sm font-semibold capitalize text-slate-900">{localDate(tramite.fecha_programada)}</p></article>
      <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-medium text-slate-500">Importe</p><p className="mt-2 text-xl font-bold tracking-tight text-slate-900">{amount}</p></article>
    </section>
    <div className="grid gap-6 lg:grid-cols-[1.25fr_.75fr]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="text-lg font-semibold text-slate-950">Información del servicio</h2><dl className="mt-5 divide-y divide-slate-100"><div className="py-4 first:pt-0"><dt className="text-sm text-slate-500">Descripción</dt><dd className="mt-1 text-sm leading-6 text-slate-800">{tramite.descripcion || "Sin descripción registrada."}</dd></div><div className="py-4"><dt className="text-sm text-slate-500">Tipo</dt><dd className="mt-1 text-sm font-medium text-slate-900">{isMaintenance ? "Mantenimiento" : "Abono"}</dd></div></dl></section>
      <aside className="space-y-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-medium text-slate-500">Cliente</p>{tramite.clientes ? <Link href={`/clientes/${tramite.clientes.id}`} className="mt-1 block font-semibold text-slate-950 hover:text-blue-600">{tramite.clientes.nombre}</Link> : <p className="mt-1 text-sm text-slate-600">{clientLabel(tramite)}</p>}<p className="mt-2 text-sm text-slate-500">{tramite.clientes?.email || tramite.clientes?.telefono || "Sin contacto registrado"}</p></section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-medium text-slate-500">Equipo</p>{tramite.equipos ? <><Link href={`/equipos/${tramite.equipos.id}`} className="mt-1 block font-semibold text-slate-950 hover:text-blue-600">{tramite.equipos.marca} {tramite.equipos.modelo}</Link><p className="mt-2 text-sm text-slate-500">{[tramite.equipos.ubicacion, tramite.equipos.capacidad].filter(Boolean).join(" · ") || "Sin datos adicionales"}</p></> : <p className="mt-1 text-sm text-slate-600">{equipmentLabel(tramite)}</p>}</section>
      </aside>
    </div>
    {editing && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/35 p-4" role="dialog" aria-modal="true" aria-label="Editar servicio"><form onSubmit={save} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"><div className="mb-5 flex items-start justify-between"><div><h2 className="text-xl font-bold text-slate-950">Editar servicio</h2><p className="mt-1 text-sm text-slate-500">Actualiza la programación, el importe o el estado.</p>{error && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}</div><button type="button" onClick={closeEditor} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Cerrar"><svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" /></svg></button></div><label className="block text-sm font-medium text-slate-700">Descripción<textarea className={inputClass} name="descripcion" rows="3" value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} /></label><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium text-slate-700">Importe<input className={inputClass} type="number" min="0" step="0.01" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} /></label><label className="block text-sm font-medium text-slate-700">Moneda<select className={inputClass} value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })}><option value="UYU">UYU</option><option value="USD">USD</option></select></label></div><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium text-slate-700">Fecha programada<input className={inputClass} type="date" value={form.fecha_programada} onChange={(e) => setForm({ ...form, fecha_programada: e.target.value })} /></label><label className="block text-sm font-medium text-slate-700">Estado<select className={inputClass} value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>{Object.entries(statusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div><div className="mt-6 flex justify-end gap-3"><button type="button" onClick={closeEditor} className="min-h-11 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancelar</button><button type="submit" disabled={saving} className="min-h-11 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{saving ? "Guardando…" : "Guardar cambios"}</button></div></form></div>}
  </div>
}
