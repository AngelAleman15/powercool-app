# Aceptación final de producto — PowerCool

Fecha: 2026-12-01 · Rama de producto: `feature/claude-ui-audit` (PR #2, borrador) · Integración oficial: `integration/sprint-02` (Codex), probada junto con esta rama.

## Veredicto

**El frontend está listo para aceptación funcional en staging, con tres condiciones para producción:**

1. Aplicar las migraciones de Codex (RLS por módulo, idempotencia de inventario, integridad de servicios, ADR-001). La UI las usa y las validó contra Supabase real local.
2. Configurar las variables del entorno (`NEXT_PUBLIC_SUPABASE_*` y `NEXT_PUBLIC_APP_URL`).
3. Completar la lista manual (`MANUAL_TEST_CHECKLIST.md`), en especial cámara física, correo real y PDF impreso.

**No apto todavía:** notificaciones push con la app cerrada. Es un requisito del propietario y el backend no existe (BR-13). La interfaz está preparada y no promete avisos que no puede enviar.

## Resultados consolidados

Última corrida: 2026-12-01, sobre `integration/sprint-02` + esta rama.

| Tipo | Suite | Resultado |
| --- | --- | --- |
| Estática | `eslint .`, `tsc --noEmit`, `next build` | 0 errores · OK · OK |
| Unitaria | `npm test` (Codex 17 + CSV de Claude 12) | 29/29 |
| Simulada | `auth.spec.mjs` (Codex) + `ui.spec.mjs` (Claude) | 22/22 |
| **Real** | `tests/staging/claude/` (funcional, CSV/PDF, QR, cámara virtual, auditoría 4 roles) | **46/46** |
| **Real** | `tests/staging/browser/compatibility.spec.mjs` (Codex) | **8/8** |
| Manual | `MANUAL_TEST_CHECKLIST.md` | 10 pendientes (1 bloqueada) |

"Real" significa Supabase local de Codex: PostgreSQL 17, Auth, PostgREST, RLS y RPC reales, con usuarios ficticios por rol. No es producción.

## Estado por área

| Área | Estado | Tipo de evidencia |
| --- | --- | --- |
| Acceso: login, sesión, expiración, reintento, cierre | PASS | Real |
| Permisos de los 4 roles (UI + API) | PASS | Real |
| Panel | PASS | Real |
| Clientes: alta, edición, consulta | PASS | Real |
| CSV: importación (válido, Excel/Windows-1252, `;`, tildes, duplicados, vacío, formato, columnas, tamaño, fallo parcial, permiso) | PASS | Real (+ fallos de servidor inyectados) + unitarias |
| CSV: exportación coherente | PASS | Real |
| Equipos: alta, estado, ficha | PASS | Real |
| PDF: descarga, contenido, QR incluido | PASS | Real. Legibilidad e impresión: manual |
| QR: generación, decodificación, navegación, inválido, inexistente, sin permiso, lecturas repetidas | PASS | Real |
| QR: cámara virtual en vivo | PASS | Real (cámara simulada por Chromium) |
| QR: cámara denegada / no disponible | PASS | Simulada (respuesta del navegador inyectada) |
| QR: cámara física | Pendiente | Manual |
| Servicios: mantenimientos, abonos, estado, edición | PASS | Real |
| Calendario | PASS | Real |
| Inventario: alta, movimientos, stock, autor, idempotencia | PASS | Real |
| Administración: matriz, propio rol bloqueado | PASS | Real |
| Formularios: no se pierden datos con Escape; doble clic no duplica | PASS | Real |
| Auditoría (textos inválidos, ClimaControl, desbordes, nombres y etiquetas accesibles) en 4 roles × 2 tamaños | PASS | Real |
| Responsive 360/390/768/1280/1440/1920 | PASS | Simulada |
| Push: interfaz sin servidor | PASS | Real |
| Push: activar, dispositivos, prueba, entrega | BLOCKED | Sin backend (BR-13) |
| Correo de activación real | Pendiente | Manual |

## Corregido en la validación final (Sprint 03)

Lo que se encontró al probar con backend real y ya está corregido:

- **Exportación PDF rota** en todos los navegadores.
- **Cambio de estado de servicios** que no respondía al clic.
- **Importación CSV:** separador incorrecto con `;` en direcciones, sin control de duplicados ni de tamaño, y un fallo único sin detalle.
- **Lectura de QR desde imagen** intermitente en Windows.
- **Errores de autenticación** mostrados en inglés y mención del proveedor ("Supabase") en textos para el usuario.
- **Alertas de mantenimiento** calculadas con la fecha en UTC (un día antes).
- **Escape** descartaba formularios a medio cargar.
- **Filtros sin etiqueta** en la ficha de cliente.
- **Tildes** faltantes en los estados de equipo.

Detalle en `UI_AUDIT.md` y `TEST_REPORT.md`.

## Limitaciones conocidas

- **Push:** sin servidor de envío. Las alertas internas funcionan con la app abierta.
- **`LocalNotifications`:** banner de recordatorios que nada crea hoy. No molesta; retirarlo requiere autorización.
- **Fichas de cliente y equipo:** conservan estilos heredados (P3, visual).
- **Autor de movimientos:** se muestra "Tú" / "Otro usuario". Mostrar nombres requiere una proyección autorizada (BR-09, diferido por Codex).
- **Datos de QA:** los registros "QA Claude …" se acumulan en el staging local. `npm run staging:reset` los elimina (coordinar con Codex).

## Decisiones pendientes del propietario

1. Contrato de push (BR-13) y qué dispositivos y navegadores deben cubrirse.
2. Retiro de dependencias sin uso (`recharts`, `leaflet`, `@types/leaflet`, `html2canvas`): ya autorizado, pendiente de ejecución por Codex.
3. Orden y fecha de merge de PR #1 y PR #2, y ventana de migración en producción.

## Firma de aceptación

| Rol | Nombre | Fecha | Resultado |
| --- | --- | --- | --- |
| Propietario | | | ☐ Acepta ☐ Acepta con observaciones ☐ Rechaza |
| Coordinación (Faro) | | | |
