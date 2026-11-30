"use client"

import { useCallback, useEffect, useState, useRef } from "react"
import { supabase } from "@/lib/supabase"
import jsPDF from "jspdf"
import html2canvas from "html2canvas"
import QRCodeComponent from "@/components/QRCodeComponent"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useModalBehavior } from "@/lib/useModalBehavior"
import LoadErrorState from "@/components/LoadErrorState"
import { useAuthSession } from "@/lib/useAuthSession"
import { canWriteModule } from "@/lib/writeAccess"

export default function EquipoPage({ params }) {
  const { role: accessRole, permissions: accessPermissions } = useAuthSession()
  const canWrite = canWriteModule(accessRole, accessPermissions, "tramites")

  const [equipo, setEquipo] = useState(null)
  const [historial, setHistorial] = useState([])
  const [loading, setLoading] = useState(true)
  const [showExportModal, setShowExportModal] = useState(false)
  const [incluirHistorial, setIncluirHistorial] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [exportError, setExportError] = useState("")
  useModalBehavior(showExportModal, () => setShowExportModal(false))
  const searchParams = useSearchParams()

  const fichaRef = useRef()
  const historialRef = useRef()

  const clienteIdFromQuery = searchParams.get("clienteId")
  const fromCliente = searchParams.get("from") === "cliente"
  const clienteIdBack = clienteIdFromQuery || equipo?.cliente_id
  const backHref = fromCliente && clienteIdBack ? `/clientes/${clienteIdBack}` : "/equipos"
  const backLabel = fromCliente && clienteIdBack ? "Volver al cliente" : "Volver a equipos"

  const cargarEquipo = useCallback(async () => {
    setLoading(true)
    const { id } = await params

    const { data, error } = await supabase
      .from("equipos")
      .select("*, clientes(*)")
      .eq("id", id)
      .maybeSingle()

    setLoadFailed(Boolean(error))
    setEquipo(data)

    if (data?.id) {
      const { data: historialData } = await supabase
        .from("tramites")
        .select("id, tipo, estado, created_at, fecha_programada")
        .eq("equipo_id", data.id)
        .order("created_at", { ascending: false })

      setHistorial(historialData || [])
    } else {
      setHistorial([])
    }

    setLoading(false)
  }, [params])

  useEffect(() => {
    const initTimer = setTimeout(() => {
      cargarEquipo()
    }, 0)

    return () => clearTimeout(initTimer)
  }, [cargarEquipo])

  const exportarPDF = async (conHistorial) => {
    setExportError("")
    setExporting(true)
    try {
    const elementosACapturar = [fichaRef.current]
    
    if (conHistorial && historialRef.current) {
      elementosACapturar.push(historialRef.current)
    }

    const pdf = new jsPDF()
    let yOffset = 10

    for (let i = 0; i < elementosACapturar.length; i++) {
      const elemento = elementosACapturar[i]
      
      const canvas = await html2canvas(elemento, {
        backgroundColor: '#f8fbff',
        scale: 2
      })

      const imgData = canvas.toDataURL("image/png")
      const imgWidth = 190
      const imgHeight = (canvas.height * imgWidth) / canvas.width

      if (i > 0 && yOffset + imgHeight > 280) {
        pdf.addPage()
        yOffset = 10
      }

      pdf.addImage(imgData, "PNG", 10, yOffset, imgWidth, imgHeight)
      yOffset += imgHeight + 10
    }

    const nombreArchivo = `equipo-${equipo.marca}-${equipo.modelo}${conHistorial ? '-completo' : ''}.pdf`
    pdf.save(nombreArchivo)
    setShowExportModal(false)
    } catch (error) {
      console.error("No se pudo generar el PDF", error)
      setExportError("No se pudo generar el PDF. Inténtalo nuevamente.")
    } finally {
      setExporting(false)
    }
  }

  const getEstadoVisual = (estado) => {
    if (estado === "completado") {
      return {
        badge: "bg-[#eaf7ef] text-[#2f7d4a]",
        dot: "bg-[#2f7d4a]",
      }
    }

    if (estado === "cancelado") {
      return {
        badge: "bg-[#fdeeee] text-[#b44a4a]",
        dot: "bg-[#b44a4a]",
      }
    }

    if (estado === "en_proceso") {
      return {
        badge: "bg-[#e9f1ff] text-[#2f69b0]",
        dot: "bg-[#2f69b0]",
      }
    }

    return {
      badge: "bg-[#fff8e8] text-[#a97717]",
      dot: "bg-[#a97717]",
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen text-[#3f5f87]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-4 border-[#d8e4f3] border-b-[#2d72c4] mx-auto mb-3"></div>
          <p className="text-sm text-[#6f87a8]">Cargando equipo...</p>
        </div>
      </div>
    )
  }

  if (!equipo && loadFailed) {
    return <LoadErrorState title="No se pudo cargar el equipo" description="Revisa tu conexión o tus permisos e inténtalo nuevamente." backHref={backHref} backLabel={backLabel} onRetry={() => void cargarEquipo()} />
  }

  if (!equipo) {
    return (
      <div className="flex items-center justify-center min-h-screen text-[#3f5f87]">
        <div className="text-center">
          <svg className="mx-auto h-10 w-10 text-[#87a1c0] mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h1 className="text-base font-semibold text-[#2a4d7a] mb-2">Equipo no encontrado</h1><p className="mb-3 text-sm text-slate-500">Puede haber sido eliminado o el código QR es antiguo.</p>
          <Link href="/equipos" className="text-sm text-[#4b6f98] hover:text-[#1f6bc1] transition-colors">
            Volver a equipos
          </Link>
        </div>
      </div>
    )
  }

  const estadoOperativo = {
    operativo: { label: "Operativo", className: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200" },
    atencion: { label: "Requiere atención", className: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200" },
    mantenimiento: { label: "En mantenimiento", className: "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200" },
    critico: { label: "Fuera de servicio", className: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200" },
  }[equipo.estado_operativo || "operativo"] || { label: "Sin estado", className: "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200" }

  return (

    <div className="equipment-detail mx-auto max-w-[1260px] px-4 py-5 text-slate-900 sm:px-6 sm:py-7 lg:px-9">

      {/* Back Button */}
      <Link href={backHref} className="inline-flex items-center gap-2 text-sm text-[#4f6f98] hover:text-[#1f6bc1] mb-4 transition-colors">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        {backLabel}
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Main Info Card */}
        <div className="lg:col-span-2">
          <div
            ref={fichaRef}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_12px_32px_rgba(15,23,42,.05)] sm:p-6"
          >

            {/* Header */}
            <div className="mb-6 rounded-xl border border-[#dbe6f4] bg-white p-4">
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-[#edf4ff] rounded-lg border border-[#dbe6f4]">
                    <svg className="w-6 h-6 text-[#1f6bc1]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h1 className="truncate text-xl font-bold text-[#1f4371] sm:text-2xl">{equipo.marca} {equipo.modelo}</h1>
                    <p className="text-[#6f87a8] text-xs mt-1">Activo registrado · {equipo.ubicacion || "ubicación pendiente"}</p>
                  </div>
                </div>

                <div className="flex w-full flex-col items-start gap-3 md:w-auto md:items-end">
                  <div className="flex flex-wrap gap-2">
                    <span className={`text-[11px] px-2.5 py-1 rounded-full font-semibold ${estadoOperativo.className}`}>
                      {estadoOperativo.label}
                    </span>
                    <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#eaf2ff] text-[#2e67ac] font-semibold border border-[#d6e5f7]">
                      Tipo: {equipo.tipo || "Split"}
                    </span>
                    <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#eaf2ff] text-[#2e67ac] font-semibold border border-[#d6e5f7]">
                      Capacidad: {equipo.capacidad || "Sin capacidad"}
                    </span>
                  </div>
                  <div className="flex w-full flex-wrap gap-2 md:w-auto md:justify-end">
                    <Link hidden={!canWrite} href={`/tramites?equipoId=${encodeURIComponent(equipo.id)}&clienteId=${encodeURIComponent(equipo.cliente_id || "")}`} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 transition-colors hover:bg-blue-700 sm:flex-none">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                      Registrar servicio
                    </Link>
                    <button
                      type="button"
                      onClick={() => { setExportError(""); setShowExportModal(true) }}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                      <span className="hidden sm:inline">Exportar PDF</span><span className="sm:hidden">PDF</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Info Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 mb-6">
              <div className="bg-white rounded-xl p-3 border border-[#dbe6f4] shadow-[inset_0_1px_0_rgba(255,255,255,.8)]">
                <p className="text-[#6f87a8] text-xs mb-1">Modelo</p>
                <p className="text-[#2a4d7a] text-base font-semibold">{equipo.modelo || 'No especificado'}</p>
              </div>

              <div className="bg-white rounded-xl p-3 border border-[#dbe6f4] shadow-[inset_0_1px_0_rgba(255,255,255,.8)]">
                <p className="text-[#6f87a8] text-xs mb-1">Marca</p>
                <p className="text-[#2a4d7a] text-base font-semibold">{equipo.marca || 'No especificada'}</p>
              </div>

              <div className="bg-white rounded-xl p-3 border border-[#dbe6f4] shadow-[inset_0_1px_0_rgba(255,255,255,.8)]">
                <p className="text-[#6f87a8] text-xs mb-1">Ubicación</p>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-[#6f87a8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <p className="text-[#2a4d7a] text-base font-semibold">{equipo.ubicacion || 'No especificada'}</p>
                </div>
              </div>

              <div className="bg-white rounded-xl p-3 border border-[#dbe6f4] shadow-[inset_0_1px_0_rgba(255,255,255,.8)]">
                <p className="text-[#6f87a8] text-xs mb-1">Tipo</p>
                <p className="text-[#2a4d7a] text-base font-semibold">{equipo.tipo || 'Split'}</p>
              </div>

              <div className="bg-white rounded-xl p-3 border border-[#dbe6f4] shadow-[inset_0_1px_0_rgba(255,255,255,.8)] sm:col-span-2 xl:col-span-1">
                <p className="text-[#6f87a8] text-xs mb-1">Capacidad</p>
                <p className="text-[#2a4d7a] text-base font-semibold">{equipo.capacidad || 'No especificada'}</p>
              </div>
            </div>

            {/* Client Info */}
            {!equipo.clientes && equipo.cliente_id && (
              <p className="mb-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">El cliente asignado no está disponible para tu rol.</p>
            )}
            {equipo.clientes && (
              <div className="bg-white rounded-xl p-4 border border-[#dbe6f4] mb-6">
                <div className="flex items-center gap-2 mb-3">
                  <svg className="w-5 h-5 text-[#1f6bc1]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  <h2 className="text-lg font-bold text-[#2a4d7a]">Cliente</h2>
                </div>
                <div className="space-y-2">
                  <p className="text-[#2a4d7a] text-base font-semibold">{equipo.clientes.nombre}</p>
                  {equipo.clientes.email && (
                    <div className="flex items-center gap-2 text-sm">
                      <svg className="w-4 h-4 text-[#6f87a8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                      <span className="text-[#607b9f]">{equipo.clientes.email}</span>
                    </div>
                  )}
                  {equipo.clientes.telefono && (
                    <div className="flex items-center gap-2 text-sm">
                      <svg className="w-4 h-4 text-[#6f87a8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                      </svg>
                      <span className="text-[#607b9f]">{equipo.clientes.telefono}</span>
                    </div>
                  )}
                  {equipo.clientes.ciudad && (
                    <div className="flex items-center gap-2 text-sm">
                      <svg className="w-4 h-4 text-[#6f87a8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      <span className="text-[#607b9f]">{equipo.clientes.ciudad}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Maintenance History */}
            <div 
              ref={historialRef}
              className="bg-white rounded-xl p-4 border border-[#dbe6f4]"
            >
              <div className="flex items-center gap-2 mb-2">
                <svg className="w-5 h-5 text-[#1f6bc1]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                </svg>
                <h2 className="text-lg font-bold text-[#2a4d7a]">Historial de servicios</h2>
              </div>
              {historial.length === 0 ? (
                <p className="text-sm text-[#8ca0bc]">Sin historial registrado</p>
              ) : (
                <div className="mt-3 space-y-0">
                  {historial.slice(0, 8).map((item, idx, arr) => {
                    const estadoVisual = getEstadoVisual(item.estado)

                    return (
                      <div key={item.id} className="relative pl-6 pb-4 last:pb-0">
                        <span className={`absolute left-0 top-1.5 h-3 w-3 rounded-full border-2 border-white ${estadoVisual.dot}`}></span>
                        {idx !== arr.length - 1 && (
                          <span className="absolute left-[5px] top-5 bottom-0 w-[2px] bg-[#d8e4f3]"></span>
                        )}

                        <div className="rounded-md border border-[#dbe6f4] bg-[#f8fbff] px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <Link href={`/tramites/${item.id}`} className="text-xs font-semibold uppercase tracking-wide text-[#2a4d7a] hover:text-blue-700">{item.tipo === "abono" ? "Abono" : "Mantenimiento"}</Link>
                            <span className="text-[11px] text-[#6f87a8]">{new Date(item.created_at).toLocaleDateString("es-UY")}</span>
                          </div>
                          <p className="text-xs mt-1">
                            <span className={`inline-flex px-2 py-0.5 rounded-full font-semibold ${estadoVisual.badge}`}>
                              {String(item.estado).replaceAll("_", " ")}
                            </span>
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

          </div>

        </div>

        {/* Sidebar - QR Code */}
        <div className="lg:col-span-1">
          <div className="sticky top-16 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_12px_32px_rgba(15,23,42,.05)]">
            <div className="rounded-lg border border-[#d8e5f5] bg-white px-3 py-2 mb-3">
              <h2 className="text-base font-bold text-[#2a4d7a]">Código QR del equipo</h2>
              <p className="text-[11px] text-[#6f87a8]">Escanea para abrir la ficha del equipo</p>
            </div>

            <QRCodeComponent id={equipo.id} />
          </div>
        </div>

      </div>

      {/* Export Options Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-4" onMouseDown={() => setShowExportModal(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="export-title" onMouseDown={(event) => event.stopPropagation()} className="w-full max-w-md rounded-t-xl border border-slate-200 bg-white p-6 shadow-[var(--pc-shadow-float)] sm:rounded-xl">
            <div className="flex justify-between items-center mb-4">
              <h2 id="export-title" className="text-xl font-bold text-slate-950">Exportar ficha en PDF</h2>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setShowExportModal(false)}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <p className="text-sm text-[#607b9f] mb-4">
              Selecciona qué información deseas incluir en el PDF
            </p>

            <div className="space-y-3 mb-6">
              <label className="flex items-center gap-3 p-3 rounded-lg bg-[#f8fbff] border border-[#dbe6f4] cursor-pointer hover:bg-[#f2f7ff] transition-all">
                <input
                  type="checkbox"
                  checked={incluirHistorial}
                  onChange={(e) => setIncluirHistorial(e.target.checked)}
                  className="w-4 h-4 rounded border-[#c6d8ef] text-[#1f6bc1] focus:ring-2 focus:ring-[#8ba9cf]"
                />
                <div>
                  <p className="text-sm font-medium text-[#2a4d7a]">Incluir historial de mantenimiento</p>
                  <p className="text-xs text-[#6f87a8]">Agrega el historial completo al PDF</p>
                </div>
              </label>
            </div>

            {exportError && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{exportError}</p>}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="flex-1 px-4 py-2 bg-white border border-[#cad8ea] text-[#48688f] rounded-lg text-sm font-semibold hover:bg-[#f2f7ff] transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => exportarPDF(incluirHistorial)}
                className="min-h-11 flex-1 px-4 py-2 bg-[#1f6bc1] text-white rounded-lg text-sm font-semibold hover:bg-[#19599f] transition-all disabled:cursor-not-allowed disabled:opacity-60"
              >
                {exporting ? "Generando…" : "Exportar PDF"}
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        .equipment-detail :global([class*="bg-[#f9fbff]"]) { background-color: #fff !important; }
        .equipment-detail :global([class*="border-[#d3dfef]"]), .equipment-detail :global([class*="border-[#dbe6f4]"]), .equipment-detail :global([class*="border-[#cad8ea]"]) { border-color: #e2e8f0 !important; }
        .equipment-detail :global([class*="text-[#1f4371]"]), .equipment-detail :global([class*="text-[#2a4d7a]"]) { color: #0f172a !important; }
        .equipment-detail :global([class*="text-[#607b9f]"]), .equipment-detail :global([class*="text-[#6f87a8]"]) { color: #64748b !important; }
        .equipment-detail :global([class*="rounded-md"]) { border-radius: .75rem; }
      `}</style>

    </div>
  )
}
