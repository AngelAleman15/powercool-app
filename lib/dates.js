/** Parses a `YYYY-MM-DD` value as a local calendar date (avoids the UTC off-by-one shift). */
export function parseLocalDate(value) {
  if (!value) return null
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day)
}

export function formatLocalDate(value, options) {
  const date = parseLocalDate(value)
  return date ? date.toLocaleDateString("es-UY", options) : "Sin fecha"
}
