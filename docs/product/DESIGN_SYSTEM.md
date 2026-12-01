# Sistema de diseño — PowerCool

Documenta lo que **ya existe** en el código y las reglas para mantenerlo coherente. No es un rediseño: la identidad (azul `#1463d8`, sidebar oscuro con montañas, superficies blancas sobre lienzo gris claro) se conserva.

## Tokens (`app/globals.css`)

| Token | Valor | Uso |
| --- | --- | --- |
| `--pc-canvas` | `#f7f8fb` | Fondo de página |
| `--pc-surface` | `#ffffff` | Tarjetas, tablas, modales |
| `--pc-surface-subtle` | `#f8fafc` | Encabezados de tabla, pies de formulario |
| `--pc-text` | `#162033` | Texto principal |
| `--pc-text-muted` | `#64748b` | Texto secundario (contraste AA sobre blanco) |
| `--pc-border` / `--pc-border-strong` | `#e2e8f0` / `#cbd5e1` | Bordes de superficie / de controles |
| `--pc-brand` / `--pc-brand-strong` | `#1463d8` / `#0f56bd` | Acción primaria / hover |
| `--pc-success` `--pc-warning` `--pc-danger` | `#087c5b` `#b45309` `#c9363f` | Estados |
| `--pc-radius-control` | `0.5rem` | Inputs, botones (`rounded-lg`) |
| `--pc-radius-surface` | `0.75rem` | Tarjetas y modales (`rounded-xl`) |
| `--pc-shadow-float` | sombra suave | Solo elementos flotantes (modales, popovers) |

En Tailwind se usan equivalentes `slate-*` y `blue-600/700`. **No introducir** nuevos hex (`#2a4d7a`, `#607b9f`, etc.): son restos de una paleta anterior.

## Reglas

- **Radios:** controles `rounded-lg`, superficies `rounded-xl`. `rounded-2xl`/`3xl` solo en código heredado; no extender.
- **Sombras:** superficies con borde y sin sombra (o `shadow-sm`). Sombra marcada solo para lo que flota.
- **Tarjetas:** usar listas o tablas con divisores antes que una tarjeta por dato. Métricas en una fila con `gap-px` sobre `bg-slate-200` (ver Equipos/Inventario) o tarjetas compactas en móvil.
- **Gradientes y decoración:** no. El único fondo con imagen es el sidebar/login.
- **Fuente:** Geist (variable) vía `next/font/google`, autoalojada en `/_next/static`: sin solicitudes a Google en ejecución y compatible con `font-src 'self'`. Se precarga un woff2 latino de ~29 KB. Respaldo: `ui-sans-serif, system-ui, "Segoe UI", Arial`. El build necesita acceso a Google Fonts para descargarla.
- **Capas CSS:** todo estilo global de elementos va en `@layer base`. Fuera de capa le gana a las utilidades de Tailwind v4.
- **Tipografía:** títulos de página `text-2xl/3xl font-bold tracking-tight`; secciones `text-base/lg font-semibold`; cuerpo `text-sm`. Mínimo `text-[11px]` para metadatos.
- **Objetivos táctiles:** acciones principales `min-h-11` (44 px). Navegación móvil `min-h-12`.
- **Movimiento:** `animate-pc-modal-in`, `animate-pc-overlay-in`, `animate-pc-popover-in` (≤180 ms). `prefers-reduced-motion` ya está respetado globalmente.
- **Nomenclatura:** el módulo es **Servicios** (categorías: Mantenimientos, Abonos, Historial). En código, rutas y permisos sigue siendo `tramites`. El "estado" de un servicio no es el "estado operativo" de un equipo.
- **Relaciones:** usar `equipmentLabel` / `clientLabel` (`lib/relations.js`): "no disponible" cuando hay ID pero la fila no llegó (RLS), "sin asignar" cuando no hay ID.
- **Texto:** español rioplatense neutro, tuteo ("Revisa", "Inténtalo"). Mensajes de error: qué pasó + qué hacer. Nunca nombrar la tecnología ("Supabase") ante el usuario final.

## Componentes compartidos

| Componente | Archivo | Cuándo usarlo |
| --- | --- | --- |
| `PageHeader` | `components/PageHeader.tsx` | Título, descripción y acciones de página |
| `Notice` | `components/Notice.tsx` | Feedback inline: `error` (role=alert), `success`, `info`, `warning`, con acción opcional ("Reintentar", "Cerrar") |
| `LoadErrorState` | `components/LoadErrorState.tsx` | Pantalla completa cuando un registro no se pudo cargar |
| `SwitchSessionButton` | `components/SwitchSessionButton.tsx` | Cerrar sesión y volver al login (respeta `signOut() === false`) |
| `useModalBehavior(open, onClose)` | `lib/useModalBehavior.js` | Todo modal: Escape, bloqueo de scroll, retorno de foco |
| `formatLocalDate` / `parseLocalDate` | `lib/dates.js` | Cualquier columna `date` (`fecha_programada`). No usar `new Date("YYYY-MM-DD")` |

## Patrones

**Estados de una vista de datos** (en este orden): cargando (skeleton `pc-skeleton` o spinner) → error (`Notice` error + Reintentar; métricas en "—") → vacío (mensaje que distingue "sin datos" de "sin resultados para el filtro", con acción para crear) → datos.

**Operaciones:** botón deshabilitado con texto en gerundio ("Guardando…") mientras espera; éxito con `Notice` success; error dentro del mismo contexto (dentro del modal si el formulario está en un modal). No mostrar éxito antes de la respuesta del servidor.

**Modales:** `role="dialog"`, `aria-modal`, `aria-labelledby`, botón cerrar con `aria-label="Cerrar"`, hoja inferior en móvil (`items-end`, `rounded-t-xl`) y centrado desde `sm`.

**Estados de trámite** (nunca mezclar con estados de equipo):

| Trámite | Color | Equipo | Color |
| --- | --- | --- | --- |
| Pendiente | ámbar | Operativo | esmeralda |
| En proceso | azul | Atención | azul/ámbar |
| Completado | esmeralda | En mantenimiento | ámbar |
| Cancelado | gris/rosa | Crítico / Fuera de servicio | rosa |

## Patrones agregados en Sprint 03

- **Escritura:** mostrar acciones de alta/edición solo si `canWriteModule(role, permissions, módulo)`. Para quien solo puede leer, un aviso breve ("Tu rol puede consultar…, pero no…") en lugar de un formulario que fallará.
- **Errores de operaciones:** `describeBackendError(error, { validation, conflict, fallback })`. Nunca mostrar `error.message` crudo salvo excepciones `P0001` pensadas para el usuario.
- **Reintentos:** solo se ofrece "puedes reintentar" cuando la operación es idempotente (inventario con clave). En otro caso, pedir verificar antes de repetir.
- **Sesión:** error de validación → panel con Reintentar y Cerrar sesión; nunca spinner infinito.
- **Notificaciones:** tres conceptos distintos y siempre rotulados: *Alertas internas* (se calculan al abrir la app), *Notificaciones push* (llegan con la app cerrada, requieren servidor) y *Avisos locales* (solo con la app abierta). Un estado "activo" o "enviado" solo se muestra con confirmación del servidor.
- **PDF:** generar con jsPDF como texto (no capturas de pantalla).
