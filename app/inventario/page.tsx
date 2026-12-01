"use client"

import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { supabase } from "@/lib/supabase"
import Notice from "@/components/Notice"
import { useAuthSession } from "@/lib/useAuthSession"
import { canWriteModule } from "@/lib/writeAccess"
import { describeBackendError } from "@/lib/backendErrors"

type Part = { id: string; nombre: string; codigo: string | null; categoria: string | null; stock_actual: number; stock_minimo: number; unidad: string | null }
type Movement = { id: string; repuesto_id: string; tipo: "ingreso" | "salida" | "ajuste"; cantidad: number; motivo: string | null; usuario: string | null; fecha_movimiento: string | null; created_at: string | null }

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Con la propuesta SQL de Codex, `usuario` guarda auth.uid(). Los registros
// anteriores guardan texto libre ("Operador"). Solo el propio usuario puede
// resolverse a nombre sin leer profiles ajenos.
function movementAuthor(usuario: string | null, currentUserId: string | undefined) {
  if (!usuario) return null
  if (currentUserId && usuario === currentUserId) return "Tú"
  if (UUID_PATTERN.test(usuario)) return "Otro usuario"
  return usuario
}
type PartForm = { nombre: string; codigo: string; categoria: string; stockActual: string; stockMinimo: string; unidad: string }

const emptyPartForm: PartForm = { nombre: "", codigo: "", categoria: "", stockActual: "0", stockMinimo: "1", unidad: "unidades" }
const isLowStock = (part: Part) => Number(part.stock_actual) <= Number(part.stock_minimo)

function PartIcon({ className = "h-5 w-5" }: { className?: string }) {
  return <svg aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="m12 3 7 4v8l-7 4-7-4V7l7-4Z" /><path d="m5 7 7 4 7-4M12 11v8" /></svg>
}

export default function InventarioPage() {
  const [parts, setParts] = useState<Part[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [filter, setFilter] = useState("todos")
  const [form, setForm] = useState({ repuestoId: "", tipo: "ingreso", cantidad: "1", motivo: "" })
  const [partForm, setPartForm] = useState<PartForm>(emptyPartForm)
  const [saving, setSaving] = useState(false)
  const [savingPart, setSavingPart] = useState(false)
  const [showPartForm, setShowPartForm] = useState(false)
  const [notice, setNotice] = useState("")
  const { user, displayName, role, permissions } = useAuthSession()
  const canWrite = canWriteModule(role, permissions, "repuestos")
  const pendingIntent = useRef<{ key: string; signature: string } | null>(null)

  const loadInventory = useCallback(async () => {
    setLoading(true)
    const [partsResult, movementsResult] = await Promise.all([
      supabase.from("repuestos").select("id, nombre, codigo, categoria, stock_actual, stock_minimo, unidad").eq("activo", true).order("nombre"),
      supabase.from("movimientos_repuestos").select("id, repuesto_id, tipo, cantidad, motivo, usuario, fecha_movimiento, created_at").order("created_at", { ascending: false }).limit(12),
    ])
    if (partsResult.error) {
      setError("No se pudo cargar el inventario. Intenta actualizar nuevamente.")
      setParts([])
      setMovements([])
    } else {
      setError(movementsResult.error ? "Se cargó el stock, pero no el historial de movimientos." : "")
      setParts((partsResult.data || []) as Part[])
      setMovements((movementsResult.data || []) as Movement[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => { void loadInventory() })
    return () => window.cancelAnimationFrame(frame)
  }, [loadInventory])

  const lowStock = useMemo(() => parts.filter(isLowStock), [parts])
  const visibleParts = useMemo(() => parts.filter((part) => filter === "todos" || (filter === "bajo" ? isLowStock(part) : !isLowStock(part))), [parts, filter])
  const partById = useMemo(() => new Map(parts.map((part) => [part.id, part])), [parts])

  async function registerMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    setNotice("")
    const quantity = Number(form.cantidad)
    if (!form.repuestoId || !Number.isInteger(quantity) || quantity <= 0 || quantity > 2147483647) {
      setError("Selecciona un repuesto e ingresa una cantidad entera mayor a cero.")
      return
    }
    const part = partById.get(form.repuestoId)
    if (form.tipo === "salida" && part && quantity > Number(part.stock_actual)) {
      setError(`Stock insuficiente. Hay ${part.stock_actual} ${part.unidad || "unidades"} disponibles.`)
      return
    }
    const motivo = form.motivo.trim() || (form.tipo === "ingreso" ? "Ingreso de inventario" : form.tipo === "salida" ? "Consumo de inventario" : "Ajuste de inventario")
    // Idempotencia (contrato Codex): una clave por intención. Reintentar el mismo
    // movimiento reutiliza la clave y el servidor devuelve el registro original.
    const signature = JSON.stringify([form.repuestoId, form.tipo, quantity, motivo])
    if (!pendingIntent.current || pendingIntent.current.signature !== signature) {
      pendingIntent.current = { key: crypto.randomUUID(), signature }
    }
    const params = {
      p_repuesto_id: form.repuestoId,
      p_tipo: form.tipo,
      p_cantidad: quantity,
      p_motivo: motivo,
      p_referencia_tipo: form.tipo === "ingreso" ? "compra" : "manual",
      p_referencia_id: null,
      p_equipo_id: null,
      p_cliente_id: null,
      // Ignorado por el backend nuevo (usa auth.uid()); se conserva por compatibilidad.
      p_usuario: displayName || user?.email || null,
    }
    setSaving(true)
    let rpcError: unknown = null
    let idempotent = true
    try {
      let result = await supabase.rpc("registrar_movimiento_repuesto", { ...params, p_idempotency_key: pendingIntent.current.key })
      if (result.error?.code === "PGRST202") {
        // Backend sin el parámetro nuevo: la función no se ejecutó, se repite una sola vez sin clave.
        idempotent = false
        result = await supabase.rpc("registrar_movimiento_repuesto", params)
      }
      rpcError = result.error
    } catch (caught) {
      rpcError = caught
    } finally {
      setSaving(false)
    }
    if (rpcError) {
      const described = describeBackendError(rpcError, {
        validation: "El movimiento no cumple las reglas de stock (cantidad, tipo o repuesto inactivo).",
        conflict: "Este intento ya se registró con otros datos. Revisa los últimos movimientos antes de continuar.",
        fallback: "No se pudo registrar el movimiento.",
      })
      if (described.kind === "conflict") pendingIntent.current = null
      const retryHint = described.kind === "network"
        ? idempotent ? " Puedes reintentar: no se duplicará." : " No reintentes hasta confirmar el stock en el historial."
        : ""
      setError(described.message + retryHint)
      return
    }
    pendingIntent.current = null
    setForm({ repuestoId: form.repuestoId, tipo: "ingreso", cantidad: "1", motivo: "" })
    setNotice(`Movimiento registrado: ${form.tipo} de ${quantity} ${part?.unidad || "unidades"}${part ? ` de ${part.nombre}` : ""}.`)
    await loadInventory()
  }

  async function createPart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    setNotice("")
    const stockActual = Number(partForm.stockActual)
    const stockMinimo = Number(partForm.stockMinimo)
    if (!partForm.nombre.trim() || !Number.isInteger(stockActual) || stockActual < 0 || !Number.isInteger(stockMinimo) || stockMinimo < 0) {
      setError("Ingresa un nombre y valores de stock enteros (iguales o mayores a cero).")
      return
    }
    setSavingPart(true)
    let insertError: unknown = null
    try {
    const { error: insertResultError } = await supabase.from("repuestos").insert({
      nombre: partForm.nombre.trim(),
      codigo: partForm.codigo.trim() || null,
      categoria: partForm.categoria.trim() || null,
      stock_actual: stockActual,
      stock_minimo: stockMinimo,
      unidad: partForm.unidad.trim() || "unidades",
      activo: true,
    })
    insertError = insertResultError
    } catch {
      insertError = { name: "TypeError", message: "network" }
    } finally {
      setSavingPart(false)
    }
    if (insertError) {
      setError(describeBackendError(insertError, { validation: "Revisa nombre y valores de stock (enteros, mayores o iguales a cero).", conflict: "Ya existe un repuesto con ese código.", fallback: "No se pudo crear el repuesto." }).message)
      return
    }
    setNotice(`Repuesto «${partForm.nombre.trim()}» creado.`)
    setPartForm(emptyPartForm)
    setShowPartForm(false)
    await loadInventory()
  }

  return <div className="mx-auto max-w-[1240px] px-5 py-7 text-slate-900 sm:px-8 lg:py-10">
    <header className="mb-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-start"><div><p className="mb-2 text-sm font-semibold text-blue-600">Gestión de repuestos</p><h1 className="text-3xl font-bold tracking-[-.045em]">Inventario</h1><p className="mt-2 text-[15px] text-slate-500">Stock, movimientos y alertas de los componentes de servicio.</p></div><div className="flex flex-wrap gap-3"><button type="button" hidden={!canWrite} onClick={() => setShowPartForm((current) => !current)} className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700">{showPartForm ? "Cancelar alta" : "+ Nuevo repuesto"}</button><button type="button" onClick={() => void loadInventory()} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Actualizar datos</button></div></header>
    <section className="mb-6 grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-3"><Metric title="Repuestos activos" value={parts.length} tone="blue" /><Metric title="Stock bajo" value={lowStock.length} tone="amber" /><Metric title="Movimientos recientes" value={movements.length} tone="emerald" /></section>
    {error && <Notice tone="error" className="mb-5" action={<button type="button" onClick={() => void loadInventory()} className="font-semibold underline-offset-4 hover:underline">Reintentar</button>}>{error}</Notice>}
    {notice && !error && <Notice tone="success" className="mb-5" action={<button type="button" onClick={() => setNotice("")} className="font-semibold underline-offset-4 hover:underline">Cerrar</button>}>{notice}</Notice>}
    {showPartForm && <section className="mb-6 rounded-xl border border-blue-100 bg-white p-5"><div><h2 className="font-semibold">Dar de alta un repuesto</h2><p className="mt-1 text-sm text-slate-500">El stock inicial quedará disponible de inmediato y será evaluado contra su mínimo.</p></div><form onSubmit={createPart} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><Field label="Nombre *"><input required value={partForm.nombre} onChange={(event) => setPartForm({ ...partForm, nombre: event.target.value })} className={inputClass} placeholder="Ej. Filtro de aire" /></Field><Field label="Código"><input value={partForm.codigo} onChange={(event) => setPartForm({ ...partForm, codigo: event.target.value })} className={inputClass} placeholder="FIL-001" /></Field><Field label="Categoría"><input value={partForm.categoria} onChange={(event) => setPartForm({ ...partForm, categoria: event.target.value })} className={inputClass} placeholder="Filtros" /></Field><Field label="Stock inicial *"><input min="0" step="1" inputMode="numeric" required type="number" value={partForm.stockActual} onChange={(event) => setPartForm({ ...partForm, stockActual: event.target.value })} className={inputClass} /></Field><Field label="Stock mínimo *"><input min="0" step="1" inputMode="numeric" required type="number" value={partForm.stockMinimo} onChange={(event) => setPartForm({ ...partForm, stockMinimo: event.target.value })} className={inputClass} /></Field><Field label="Unidad"><input value={partForm.unidad} onChange={(event) => setPartForm({ ...partForm, unidad: event.target.value })} className={inputClass} placeholder="unidades" /></Field><div className="sm:col-span-2 lg:col-span-3"><button disabled={savingPart} className="min-h-11 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60">{savingPart ? "Guardando…" : "Crear repuesto"}</button></div></form></section>}
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,.6fr)]">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4"><div><h2 className="font-semibold">Stock de repuestos</h2><p className="mt-1 text-sm text-slate-500">Existencias actuales y su mínimo de reposición.</p></div><select aria-label="Filtrar stock" value={filter} onChange={(event) => setFilter(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"><option value="todos">Todo el stock</option><option value="bajo">Stock bajo</option><option value="disponible">Disponible</option></select></div>
      {loading ? <p className="py-16 text-center text-sm text-slate-500">Cargando inventario…</p> : visibleParts.length === 0 ? <div className="px-6 py-16 text-center text-sm text-slate-500"><p>No hay repuestos para este filtro.</p>{parts.length === 0 && canWrite && <button type="button" onClick={() => setShowPartForm(true)} className="mt-4 font-semibold text-blue-700 hover:text-blue-800">Crear el primer repuesto</button>}</div> : <div className="divide-y divide-slate-100">{visibleParts.map((part) => { const critical = isLowStock(part); return <article key={part.id} className="flex items-center gap-4 p-5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700"><PartIcon /></span><div className="min-w-0 flex-1"><p className="truncate font-semibold">{part.nombre}</p><p className="mt-1 text-xs text-slate-500">{part.codigo || "Sin código"} · {part.categoria || "Sin categoría"}</p></div><div className="text-right"><p className="font-semibold text-slate-800">{part.stock_actual} <span className="text-xs font-medium text-slate-500">{part.unidad || "u."}</span></p><p className="mt-1 text-xs text-slate-400">Mínimo: {part.stock_minimo}</p></div><span className={`hidden rounded-full px-2.5 py-1 text-xs font-bold sm:block ${critical ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{critical ? "Reponer" : "Disponible"}</span></article> })}</div>}</section>
      <aside className="space-y-6">{!canWrite && <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">Tu rol puede consultar el stock, pero no registrar movimientos.</p>}<section hidden={!canWrite} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Registrar movimiento</h2><p className="mt-1 text-sm text-slate-500">Actualiza el stock de forma trazable.</p><form onSubmit={registerMovement} className="mt-5 space-y-3"><Field label="Repuesto"><select value={form.repuestoId} onChange={(event) => setForm({ ...form, repuestoId: event.target.value })} className={inputClass}><option value="">Seleccionar repuesto</option>{parts.map((part) => <option key={part.id} value={part.id}>{part.nombre}</option>)}</select></Field><div className="grid grid-cols-2 gap-3"><Field label="Tipo"><select value={form.tipo} onChange={(event) => setForm({ ...form, tipo: event.target.value })} className={inputClass}><option value="ingreso">Ingreso</option><option value="salida">Salida</option><option value="ajuste">Ajuste</option></select></Field><Field label="Cantidad"><input min="1" step="1" inputMode="numeric" type="number" value={form.cantidad} onChange={(event) => setForm({ ...form, cantidad: event.target.value })} className={inputClass} /></Field></div><Field label="Motivo"><input value={form.motivo} onChange={(event) => setForm({ ...form, motivo: event.target.value })} placeholder="Compra, ajuste o consumo" className={inputClass} /></Field><button disabled={saving || !parts.length} className="min-h-11 w-full rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">{saving ? "Guardando…" : "Registrar movimiento"}</button></form></section>
      <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Últimos movimientos</h2><div className="mt-4 space-y-3">{movements.length === 0 ? <p className="text-sm text-slate-500">Aún no hay movimientos.</p> : movements.map((movement) => <div key={movement.id} className="flex gap-3"><span className={`mt-1.5 h-2.5 w-2.5 rounded-full ${movement.tipo === "salida" ? "bg-rose-500" : movement.tipo === "ingreso" ? "bg-emerald-500" : "bg-amber-500"}`} /><div className="min-w-0"><p className="truncate text-sm font-semibold">{partById.get(movement.repuesto_id)?.nombre || "Repuesto"}</p><p className="mt-0.5 text-xs text-slate-500"><span className="capitalize">{movement.tipo}</span> · {movement.cantidad} · {movement.motivo || "Sin detalle"}</p><p className="mt-0.5 text-[11px] text-slate-400">{[(movement.fecha_movimiento || movement.created_at) ? new Date(movement.fecha_movimiento || movement.created_at || "").toLocaleString("es-UY", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null, movementAuthor(movement.usuario, user?.id)].filter(Boolean).join(" · ")}</p></div></div>)}</div></section></aside>
    </div>
  </div>
}

const inputClass = "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition-colors focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="block text-sm font-medium text-slate-700">{label}{children}</label> }
function Metric({ title, value, tone }: { title: string; value: number; tone: "blue" | "amber" | "emerald" }) { const tones = { blue: "text-blue-700", amber: "text-amber-700", emerald: "text-emerald-700" }; return <article className="bg-white p-5"><div className={`flex items-center gap-2 text-sm font-medium ${tones[tone]}`}><PartIcon className="h-4 w-4" /><span>{title}</span></div><p className="mt-3 text-2xl font-semibold tracking-[-.04em] text-slate-950">{value}</p></article> }
