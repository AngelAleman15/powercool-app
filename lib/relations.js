// Joins de Supabase (equipos(...), clientes(...)) pueden llegar en null por dos
// motivos distintos: el registro no tiene relación asignada, o la RLS por módulo
// no permite leer la fila relacionada. La interfaz los distingue para no decir
// "sin asignar" cuando el dato existe pero el rol no puede verlo.

function first(value) {
  return Array.isArray(value) ? value[0] || null : value || null
}

export function equipmentLabel(record) {
  const equipo = first(record?.equipos)
  if (equipo) return `${equipo.marca || "Equipo"} ${equipo.modelo || ""}`.trim()
  return record?.equipo_id ? "Equipo no disponible" : "Sin equipo asignado"
}

export function clientLabel(record) {
  const cliente = first(record?.clientes)
  if (cliente?.nombre) return cliente.nombre
  return record?.cliente_id ? "Cliente no disponible" : "Sin cliente asignado"
}

/** true cuando hay ID pero la fila relacionada no llegó (probable restricción de acceso). */
export function isRelationHidden(record, relation, idKey) {
  return Boolean(record?.[idKey]) && !first(record?.[relation])
}
