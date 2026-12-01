// Contrato Codex: "los botones de escritura necesitan rol de staff además de permiso del módulo".
// Es solo UX; la autorización efectiva está en RLS.

const STAFF_ROLES = new Set(["admin", "owner", "tecnico"])

/**
 * @param {string | null | undefined} role
 * @param {Record<string, boolean> | null | undefined} permissions
 * @param {"clientes" | "equipos" | "tramites" | "repuestos"} module
 */
export function canWriteModule(role, permissions, module) {
  if (role === "admin") return true
  return STAFF_ROLES.has(String(role)) && permissions?.[module] === true
}
