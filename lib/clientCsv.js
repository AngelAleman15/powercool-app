// Importación y exportación de clientes en CSV. Funciones puras (sin Supabase ni DOM)
// para poder probarlas con `node --test`. La importación solo AGREGA clientes nuevos:
// nunca actualiza ni borra registros existentes.

export const CSV_FIELDS = ["nombre", "email", "telefono", "direccion", "ciudad", "latitud", "longitud"]
export const MAX_IMPORT_BYTES = 1024 * 1024
export const MAX_IMPORT_ROWS = 1000
const MAX_TEXT_LENGTH = 200

const HEADER_ALIASES = {
  nombre: ["nombre", "name", "cliente", "razon social", "razonsocial", "empresa"],
  email: ["email", "e-mail", "correo", "correo electronico", "mail"],
  telefono: ["telefono", "tel", "celular", "movil", "phone"],
  direccion: ["direccion", "domicilio", "address"],
  ciudad: ["ciudad", "localidad", "city"],
  latitud: ["latitud", "lat", "latitude"],
  longitud: ["longitud", "lng", "lon", "long", "longitude"],
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeText(value) {
  return String(value ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ")
}

/** UTF-8 (con o sin BOM); si no es UTF-8 válido, Windows-1252 (CSV guardado por Excel en español). */
export function decodeCsvBytes(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, ""), encoding: "utf-8" }
  } catch {
    return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "windows-1252" }
  }
}

/** Elige `,`, `;` o tabulador según la primera línea, ignorando lo que está entre comillas. */
export function detectDelimiter(text) {
  const firstLine = String(text).split(/\r?\n/, 1)[0] || ""
  const counts = { ",": 0, ";": 0, "\t": 0 }
  let inQuotes = false
  for (const char of firstLine) {
    if (char === '"') inQuotes = !inQuotes
    else if (!inQuotes && char in counts) counts[char] += 1
  }
  const [best, count] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]
  return count > 0 ? best : ","
}

export function parseCsv(text, delimiter = detectDelimiter(text)) {
  const rows = []
  let row = []
  let value = ""
  let inQuotes = false
  let line = 1
  let rowLine = 1
  const pushRow = () => {
    row.push(value.trim())
    if (row.some(Boolean)) rows.push({ line: rowLine, cells: row })
    row = []
    value = ""
  }
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    const next = text[i + 1]
    if (char === '"' && inQuotes && next === '"') { value += '"'; i += 1; continue }
    if (char === '"') { inQuotes = !inQuotes; continue }
    if (!inQuotes && char === delimiter) { row.push(value.trim()); value = ""; continue }
    if (!inQuotes && (char === "\n" || char === "\r")) {
      if (char === "\r" && next === "\n") i += 1
      line += 1
      pushRow()
      rowLine = line
      continue
    }
    if (char === "\n") line += 1
    value += char
  }
  pushRow()
  return { rows, unterminatedQuote: inQuotes }
}

function mapHeaders(headerCells) {
  const map = {}
  headerCells.forEach((cell, index) => {
    const key = normalizeText(cell).replace(/[_]/g, " ")
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (map[field] === undefined && aliases.includes(key)) map[field] = index
    }
  })
  return map
}

function toCoordinate(raw, min, max) {
  if (!raw) return { value: null }
  const number = Number(String(raw).replace(",", "."))
  if (!Number.isFinite(number) || number < min || number > max) return { error: true }
  return { value: number }
}

export const duplicateKey = (client) => `${normalizeText(client.nombre)}|${normalizeText(client.email)}`

/**
 * Analiza un CSV ya decodificado y devuelve qué se importaría, sin escribir nada.
 * @param {string} text
 * @param {Array<{ nombre?: string, email?: string }>} existingClients
 */
export function analyzeClientCsv(text, existingClients = []) {
  const result = { fatal: "", delimiter: ",", total: 0, valid: [], issues: [], duplicatesInFile: 0, duplicatesExisting: 0 }
  if (!String(text).trim()) { result.fatal = "El archivo está vacío."; return result }
  if (/\u0000/.test(text)) { result.fatal = "El archivo no es un CSV de texto. Guárdalo como «CSV (delimitado por comas)» o «CSV UTF-8»."; return result }

  result.delimiter = detectDelimiter(text)
  const { rows, unterminatedQuote } = parseCsv(text, result.delimiter)
  if (unterminatedQuote) { result.fatal = "El archivo tiene comillas sin cerrar. Revisa el formato del CSV."; return result }
  if (rows.length < 2) { result.fatal = "El archivo no tiene filas de clientes debajo de los encabezados."; return result }

  const columns = mapHeaders(rows[0].cells)
  if (columns.nombre === undefined) { result.fatal = "Falta la columna «nombre». La primera fila debe tener los encabezados (por ejemplo: nombre, email, telefono, direccion, ciudad)."; return result }

  const dataRows = rows.slice(1)
  result.total = dataRows.length
  if (dataRows.length > MAX_IMPORT_ROWS) { result.fatal = `El archivo tiene ${dataRows.length} filas. El máximo por importación es ${MAX_IMPORT_ROWS}; divídelo en partes.`; return result }

  const existing = new Set(existingClients.map(duplicateKey))
  const seen = new Set()
  for (const { line, cells } of dataRows) {
    const read = (field) => (columns[field] === undefined ? "" : String(cells[columns[field]] ?? "").trim())
    const record = Object.fromEntries(CSV_FIELDS.map((field) => [field, read(field)]))
    const problems = []
    if (!record.nombre) problems.push("falta el nombre")
    if (record.nombre.length > MAX_TEXT_LENGTH) problems.push("el nombre es demasiado largo")
    if (record.email && !EMAIL_PATTERN.test(record.email)) problems.push("el correo no es válido")
    const lat = toCoordinate(record.latitud, -90, 90)
    const lng = toCoordinate(record.longitud, -180, 180)
    if (lat.error) problems.push("la latitud no es un número válido")
    if (lng.error) problems.push("la longitud no es un número válido")
    if (problems.length) { result.issues.push({ line, reason: problems.join(", ") }); continue }

    const client = { ...record, email: record.email || null, telefono: record.telefono || null, direccion: record.direccion || null, ciudad: record.ciudad || null, latitud: lat.value, longitud: lng.value }
    const key = duplicateKey(client)
    if (existing.has(key)) { result.duplicatesExisting += 1; result.issues.push({ line, reason: "ya existe un cliente con el mismo nombre y correo (no se modifica)" }); continue }
    if (seen.has(key)) { result.duplicatesInFile += 1; result.issues.push({ line, reason: "repetido dentro del archivo" }); continue }
    seen.add(key)
    result.valid.push({ line, client })
  }
  return result
}

// Celdas que una hoja de cálculo interpretaría como fórmula. Los teléfonos "+598…" no se tocan.
const FORMULA_PATTERN = /^(?:[=@\t\r]|[+-](?![\d\s().-]*$))/

export function escapeCsvCell(value) {
  let text = String(value ?? "")
  if (FORMULA_PATTERN.test(text)) text = `'${text}`
  return /[",;\t\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** CSV UTF-8 con BOM y CRLF: Excel lo abre con tildes correctas. */
export function buildClientCsv(clients) {
  const lines = [CSV_FIELDS.join(","), ...clients.map((client) => CSV_FIELDS.map((field) => escapeCsvCell(client[field])).join(","))]
  return `﻿${lines.join("\r\n")}\r\n`
}
