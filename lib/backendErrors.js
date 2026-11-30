// Traduce errores reales de PostgREST / Postgres / Auth a mensajes para el usuario.
// Contrato con Codex (FRONTEND_CONTRACT.md, Sprint 02):
//   42501 → operación denegada (RLS / permisos)
//   23514 → validación (CHECK, coherencia cliente-equipo, montos, estados)
//   23505 → conflicto (p. ej. misma clave de idempotencia con otro contenido)
//   P0001 → excepción explícita de una función (mensaje pensado para el usuario)

const SESSION_CODES = new Set(["PGRST301", "PGRST303"])

/**
 * @param {unknown} error
 * @param {{ validation?: string, conflict?: string, fallback?: string }} [messages]
 * @returns {{ kind: "denied" | "validation" | "conflict" | "session" | "network" | "business" | "unknown", message: string }}
 */
export function describeBackendError(error, messages = {}) {
  const err = /** @type {{ code?: string, message?: string, status?: number, name?: string }} */ (error || {})
  const code = String(err.code || "")
  const text = String(err.message || "")

  if (code === "42501" || err.status === 403) {
    return { kind: "denied", message: "No tienes permiso para realizar esta operación." }
  }
  if (code === "23514" || code === "23502" || code === "22P02") {
    return { kind: "validation", message: messages.validation || "Los datos no cumplen las reglas del sistema. Revísalos e inténtalo nuevamente." }
  }
  if (code === "23505") {
    return { kind: "conflict", message: messages.conflict || "Ya existe un registro con estos datos." }
  }
  if (SESSION_CODES.has(code) || err.status === 401 || /jwt expired/i.test(text)) {
    return { kind: "session", message: "Tu sesión expiró. Vuelve a iniciar sesión para continuar." }
  }
  if (err.name === "TypeError" || /failed to fetch|network|fetch failed/i.test(text)) {
    return { kind: "network", message: "No hay conexión con el servidor. Revisa tu red e inténtalo nuevamente." }
  }
  if (code === "P0001" && text) {
    return { kind: "business", message: text }
  }
  return { kind: "unknown", message: messages.fallback || "No se pudo completar la operación. Inténtalo nuevamente." }
}
