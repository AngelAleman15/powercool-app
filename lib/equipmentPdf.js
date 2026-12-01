import { jsPDF } from "jspdf"
import QRCode from "qrcode"

// Ficha de equipo en PDF con texto real (seleccionable y liviano).
// Reemplaza la captura con html2canvas, que falla con los colores oklch() de Tailwind v4.

const ESTADOS_SERVICIO = { pendiente: "Pendiente", en_proceso: "En proceso", completado: "Completado", cancelado: "Cancelado" }
const MARGIN = 18
const PAGE_BOTTOM = 280

function formatDate(value) {
  if (!value) return "—"
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? new Date(`${value}T12:00:00`) : new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("es-UY")
}

/**
 * @param {{ equipo: any, historial: any[], includeHistory: boolean, origin: string, estadoOperativo: string }} input
 */
export async function buildEquipmentPdf({ equipo, historial, includeHistory, origin, estadoOperativo }) {
  const pdf = new jsPDF({ unit: "mm", format: "a4" })
  const width = pdf.internal.pageSize.getWidth()
  let y = MARGIN

  const ensureSpace = (needed) => {
    if (y + needed > PAGE_BOTTOM) { pdf.addPage(); y = MARGIN }
  }

  pdf.setFont("helvetica", "bold").setFontSize(9).setTextColor(20, 99, 216)
  pdf.text("POWERCOOL · FICHA DE EQUIPO", MARGIN, y)
  y += 8
  pdf.setFontSize(18).setTextColor(15, 23, 42)
  pdf.text(`${equipo.marca || "Equipo"} ${equipo.modelo || ""}`.trim(), MARGIN, y, { maxWidth: width - MARGIN * 2 - 42 })
  y += 7
  pdf.setFont("helvetica", "normal").setFontSize(10).setTextColor(100, 116, 139)
  pdf.text(`Generada el ${new Date().toLocaleString("es-UY")}`, MARGIN, y)

  const qr = await QRCode.toDataURL(`${origin}/equipos/${equipo.id}`, { width: 240, margin: 1 })
  pdf.addImage(qr, "PNG", width - MARGIN - 36, MARGIN - 4, 36, 36)
  y = Math.max(y, MARGIN + 34) + 6

  const row = (label, value) => {
    ensureSpace(8)
    pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor(100, 116, 139)
    pdf.text(label, MARGIN, y)
    pdf.setFont("helvetica", "bold").setFontSize(10).setTextColor(15, 23, 42)
    pdf.text(String(value || "—"), MARGIN + 42, y, { maxWidth: width - MARGIN * 2 - 42 })
    y += 7
  }
  const section = (title) => {
    ensureSpace(14)
    y += 3
    pdf.setDrawColor(226, 232, 240).line(MARGIN, y, width - MARGIN, y)
    y += 7
    pdf.setFont("helvetica", "bold").setFontSize(12).setTextColor(15, 23, 42)
    pdf.text(title, MARGIN, y)
    y += 7
  }

  section("Equipo")
  row("Marca", equipo.marca)
  row("Modelo", equipo.modelo)
  row("Tipo", equipo.tipo)
  row("Capacidad", equipo.capacidad)
  row("Ubicación", equipo.ubicacion)
  row("Estado operativo", estadoOperativo)
  row("Identificador", equipo.id)

  section("Cliente")
  if (equipo.clientes) {
    row("Nombre", equipo.clientes.nombre)
    row("Correo", equipo.clientes.email)
    row("Teléfono", equipo.clientes.telefono)
    row("Ciudad", equipo.clientes.ciudad)
  } else {
    row("Cliente", equipo.cliente_id ? "No disponible para tu rol" : "Sin cliente asignado")
  }

  if (includeHistory) {
    section("Historial de servicios")
    if (!historial.length) row("", "Sin servicios registrados")
    for (const item of historial) {
      row(formatDate(item.fecha_programada || item.created_at), `${item.tipo === "abono" ? "Abono" : "Mantenimiento"} · ${ESTADOS_SERVICIO[item.estado] || item.estado || "—"}`)
    }
  }

  return pdf
}
