"use client"

import { useCallback, useRef, useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabase"
import Notice from "@/components/Notice"
import { useAuthSession } from "@/lib/useAuthSession"
import { canWriteModule } from "@/lib/writeAccess"
import { describeBackendError } from "@/lib/backendErrors"
import { formatLocalDate } from "@/lib/dates"
import { equipmentLabel } from "@/lib/relations"
import { useModalBehavior } from "@/lib/useModalBehavior"
import Link from "next/link"
import QRCodeComponent from "@/components/QRCodeComponent"
import { CIUDADES_URUGUAY } from "@/lib/uruguayCities"
import { MAX_IMPORT_BYTES, analyzeClientCsv, buildClientCsv, decodeCsvBytes } from "@/lib/clientCsv"

export default function Clientes() {
  const router = useRouter()
  const fileInputRef = useRef(null)
  const { role: accessRole, permissions: accessPermissions } = useAuthSession()
  const canWrite = canWriteModule(accessRole, accessPermissions, "clientes")
  const [clientes, setClientes] = useState([])
  const [equiposByCliente, setEquiposByCliente] = useState({})
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("todo")
  const [cityFilter, setCityFilter] = useState("todas")
  const [actionMenuId, setActionMenuId] = useState(null)
  const [selectedClientId, setSelectedClientId] = useState(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [showEquiposModal, setShowEquiposModal] = useState(false)
  const [showMantenimientosModal, setShowMantenimientosModal] = useState(false)
  const [equiposDetalle, setEquiposDetalle] = useState([])
  const [tramitesDetalle, setTramitesDetalle] = useState([])
  const [formData, setFormData] = useState({
    nombre: "",
    email: "",
    telefono: "",
    direccion: "",
    ciudad: "",
    latitud: "",
    longitud: "",
  })
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState("")
  const [formError, setFormError] = useState("")
  const [importing, setImporting] = useState(false)
  const [bulkMessage, setBulkMessage] = useState("")
  const [bulkError, setBulkError] = useState("")
  const [importReview, setImportReview] = useState(null)
  const [formTouched, setFormTouched] = useState(false)
  const [unsavedWarning, setUnsavedWarning] = useState(false)
  const [importReport, setImportReport] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [showCitySuggestions, setShowCitySuggestions] = useState(false)
  const rowsPerPage = 5

  const toNullableNumber = (value) => {
    const normalized = String(value || "").replace(",", ".").trim()
    if (!normalized) return null
    const parsed = Number(normalized)
    return Number.isFinite(parsed) ? parsed : null
  }

  const getInitials = (name) => {
    if (!name) return "CL"
    const parts = name.trim().split(" ").filter(Boolean)
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase()
  }

  const avatarPalette = ["#5ca7d6", "#6e9ad1", "#7fb8a4", "#92a7cb", "#8dbdcf", "#9bb0d8"]
  const getAvatarColor = (value) => {
    const key = String(value || "").split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
    return avatarPalette[key % avatarPalette.length]
  }

  const normalizeClient = useCallback((client) => ({
    ...client,
    contacto: client.contacto || client.responsable || client.referente || client.nombre,
    status: client.estado || "activo",
  }), [])

  const cargarClientes = useCallback(async () => {
    try {
      setLoading(true)
      setLoadError("")
      const [clientesRes, equiposRes] = await Promise.all([
        supabase.from("clientes").select("*").order("created_at", { ascending: false }),
        supabase.from("equipos").select("id, cliente_id"),
      ])

      if (clientesRes.error || equiposRes.error) {
        setLoadError("No se pudieron cargar los clientes. Revisa la conexión e inténtalo nuevamente.")
        setEquiposByCliente({})
        setClientes([])
        return
      }

      const equiposMap = (equiposRes.data || []).reduce((acc, equipo) => {
        const key = String(equipo.cliente_id || "")
        acc[key] = (acc[key] || 0) + 1
        return acc
      }, {})

      setEquiposByCliente(equiposMap)
      setClientes((clientesRes.data || []).map((c, idx) => normalizeClient(c, idx)))
    } finally {
      setLoading(false)
    }
  }, [normalizeClient])

  useEffect(() => {
    cargarClientes()
  }, [cargarClientes])


  const filtrados = clientes.filter((c) => {
    const matchesSearch =
      c.nombre?.toLowerCase().includes(search.toLowerCase()) ||
      c.contacto?.toLowerCase().includes(search.toLowerCase()) ||
      c.email?.toLowerCase().includes(search.toLowerCase()) ||
      c.telefono?.includes(search) ||
      c.ciudad?.toLowerCase().includes(search.toLowerCase()) ||
      c.rut?.toLowerCase().includes(search.toLowerCase()) ||
      c.identificador_fiscal?.toLowerCase().includes(search.toLowerCase())

    const matchesStatus =
      statusFilter === "todo"
        ? true
        : statusFilter === "activos"
          ? c.status === "activo"
          : statusFilter === "inactivos"
            ? c.status === "inactivo"
            : c.status === "suspendido"

    const matchesCity = cityFilter === "todas" || (c.ciudad || "").toLowerCase() === cityFilter

    return matchesSearch && matchesStatus && matchesCity
  })

  const clientMetrics = {
    total: clientes.length,
    active: clientes.filter((client) => client.status === "activo").length,
    inactive: clientes.filter((client) => client.status === "inactivo").length,
    suspended: clientes.filter((client) => client.status === "suspendido").length,
  }
  const cityOptions = [...new Set(clientes.map((client) => client.ciudad).filter(Boolean))].sort()

  const totalPages = Math.max(1, Math.ceil(filtrados.length / rowsPerPage))
  const currentPageSafe = Math.min(currentPage, totalPages)
  const startIndex = (currentPageSafe - 1) * rowsPerPage
  const endIndex = Math.min(startIndex + rowsPerPage, filtrados.length)
  const pageRows = filtrados.slice(startIndex, endIndex)

  // La fila seleccionada se deriva: si el filtro la oculta, se usa la primera visible.
  const selectedClient = filtrados.find((c) => String(c.id) === String(selectedClientId)) || filtrados[0] || null
  const selectedId = selectedClient?.id ?? null

  const handleExport = () => {
    const blob = new Blob([buildClientCsv(filtrados)], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `clientes-powercool-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    setBulkError("")
    setBulkMessage(`Exportaste ${filtrados.length} cliente${filtrados.length === 1 ? "" : "s"}${filtrados.length !== clientes.length ? " (según los filtros aplicados)" : ""}.`)
  }

  const handleImportClick = () => {
    setBulkMessage("")
    setBulkError("")
    setImportReport(null)
    fileInputRef.current?.click()
  }

  // Paso 1: leer y analizar. No escribe nada hasta que el usuario confirma.
  const handleImportFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    setBulkMessage("")
    setBulkError("")
    setImportReport(null)
    if (file.size > MAX_IMPORT_BYTES) {
      setBulkError(`El archivo pesa ${(file.size / 1024 / 1024).toFixed(1)} MB. El máximo es 1 MB; divídelo en partes.`)
      return
    }
    try {
      const { text, encoding } = decodeCsvBytes(await file.arrayBuffer())
      const analysis = analyzeClientCsv(text, clientes)
      if (analysis.fatal) {
        setBulkError(`No se puede importar «${file.name}»: ${analysis.fatal}`)
        return
      }
      setImportReview({ fileName: file.name, encoding, ...analysis })
    } catch {
      setBulkError("No se pudo leer el archivo. Verifica que sea un CSV.")
    }
  }

  // Paso 2: solo agrega clientes nuevos, en lotes. Si un lote falla, se reintenta fila
  // por fila para informar exactamente qué filas no se guardaron (fallo parcial).
  const confirmImport = async () => {
    if (!importReview?.valid.length) return
    setImporting(true)
    const rows = importReview.valid
    const failures = []
    let imported = 0
    let stopped = ""
    for (let start = 0; start < rows.length && !stopped; start += 100) {
      const batch = rows.slice(start, start + 100)
      const { error } = await supabase.from("clientes").insert(batch.map((row) => row.client))
      if (!error) { imported += batch.length; continue }
      const batchProblem = describeBackendError(error)
      if (["denied", "session", "network"].includes(batchProblem.kind)) {
        stopped = batchProblem.message
        failures.push(...rows.slice(start).map((row) => ({ line: row.line, reason: batchProblem.message })))
        break
      }
      for (const row of batch) {
        const { error: rowError } = await supabase.from("clientes").insert([row.client])
        if (rowError) failures.push({ line: row.line, reason: describeBackendError(rowError, { validation: "datos no aceptados por el sistema" }).message })
        else imported += 1
      }
    }
    setImporting(false)
    setImportReport({ fileName: importReview.fileName, imported, failures, skipped: importReview.issues.length, stopped })
    setImportReview(null)
    if (imported) await cargarClientes()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError("")
    setSaving(true)

    let error
    const payload = {
      ...formData,
      latitud: toNullableNumber(formData.latitud),
      longitud: toNullableNumber(formData.longitud),
    }

    if (editingId) {
      // Update existing cliente
      const result = await supabase
        .from("clientes")
        .update(payload)
        .eq("id", editingId)
      error = result.error
    } else {
      // Insert new cliente
      const result = await supabase
        .from("clientes")
        .insert([payload])
      error = result.error
    }

    if (!error) {
      setShowModal(false)
      setEditingId(null)
      setFormData({ nombre: "", email: "", telefono: "", direccion: "", ciudad: "", latitud: "", longitud: "" })
      setBulkMessage(editingId ? "Cliente actualizado." : "Cliente creado.")
      cargarClientes()
    } else {
      setFormError(describeBackendError(error, { validation: "Revisa los datos del cliente." }).message)
    }
    setSaving(false)
  }

  const handleChange = (e) => {
    setFormTouched(true)
    setUnsavedWarning(false)
    setFormData({ ...formData, [e.target.name]: e.target.value })
  }

  const filteredCities = CIUDADES_URUGUAY
    .filter((city, index, arr) => arr.indexOf(city) === index)
    .filter((city) => city.toLowerCase().includes((formData.ciudad || "").toLowerCase().trim()))
    .slice(0, 8)

  const handleSelectCity = (city) => {
    setFormData((prev) => ({ ...prev, ciudad: city }))
    setShowCitySuggestions(false)
  }

  const handleEdit = (cliente) => {
    setEditingId(cliente.id)
    setFormTouched(false)
    setUnsavedWarning(false)
    setFormData({
      nombre: cliente.nombre || "",
      email: cliente.email || "",
      telefono: cliente.telefono || "",
      direccion: cliente.direccion || "",
      ciudad: cliente.ciudad || "",
      latitud: cliente.latitud ?? "",
      longitud: cliente.longitud ?? "",
    })
    setShowModal(true)
  }

  const handleCloseModal = () => {
    setFormTouched(false)
    setUnsavedWarning(false)
    setShowModal(false)
    setEditingId(null)
    setFormData({ nombre: "", email: "", telefono: "", direccion: "", ciudad: "", latitud: "", longitud: "" })
  }

  const cargarEquipos = async (clienteId) => {
    try {
      let { data, error } = await supabase
        .from("equipos")
        .select("*")
        .eq("cliente_id", clienteId)
        .order("created_at", { ascending: false })

      if (error) {
        // Compatibilidad con esquemas antiguos sin created_at.
        const fallbackRes = await supabase
          .from("equipos")
          .select("*")
          .eq("cliente_id", clienteId)

        data = fallbackRes.data
      }

      setEquiposDetalle(data || [])
    } catch (error) {
      console.error("Error cargando equipos:", error)
    }
  }

  const cargarTramites = async (clienteId) => {
    try {
      let { data, error } = await supabase
        .from("tramites")
        .select("*, equipos(marca, modelo)")
        .eq("cliente_id", clienteId)
        .order("created_at", { ascending: false })

      if (error) {
        // Compatibilidad con esquemas antiguos sin created_at.
        const fallbackRes = await supabase
          .from("tramites")
          .select("*, equipos(marca, modelo)")
          .eq("cliente_id", clienteId)

        data = fallbackRes.data
      }

      setTramitesDetalle(data || [])
    } catch (error) {
      console.error("Error cargando servicios:", error)
    }
  }

  const handleVerInstalaciones = async (clienteId) => {
    await cargarEquipos(clienteId)
    setShowEquiposModal(true)
  }

  const handleVerMantenimientos = async (clienteId) => {
    await cargarTramites(clienteId)
    setShowMantenimientosModal(true)
  }

  // Escape no descarta lo escrito: solo «Cancelar» o la X lo hacen.
  useModalBehavior(showModal, () => (formTouched ? setUnsavedWarning(true) : handleCloseModal()))
  useModalBehavior(Boolean(importReview) && !importing, () => setImportReview(null))
  useModalBehavior(showEquiposModal, () => setShowEquiposModal(false))
  useModalBehavior(showMantenimientosModal, () => setShowMantenimientosModal(false))

  return (
    <div className="client-directory mx-auto max-w-[1260px] px-4 py-7 text-slate-900 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-[-.04em] text-slate-950">Clientes</h1>
          <p className="mt-2 text-sm text-slate-500 sm:text-base">Administra todos tus clientes y su información.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={handleExport} className="inline-flex h-11 items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 text-sm font-semibold text-blue-700 transition hover:bg-blue-50" title="Exportar clientes filtrados a CSV">
            <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Exportar CSV
          </button>
          <button type="button" hidden={!canWrite} onClick={() => { setFormError(""); setFormTouched(false); setUnsavedWarning(false); setShowModal(true) }} className="inline-flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700">
            <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" strokeLinecap="round" /></svg>
            Nuevo cliente
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-7 xl:grid-cols-4">
        {[
          { label: "Total clientes", value: clientMetrics.total, detail: `Mostrando ${filtrados.length}`, tone: "text-blue-600 bg-blue-50", icon: "users" },
          { label: "Activos", value: clientMetrics.active, detail: clientMetrics.total ? `${Math.round((clientMetrics.active / clientMetrics.total) * 100)}% del total` : "Sin registros", tone: "text-emerald-600 bg-emerald-50", icon: "check" },
          { label: "Inactivos", value: clientMetrics.inactive, detail: clientMetrics.total ? `${Math.round((clientMetrics.inactive / clientMetrics.total) * 100)}% del total` : "Sin registros", tone: "text-amber-600 bg-amber-50", icon: "clock" },
          { label: "Suspendidos", value: clientMetrics.suspended, detail: clientMetrics.total ? `${Math.round((clientMetrics.suspended / clientMetrics.total) * 100)}% del total` : "Sin registros", tone: "text-rose-600 bg-rose-50", icon: "close" },
        ].map((metric) => <div key={metric.label} className="flex min-h-20 items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:min-h-32 sm:px-5 sm:py-4"><span className={`hidden h-14 w-14 shrink-0 place-items-center rounded-full sm:grid ${metric.tone}`}><svg aria-hidden="true" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">{metric.icon === "users" && <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m15-9a4 4 0 1 0-3-6.65M21 21v-2a4 4 0 0 0-3-3.87" strokeLinecap="round" strokeLinejoin="round" />}{metric.icon === "check" && <path d="m8 12 2.5 2.5L16 9m5 3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" strokeLinecap="round" strokeLinejoin="round" />}{metric.icon === "clock" && <path d="M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" strokeLinecap="round" strokeLinejoin="round" />}{metric.icon === "close" && <path d="m9 9 6 6m0-6-6 6m12-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" strokeLinecap="round" strokeLinejoin="round" />}</svg></span><div><p className="text-2xl font-bold tracking-[-.04em] text-slate-950 sm:text-3xl">{loadError ? <span className="text-slate-300" title="Sin datos">—</span> : metric.value}</p><p className="mt-1 text-sm font-semibold text-slate-700">{metric.label}</p><p className="mt-1 text-xs text-slate-500 sm:mt-2">{loadError ? "Sin datos" : metric.detail}</p></div></div>)}
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={handleImportFile}
        />
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-5 py-4">
          <div className="relative min-w-[240px] flex-1">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg className="h-4 w-4 text-[#8ea3be]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input
            type="text"
            aria-label="Buscar clientes"
            placeholder="Buscar cliente, contacto o empresa..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setCurrentPage(1) }}
            className="block h-11 w-full rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-3 text-sm text-slate-700 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </div>
          <select aria-label="Filtrar por estado" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setCurrentPage(1) }} className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-500"><option value="todo">Estado: Todos</option><option value="activos">Estado: Activos</option><option value="inactivos">Estado: Inactivos</option><option value="suspendidos">Estado: Suspendidos</option></select>
          <select aria-label="Filtrar por ciudad" value={cityFilter} onChange={(event) => { setCityFilter(event.target.value); setCurrentPage(1) }} className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-500"><option value="todas">Ciudad: Todas</option>{cityOptions.map((city) => <option key={city} value={city.toLowerCase()}>{city}</option>)}</select>
          <button type="button" hidden={!canWrite} onClick={handleImportClick} disabled={importing} className="h-11 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">{importing ? "Importando…" : "Importar CSV"}</button>
        </div>

        {loadError && <Notice tone="error" className="mx-5 mt-4" action={<button type="button" onClick={() => void cargarClientes()} className="font-semibold underline-offset-4 hover:underline">Reintentar</button>}>{loadError}</Notice>}
        {bulkMessage && !loadError && <Notice tone="info" className="mx-5 mt-4" action={<button type="button" onClick={() => setBulkMessage("")} className="font-semibold underline-offset-4 hover:underline">Cerrar</button>}>{bulkMessage}</Notice>}
        {bulkError && <Notice tone="error" className="mx-5 mt-4" action={<button type="button" onClick={() => setBulkError("")} className="font-semibold underline-offset-4 hover:underline">Cerrar</button>}>{bulkError}</Notice>}
        {importReport && <Notice tone={importReport.failures.length ? "warning" : "success"} className="mx-5 mt-4" action={<button type="button" onClick={() => setImportReport(null)} className="font-semibold underline-offset-4 hover:underline">Cerrar</button>}>
          <p className="font-semibold">Importación de «{importReport.fileName}»: {importReport.imported} cliente{importReport.imported === 1 ? "" : "s"} agregado{importReport.imported === 1 ? "" : "s"}{importReport.skipped ? `, ${importReport.skipped} fila${importReport.skipped === 1 ? "" : "s"} omitida${importReport.skipped === 1 ? "" : "s"} en la revisión` : ""}{importReport.failures.length ? `, ${importReport.failures.length} no se pudieron guardar` : ""}.</p>
          {importReport.stopped && <p className="mt-1">Se detuvo la importación: {importReport.stopped}</p>}
          {importReport.failures.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-5">{importReport.failures.slice(0, 10).map((failure) => <li key={failure.line}>Fila {failure.line}: {failure.reason}</li>)}{importReport.failures.length > 10 && <li>… y {importReport.failures.length - 10} más.</li>}</ul>}
        </Notice>}

      {loading ? (
        <div className="flex items-center justify-center py-10">
          <div className="animate-spin rounded-full h-10 w-10 border-4 border-[#d8e4f3] border-b-[#2d72c4]"></div>
        </div>
      ) : (
        <div>
          <div className="overflow-hidden">
            <div className="px-3 py-3 space-y-3 lg:hidden">
              {pageRows.map((cliente) => {
                const selected = String(selectedId) === String(cliente.id)
                const equiposCount = equiposByCliente[String(cliente.id)] || 0
                return (
                  <article
                    key={cliente.id}
                    onClick={() => setSelectedClientId(cliente.id)}
                    className={`rounded-lg border px-4 py-3 cursor-pointer ${selected ? "border-[#9dc0ea] bg-[#edf4ff]" : "border-[#dfe8f4] bg-white"}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#2462ad] truncate">{cliente.nombre}</p>
                        <p className="text-xs text-[#425f86] mt-0.5">{cliente.ciudad || "Sin ciudad"}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${cliente.status === "activo" ? "bg-emerald-100 text-emerald-700" : cliente.status === "suspendido" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"}`}>
                        {cliente.status === "activo" ? "Activo" : cliente.status === "suspendido" ? "Suspendido" : "Inactivo"}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-md bg-[#f8fbff] px-2 py-2 border border-[#e3ebf7]">
                        <p className="text-[#6a84a6]">Contacto</p>
                        <p className="font-medium text-[#3f5f87] mt-1 truncate">{cliente.contacto || cliente.nombre}</p>
                      </div>
                      <div className="rounded-md bg-[#f8fbff] px-2 py-2 border border-[#e3ebf7]">
                        <p className="text-[#6a84a6]">Equipos</p>
                        <p className="font-semibold text-[#425f86] mt-1">{equiposCount}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <Link
                        href={`/clientes/${cliente.id}`}
                        className="inline-flex items-center px-3 py-1.5 rounded-md bg-[#1f6bc1] text-white text-xs font-semibold hover:bg-[#19599f]"
                      >
                        Ver detalles
                      </Link>
                      <button
                        type="button"
                        hidden={!canWrite}
                        onClick={(e) => {
                          e.stopPropagation()
                          handleEdit(cliente)
                        }}
                        className="rounded-md border border-[#cad7e9] px-3 py-1.5 text-xs font-semibold text-[#4272aa] hover:bg-[#edf4ff]"
                      >
                        Editar
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>

            <div className="hidden lg:block overflow-x-auto">
            <table className="w-full min-w-[940px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3 text-left">Cliente</th>
                  <th className="px-4 py-3 text-left">Contacto</th>
                  <th className="px-4 py-3 text-left">Teléfono</th>
                  <th className="px-4 py-3 text-left">Estado</th>
                  <th className="px-4 py-3 text-left">Última actualización</th>
                  <th className="px-4 py-3 text-center">Equipos</th>
                  <th className="px-5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((cliente) => {
                  const selected = String(selectedId) === String(cliente.id)
                  const equiposCount = equiposByCliente[String(cliente.id)] || 0
                  return (
                    <tr
                      key={cliente.id}
                      onClick={() => router.push(`/clientes/${cliente.id}`)}
                      className={`border-b border-slate-100 cursor-pointer transition-colors ${selected ? "bg-blue-50/60" : "bg-white hover:bg-slate-50"}`}
                    >
                      <td className="px-5 py-4"><div className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-sm font-bold text-blue-700">{getInitials(cliente.nombre)}</span><div><Link onClick={(event) => event.stopPropagation()} href={`/clientes/${cliente.id}`} className="font-semibold text-slate-900 hover:text-blue-700">{cliente.nombre}</Link><p className="mt-1 text-xs text-slate-500">{cliente.rut || cliente.identificador_fiscal || "Sin identificador fiscal"}</p></div></div></td>
                      <td className="px-4 py-4">
                        <div className="text-slate-700">
                          <span
                            className="hidden h-7 w-7 rounded-full sm:inline-flex items-center justify-center text-white text-[11px] font-bold"
                            style={{ backgroundColor: getAvatarColor(cliente.nombre) }}
                          >
                            {getInitials(cliente.contacto || cliente.nombre)}
                          </span>
                          <div><p className="font-medium">{cliente.contacto || cliente.nombre}</p><p className="mt-1 text-xs text-slate-500">{cliente.email || "Sin correo"}</p></div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-slate-700">{cliente.telefono || "Sin teléfono"}</td>
                      <td className="px-4 py-4"><span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${cliente.status === "activo" ? "bg-emerald-100 text-emerald-700" : cliente.status === "suspendido" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"}`}>
                          {cliente.status === "activo" ? "Activo" : cliente.status === "suspendido" ? "Suspendido" : "Inactivo"}
                        </span>
                      </td>
                      <td className="px-4 py-4"><p className="font-medium text-slate-700">{cliente.updated_at ? new Date(cliente.updated_at).toLocaleDateString("es-UY", { day: "2-digit", month: "short", year: "numeric" }) : "Sin cambios"}</p></td>
                      <td className="px-4 py-4 text-center font-semibold text-slate-700">{equiposCount}</td>
                      <td className="relative px-5 py-4 text-right">
                        <button onClick={(event) => { event.stopPropagation(); setActionMenuId(actionMenuId === cliente.id ? null : cliente.id) }} className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800" aria-label={`Acciones para ${cliente.nombre}`}>•••</button>
                        {actionMenuId === cliente.id && <div onClick={(event) => event.stopPropagation()} className="absolute right-5 top-12 z-10 w-44 rounded-xl border border-slate-200 bg-white p-1 text-left shadow-lg"><Link href={`/clientes/${cliente.id}`} className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">Ver cliente</Link><button type="button" hidden={!canWrite} onClick={() => { setActionMenuId(null); handleEdit(cliente) }} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">Editar</button><button onClick={() => { setActionMenuId(null); handleVerInstalaciones(cliente.id) }} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">Ver equipos</button><button onClick={() => { setActionMenuId(null); handleVerMantenimientos(cliente.id) }} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">Historial de servicios</button></div>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>

            {pageRows.length === 0 && (
              <div className="px-6 py-12 text-center"><p className="font-semibold text-slate-800">{clientes.length ? "Ningún cliente coincide con la búsqueda." : loadError ? "No hay datos para mostrar." : "Todavía no hay clientes registrados."}</p><p className="mt-1 text-sm text-slate-500">{clientes.length ? "Prueba con otro término o cambia los filtros." : loadError ? "Reintenta la carga cuando se restablezca la conexión." : "Crea el primero o importa un CSV con la columna «nombre»."}</p></div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between px-3 py-3 text-[#5d7799] text-sm border-t border-[#dbe6f4] bg-[#f8fbff]">
              <span>
                Mostrando {filtrados.length === 0 ? 0 : startIndex + 1} - {endIndex} de {filtrados.length} clientes
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPageSafe === 1}
                  className="px-2 py-1 rounded border border-[#cad8ea] bg-white disabled:opacity-40"
                >
                  &lt;
                </button>
                {Array.from({ length: totalPages }).slice(0, 5).map((_, idx) => {
                  const pageNum = idx + 1
                  return (
                    <button
                      key={pageNum}
                      onClick={() => setCurrentPage(pageNum)}
                      className={`px-2.5 py-1 rounded border ${currentPageSafe === pageNum ? "bg-[#1f6bc1] text-white border-[#1f6bc1]" : "bg-white border-[#cad8ea] text-[#4d6f97]"}`}
                    >
                      {pageNum}
                    </button>
                  )
                })}
                {totalPages > 5 && <span className="px-1 text-[#6f87a7]">...</span>}
                {totalPages > 5 && (
                  <button
                    onClick={() => setCurrentPage(totalPages)}
                    className={`px-2.5 py-1 rounded border ${currentPageSafe === totalPages ? "bg-[#1f6bc1] text-white border-[#1f6bc1]" : "bg-white border-[#cad8ea] text-[#4d6f97]"}`}
                  >
                    {totalPages}
                  </button>
                )}
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPageSafe === totalPages}
                  className="px-2 py-1 rounded border border-[#cad8ea] bg-white disabled:opacity-40"
                >
                  &gt;
                </button>
              </div>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="text-[#1f6bc1] font-semibold"
                disabled={currentPageSafe === totalPages}
              >
                Siguiente &gt;
              </button>
            </div>
          </div>

          <aside className="hidden">
            <div className="px-4 py-3 border-b border-[#dbe6f4]">
              <h3 className="text-[28px] font-bold text-[#2a4d7a]">Información del Cliente</h3>
            </div>
            <div className="px-4 py-3 space-y-2 text-[#47658d]">
              {selectedClient ? (
                <>
                  <p className="py-1 border-b border-[#dbe6f4]"><span className="font-semibold">Contacto:</span> {selectedClient.contacto || "No definido"}</p>
                  <p className="py-1 border-b border-[#dbe6f4]"><span className="font-semibold">Teléfono:</span> {selectedClient.telefono || "No definido"}</p>
                  <p className="py-1 border-b border-[#dbe6f4]"><span className="font-semibold">Correo:</span> {selectedClient.email || "No definido"}</p>
                  <p className="py-1 border-b border-[#dbe6f4]"><span className="font-semibold">Ubicación:</span> {selectedClient.ciudad || "No definida"}</p>
                  <p className="py-1 border-b border-[#dbe6f4]"><span className="font-semibold">Total de Equipos:</span> {equiposByCliente[String(selectedClient.id)] || 0}</p>
                  <div className="pt-2 space-y-2">
                    <button
                      onClick={() => handleVerInstalaciones(selectedClient.id)}
                      className="w-full inline-flex justify-center items-center px-3 py-2 rounded-md bg-[#1f6bc1] text-white text-sm font-semibold hover:bg-[#19599f]"
                    >
                      Ver Instalaciones
                    </button>
                    <button
                      onClick={() => handleVerMantenimientos(selectedClient.id)}
                      className="w-full inline-flex justify-center items-center px-3 py-2 rounded-md bg-[#1f6bc1] text-white text-sm font-semibold hover:bg-[#19599f]"
                    >
                      Historial de Mantenimientos
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-[#b9c7d9] py-10 text-center">Selecciona un cliente para ver su información</p>
              )}
            </div>
          </aside>
        </div>
      )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="client-form-title" className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-xl border border-slate-200 bg-white p-5 shadow-[var(--pc-shadow-float)] sm:rounded-xl sm:p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 id="client-form-title" className="text-xl font-bold text-slate-950">
                {editingId ? "Editar cliente" : "Nuevo cliente"}
              </h2>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={handleCloseModal}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Nombre *
                </label>
                <input
                  type="text"
                  name="nombre"
                  value={formData.nombre}
                  onChange={handleChange}
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Email
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Teléfono
                </label>
                <input
                  type="tel"
                  name="telefono"
                  value={formData.telefono}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Dirección
                </label>
                <input
                  type="text"
                  name="direccion"
                  value={formData.direccion}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Ciudad
                </label>
                <div className="relative">
                  <input
                    type="text"
                    name="ciudad"
                    value={formData.ciudad}
                    onFocus={() => setShowCitySuggestions(true)}
                    onBlur={() => setTimeout(() => setShowCitySuggestions(false), 120)}
                    onChange={(e) => {
                      handleChange(e)
                      setShowCitySuggestions(true)
                    }}
                    placeholder="Escribe una ciudad de Uruguay..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    autoComplete="off"
                  />

                  {showCitySuggestions && filteredCities.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full bg-[#f8fbff] border border-[#cad8ea] rounded-md shadow-[0_8px_18px_rgba(31,107,193,.18)] max-h-44 overflow-y-auto">
                      {filteredCities.map((city) => (
                        <button
                          key={city}
                          type="button"
                          onClick={() => handleSelectCity(city)}
                          className="w-full text-left px-3 py-2 text-sm text-[#2a4f7d] hover:bg-[#eaf2ff] hover:text-[#1f6bc1] transition-colors"
                        >
                          {city}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Latitud
                  </label>
                  <input
                    type="text"
                    name="latitud"
                    value={formData.latitud}
                    onChange={handleChange}
                    placeholder="-34.9011"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Longitud
                  </label>
                  <input
                    type="text"
                    name="longitud"
                    value={formData.longitud}
                    onChange={handleChange}
                    placeholder="-56.1645"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

{unsavedWarning && <Notice tone="warning">Tienes cambios sin guardar. Usa «Cancelar» para descartarlos o guarda el formulario.</Notice>}
              {formError && <Notice tone="error">{formError}</Notice>}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="min-h-11 flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-11 flex-1 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? "Guardando…" : (editingId ? "Guardar cambios" : "Crear cliente")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Instalaciones */}
      {showEquiposModal && (
        <div className="fixed inset-0 bg-[#142947]/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white border border-[#cfdced] rounded-md p-6 max-w-2xl w-full my-8 shadow-[0_14px_24px_rgba(29,66,116,.25)]">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-2xl font-bold text-[#224a78]">
                Instalaciones del Cliente
              </h2>
              <button
                onClick={() => setShowEquiposModal(false)}
                className="text-[#6f87a8] hover:text-[#224a78] transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto">
              {equiposDetalle.length === 0 ? (
                <p className="text-center py-8 text-[#b9c7d9]">No hay equipos registrados para este cliente</p>
              ) : (
                <div className="space-y-4">
                  {equiposDetalle.map((equipo) => (
                    <div key={equipo.id} className="border border-[#dbe6f4] rounded-md p-4 bg-[#f9fbff]">
                      <div className="flex justify-between items-start gap-4">
                        <div className="flex-1">
                          <h3 className="font-semibold text-[#2462ad]">{equipo.marca} {equipo.modelo}</h3>
                          <p className="text-sm text-[#425f86] mt-1">
                            <span className="font-medium">Tipo:</span> {equipo.tipo || "No especificado"}
                          </p>
                          {equipo.capacidad && (
                            <p className="text-sm text-[#425f86]">
                              <span className="font-medium">Capacidad:</span> {equipo.capacidad}
                            </p>
                          )}
                          {equipo.ubicacion && (
                            <p className="text-sm text-[#425f86]">
                              <span className="font-medium">Ubicación:</span> {equipo.ubicacion}
                            </p>
                          )}
                          <Link
                            href={`/equipos/${equipo.id}`}
                            className="inline-block mt-2 text-xs text-[#1f6bc1] hover:text-[#19599f] font-semibold"
                          >
                            Ver detalles del equipo →
                          </Link>
                        </div>
                        <div className="flex-shrink-0">
                          <QRCodeComponent id={equipo.id} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-4 border-t border-[#dbe6f4]">
              <button
                onClick={() => setShowEquiposModal(false)}
                className="flex-1 px-4 py-2 bg-white border border-[#cad8ea] text-[#48688f] rounded-md text-sm font-semibold hover:bg-[#f2f7ff] transition-all"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Mantenimientos */}
      {showMantenimientosModal && (
        <div className="fixed inset-0 bg-[#142947]/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white border border-[#cfdced] rounded-md p-6 max-w-2xl w-full my-8 shadow-[0_14px_24px_rgba(29,66,116,.25)]">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-2xl font-bold text-[#224a78]">
                Historial de Mantenimientos
              </h2>
              <button
                onClick={() => setShowMantenimientosModal(false)}
                className="text-[#6f87a8] hover:text-[#224a78] transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto">
              {tramitesDetalle.length === 0 ? (
                <p className="text-center py-8 text-[#b9c7d9]">No hay mantenimientos registrados para este cliente</p>
              ) : (
                <div className="space-y-3">
                  {tramitesDetalle.map((tramite) => {
                    const estadoConfig = {
                      pendiente: { bg: "bg-yellow-50", border: "border-yellow-300", text: "text-yellow-700", label: "Pendiente" },
                      en_proceso: { bg: "bg-blue-50", border: "border-blue-300", text: "text-blue-700", label: "En proceso" },
                      completado: { bg: "bg-green-50", border: "border-green-300", text: "text-green-700", label: "Completado" },
                      cancelado: { bg: "bg-red-50", border: "border-red-300", text: "text-red-700", label: "Cancelado" }
                    }
                    const config = estadoConfig[tramite.estado] || estadoConfig.pendiente

                    return (
                      <div key={tramite.id} className={`border-2 ${config.border} rounded-md p-3 ${config.bg}`}>
                        <div className="flex justify-between items-start gap-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <p className="font-semibold text-[#2462ad]">
                                {tramite.tipo === "mantenimiento" ? "🔧 Mantenimiento" : "💰 Abono"}
                              </p>
                              <span className={`text-xs px-2 py-0.5 rounded font-semibold ${config.text}`}>
                                {config.label}
                              </span>
                            </div>
                            {tramite.equipos && (
                              <p className="text-sm text-[#425f86]">
                                <span className="font-medium">Equipo:</span> {equipmentLabel(tramite)}
                              </p>
                            )}
                            {tramite.descripcion && (
                              <p className="text-sm text-[#425f86] mt-1">
                                <span className="font-medium">Descripción:</span> {tramite.descripcion}
                              </p>
                            )}
                            <div className="flex gap-4 mt-2 text-xs text-[#6f87a8]">
                              {tramite.fecha_programada && (
                                <span>Programado: {formatLocalDate(tramite.fecha_programada)}</span>
                              )}
                              {tramite.monto && (
                                <span>💵 {tramite.moneda || "USD"} {tramite.monto}</span>
                              )}
                            </div>
                            {tramite.id && (
                              <Link
                                href={`/tramites/${tramite.id}`}
                                className="inline-block mt-2 text-xs text-[#1f6bc1] hover:text-[#19599f] font-semibold"
                              >
                                Ver detalle del servicio →
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-4 border-t border-[#dbe6f4]">
              <button
                onClick={() => setShowMantenimientosModal(false)}
                className="flex-1 px-4 py-2 bg-white border border-[#cad8ea] text-[#48688f] rounded-md text-sm font-semibold hover:bg-[#f2f7ff] transition-all"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
      <style jsx>{`
        .client-directory :global([class*="bg-[#f9fbff]"]), .client-directory :global([class*="bg-[#f8fbff]"]) { background-color: #fff !important; }
        .client-directory :global([class*="border-[#d3dfef]"]), .client-directory :global([class*="border-[#dbe6f4]"]), .client-directory :global([class*="border-[#cad8ea]"]), .client-directory :global([class*="border-[#cfdced]"]) { border-color: #e2e8f0 !important; }
        .client-directory :global([class*="text-[#1f4371]"]), .client-directory :global([class*="text-[#2a4d7a]"]), .client-directory :global([class*="text-[#2462ad]"]) { color: #0f172a !important; }
        .client-directory :global([class*="text-[#607b9f]"]), .client-directory :global([class*="text-[#47658d]"]), .client-directory :global([class*="text-[#6f87a8]"]) { color: #64748b !important; }
        .client-directory :global([class*="rounded-md"]) { border-radius: .75rem; }
      `}</style>

      {importReview && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="import-review-title" className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-xl border border-slate-200 bg-white p-5 shadow-[var(--pc-shadow-float)] sm:rounded-xl sm:p-6">
            <h2 id="import-review-title" className="text-xl font-bold text-slate-950">Revisar importación</h2>
            <p className="mt-1 break-all text-sm text-slate-500">{importReview.fileName} · separador {importReview.delimiter === ";" ? "punto y coma" : importReview.delimiter === "\t" ? "tabulador" : "coma"}{importReview.encoding === "windows-1252" ? " · codificación de Excel (Windows-1252)" : ""}</p>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border border-slate-200 px-3 py-2.5"><dt className="text-xs text-slate-500">Filas en el archivo</dt><dd className="mt-1 text-lg font-semibold text-slate-950">{importReview.total}</dd></div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5"><dt className="text-xs text-emerald-700">Se agregarán</dt><dd className="mt-1 text-lg font-semibold text-emerald-800">{importReview.valid.length}</dd></div>
              <div className="rounded-lg border border-slate-200 px-3 py-2.5"><dt className="text-xs text-slate-500">Ya existentes (no se modifican)</dt><dd className="mt-1 text-lg font-semibold text-slate-950">{importReview.duplicatesExisting}</dd></div>
              <div className="rounded-lg border border-slate-200 px-3 py-2.5"><dt className="text-xs text-slate-500">Repetidas o con errores</dt><dd className="mt-1 text-lg font-semibold text-slate-950">{importReview.issues.length - importReview.duplicatesExisting}</dd></div>
            </dl>
            {importReview.issues.length > 0 && (
              <div className="mt-4">
                <p className="text-sm font-semibold text-slate-800">Filas que no se importarán</p>
                <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                  {importReview.issues.slice(0, 50).map((issue) => <li key={issue.line}>Fila {issue.line}: {issue.reason}</li>)}
                  {importReview.issues.length > 50 && <li>… y {importReview.issues.length - 50} más.</li>}
                </ul>
              </div>
            )}
            <p className="mt-4 text-xs leading-5 text-slate-500">La importación solo agrega clientes nuevos. No modifica ni borra clientes existentes.</p>
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={() => setImportReview(null)} disabled={importing} className="min-h-11 flex-1 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">Cancelar</button>
              <button type="button" onClick={confirmImport} disabled={importing || importReview.valid.length === 0} className="min-h-11 flex-1 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">{importing ? "Importando…" : `Importar ${importReview.valid.length} cliente${importReview.valid.length === 1 ? "" : "s"}`}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
