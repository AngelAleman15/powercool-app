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

const AUTH_MESSAGES = {
  otp_disabled: "No hay una cuenta activa con ese correo. Pide a un administrador que la cree.",
  signup_disabled: "No hay una cuenta activa con ese correo. Pide a un administrador que la cree.",
  user_not_found: "No hay una cuenta activa con ese correo. Pide a un administrador que la cree.",
  email_address_invalid: "El correo electrónico no es válido.",
  weak_password: "El código es demasiado débil. Usa al menos 8 caracteres combinando letras y números.",
  same_password: "El código nuevo debe ser distinto del anterior.",
  otp_expired: "El enlace venció o ya se usó. Solicita uno nuevo.",
  flow_state_expired: "El enlace venció o ya se usó. Solicita uno nuevo.",
  session_not_found: "La sesión del enlace ya no es válida. Solicita uno nuevo.",
  over_email_send_rate_limit: "Se enviaron demasiados correos. Espera un rato antes de pedir otro enlace.",
  over_request_rate_limit: "Demasiados intentos seguidos. Espera unos minutos e inténtalo otra vez.",
}

/**
 * Errores de Supabase Auth (AuthApiError) en español, sin exponer mensajes internos en inglés.
 * @param {unknown} error
 * @param {string} fallback
 */
export function describeAuthError(error, fallback = "No se pudo completar la operación. Inténtalo nuevamente.") {
  const err = /** @type {{ code?: string, message?: string, status?: number, name?: string }} */ (error || {})
  const text = String(err.message || "")
  if (err.code && AUTH_MESSAGES[err.code]) return AUTH_MESSAGES[err.code]
  if (/signups not allowed|user not found/i.test(text)) return AUTH_MESSAGES.otp_disabled
  if (err.status === 429 || /rate limit|too many/i.test(text)) return AUTH_MESSAGES.over_request_rate_limit
  if (/expired|invalid.*(link|token)/i.test(text)) return AUTH_MESSAGES.otp_expired
  if (err.name === "AuthRetryableFetchError" || /failed to fetch|network/i.test(text)) return "No hay conexión con el servidor. Revisa tu red e inténtalo nuevamente."
  return fallback
}
