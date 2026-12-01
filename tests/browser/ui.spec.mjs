import { test, expect } from '@playwright/test'

// UI states against a fully simulated Supabase (same isolation model as auth.spec.mjs).
// Data below is fixture data: these tests verify presentation, never real records or RLS.

const SUPABASE = 'http://127.0.0.1:54321'
const ME = '00000000-0000-4000-8000-0000000000a1'
const OTHER = '00000000-0000-4000-8000-0000000000b2'
const ALL_MODULES = ['dashboard', 'clientes', 'equipos', 'tramites', 'repuestos', 'admin']

const fixtures = {
  clientes: [
    { id: 'c1', nombre: 'Cliente Norte', email: 'norte@example.invalid', telefono: '099 000 001', ciudad: 'Montevideo', estado: 'activo', status: 'activo', created_at: '2026-10-02T12:00:00Z', updated_at: '2026-11-20T12:00:00Z' },
    { id: 'c2', nombre: 'Cliente Sur', email: null, telefono: null, ciudad: 'Canelones', estado: 'inactivo', status: 'inactivo', created_at: '2026-11-05T12:00:00Z', updated_at: null },
  ],
  equipos: [
    { id: 'e1', marca: 'Marca A', modelo: 'Modelo 1', ubicacion: 'Sala', tipo: 'split', capacidad: '12000 BTU', estado_operativo: 'operativo', prioridad: 'normal', cliente_id: 'c1', clientes: { id: 'c1', nombre: 'Cliente Norte' }, created_at: '2026-10-03T12:00:00Z' },
    { id: 'e2', marca: 'Marca B', modelo: 'Modelo 2', ubicacion: 'Depósito', tipo: 'central', capacidad: null, estado_operativo: 'critico', prioridad: 'critico', cliente_id: 'c9', clientes: null, created_at: '2026-11-10T12:00:00Z' },
  ],
  tramites: [
    { id: 't1', tipo: 'mantenimiento', estado: 'pendiente', descripcion: 'Limpieza de filtros', monto: 1500, moneda: 'UYU', fecha_programada: '2026-12-05', cliente_id: 'c1', equipo_id: 'e1', clientes: { id: 'c1', nombre: 'Cliente Norte' }, equipos: { id: 'e1', marca: 'Marca A', modelo: 'Modelo 1' }, created_at: '2026-11-25T12:00:00Z' },
    { id: 't2', tipo: 'mantenimiento', estado: 'en_proceso', descripcion: null, monto: null, moneda: 'USD', fecha_programada: '2026-12-01', cliente_id: 'c9', equipo_id: 'e9', clientes: null, equipos: null, created_at: '2026-11-26T12:00:00Z' },
    { id: 't3', tipo: 'abono', estado: 'completado', descripcion: 'Cuota', monto: 100, moneda: 'USD', fecha_programada: '2026-11-01', cliente_id: 'c1', equipo_id: null, clientes: { id: 'c1', nombre: 'Cliente Norte' }, equipos: null, created_at: '2026-11-01T12:00:00Z' },
  ],
  repuestos: [
    { id: 'r1', nombre: 'Filtro', codigo: 'F-1', categoria: 'Filtros', stock_actual: 1, stock_minimo: 3, unidad: 'unidades', activo: true, created_at: '2026-11-01T12:00:00Z' },
    { id: 'r2', nombre: 'Capacitor', codigo: null, categoria: null, stock_actual: 8, stock_minimo: 2, unidad: 'unidades', activo: true, created_at: '2026-11-01T12:00:00Z' },
  ],
  movimientos_repuestos: [
    { id: 'm1', repuesto_id: 'r1', tipo: 'salida', cantidad: 1, motivo: 'Consumo', usuario: ME, fecha_movimiento: '2026-11-29T15:00:00Z', created_at: '2026-11-29T15:00:00Z' },
    { id: 'm2', repuesto_id: 'r2', tipo: 'ingreso', cantidad: 4, motivo: null, usuario: OTHER, fecha_movimiento: '2026-11-28T15:00:00Z', created_at: '2026-11-28T15:00:00Z' },
  ],
}

function rolePermissions(role) {
  const enabled = role === 'admin' || role === 'owner' ? ALL_MODULES : role === 'tecnico' ? ['dashboard', 'equipos', 'tramites'] : ['dashboard', 'equipos']
  return ALL_MODULES.map((module) => ({ role, module, can_access: enabled.includes(module) }))
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ role?: string, data?: 'ok' | 'empty' | 'error' | 'slow', userError?: boolean, logoutError?: boolean }} options
 */
async function mockSupabase(page, { role = 'admin', data = 'ok', userError = false, logoutError = false } = {}) {
  const user = { id: ME, email: 'ui@example.invalid', role: 'authenticated', aud: 'authenticated', user_metadata: { full_name: 'Prueba UI' } }
  const payload = Buffer.from(JSON.stringify({ sub: ME, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
  const session = { access_token: `eyJhbGciOiJIUzI1NiJ9.${payload}.test`, refresh_token: 'ui-refresh', token_type: 'bearer', expires_in: 3600, user }
  const profiles = [
    { id: ME, email: user.email, full_name: 'Prueba UI', role },
    { id: OTHER, email: 'otra@example.invalid', full_name: 'Otra persona', role: 'tecnico' },
  ]

  await page.route(`${SUPABASE}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    if (path.endsWith('/token')) return route.fulfill({ json: session })
    if (path.endsWith('/logout')) return logoutError ? route.fulfill({ status: 500, json: { message: 'logout failed' } }) : route.fulfill({ status: 204 })
    if (path.endsWith('/user')) return userError ? route.fulfill({ status: 500, json: { message: 'unavailable' } }) : route.fulfill({ json: user })
    if (!path.startsWith('/rest/v1/')) return route.abort()

    const table = path.slice('/rest/v1/'.length)
    // .single() pide un objeto; .maybeSingle() y las listas reciben un array.
    const wantsObject = (request.headers().accept || '').includes('vnd.pgrst.object')
    const idFilter = url.searchParams.get('id')?.replace('eq.', '')
    if (table === 'profiles') {
      const rows = idFilter ? profiles.filter((row) => row.id === idFilter) : profiles
      return route.fulfill({ json: wantsObject ? rows[0] : rows })
    }
    if (table === 'role_permissions') {
      const roleFilter = url.searchParams.get('role')?.replace('eq.', '')
      return route.fulfill({ json: roleFilter ? rolePermissions(roleFilter) : ['admin', 'owner', 'tecnico', 'visor'].flatMap(rolePermissions) })
    }
    if (request.method() !== 'GET') return route.fulfill({ status: 403, json: { message: 'writes are not simulated' } })
    if (data === 'error') return route.fulfill({ status: 500, json: { message: 'simulated failure', code: 'XX000' } })
    if (data === 'slow') await new Promise((resolve) => setTimeout(resolve, 2500))

    const rows = data === 'empty' ? [] : fixtures[table] || []
    const filtered = idFilter ? rows.filter((row) => String(row.id) === idFilter) : rows
    if (wantsObject) {
      return filtered[0] ? route.fulfill({ json: filtered[0] }) : route.fulfill({ status: 406, json: { code: 'PGRST116', message: 'no rows' } })
    }
    return route.fulfill({ json: filtered })
  })
}

async function signIn(page) {
  await page.goto('/auth')
  await page.getByLabel('Correo electrónico').fill('ui@example.invalid')
  await page.getByLabel('Código de acceso', { exact: true }).fill('isolated-ui-password')
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: /Bienvenido/ })).toBeVisible()
}

async function expectNoHorizontalOverflow(page, label) {
  const sizes = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }))
  expect(sizes.scroll, `${label}: horizontal overflow`).toBeLessThanOrEqual(sizes.inner)
}

const ROUTES = ['/', '/clientes', '/clientes/c1', '/equipos', '/equipos/nuevo', '/equipos/e1', '/tramites', '/tramites/t1', '/calendario', '/inventario', '/escanear-qr', '/configuracion', '/admin']
const SCREENSHOT_ROUTES = ['/', '/tramites', '/inventario', '/admin', '/configuracion', '/clientes']
const VIEWPORTS = [[360, 800], [390, 844], [768, 1024], [1280, 720], [1440, 900], [1920, 1080]]

test.describe('UI · layout', () => {
  test.skip(({ isMobile }) => isMobile, 'viewports are set explicitly')

  for (const [width, height] of VIEWPORTS) {
    test(`all routes render without overflow at ${width}x${height}`, async ({ page }, testInfo) => {
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      await page.setViewportSize({ width, height })
      await mockSupabase(page)
      await signIn(page)
      for (const route of ROUTES) {
        await page.goto(route)
        await expect(page.locator('h1').first(), route).toBeVisible()
        await expect(page, `${route} must not redirect`).toHaveURL(new RegExp(`${route.replace(/\//g, '\/')}$`))
        await page.waitForLoadState('networkidle')
        await expectNoHorizontalOverflow(page, `${route} @${width}`)
        if ([390, 1280].includes(width) && SCREENSHOT_ROUTES.includes(route)) {
          await page.screenshot({ path: testInfo.outputPath(`${width}${route.replace(/\//g, '_') || '_home'}.png`), fullPage: width === 390 })
        }
      }
      expect(errors).toEqual([])
    })
  }
})

test.describe('UI · states and permissions', () => {
  test.skip(({ isMobile }) => isMobile, 'covered by the layout suite')

  test('loading state shows skeletons before data', async ({ page }) => {
    await mockSupabase(page, { data: 'slow' })
    await signIn(page)
    await expect(page.getByLabel('Cargando métrica').first()).toBeVisible()
    await expect(page.getByText('Equipos registrados')).toBeVisible()
    await expect(page.getByLabel('Cargando métrica')).toHaveCount(0, { timeout: 8000 })
  })

  test('load failures are explained with a retry', async ({ page }) => {
    await mockSupabase(page, { data: 'error' })
    await signIn(page)
    await expect(page.getByRole('alert').filter({ hasText: 'No se pudo cargar el resumen' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    for (const [route, text] of [['/equipos', 'No se pudieron cargar los equipos'], ['/clientes', 'No se pudieron cargar los clientes'], ['/inventario', 'No se pudo cargar el inventario'], ['/tramites', 'No se pudieron cargar todos los datos'], ['/tramites/t1', 'No se pudo cargar el servicio'], ['/equipos/e1', 'No se pudo cargar el equipo'], ['/clientes/c1', 'No se pudo cargar el cliente']]) {
      await page.goto(route)
      await expect(page.getByRole('alert').filter({ hasText: text }), route).toBeVisible()
    }
  })

  test('empty states say what to do next', async ({ page }) => {
    await mockSupabase(page, { data: 'empty' })
    await signIn(page)
    await expect(page.getByText('No hay mantenimientos pendientes.')).toBeVisible()
    await page.goto('/equipos')
    await expect(page.getByText('Todavía no hay equipos registrados.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Registrar equipo' })).toBeVisible()
    await page.goto('/clientes')
    await expect(page.getByText('Todavía no hay clientes registrados.')).toBeVisible()
    await page.goto('/inventario')
    await expect(page.getByRole('button', { name: 'Crear el primer repuesto' })).toBeVisible()
    await page.goto('/tramites')
    await expect(page.getByText('No hay mantenimientos activos')).toBeVisible()
  })

  test('technician sees only permitted modules', async ({ page }) => {
    await mockSupabase(page, { role: 'tecnico' })
    await signIn(page)
    const nav = page.getByRole('navigation', { name: 'Navegación principal' })
    await expect(nav.getByRole('link', { name: 'Servicios' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Clientes' })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: 'Inventario' })).toHaveCount(0)
    await page.goto('/inventario')
    await expect(page).toHaveURL(/\/sin-acceso$/)
    await page.goto('/configuracion')
    await expect(page.getByRole('heading', { name: 'Notificaciones' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Usuarios y permisos' })).toHaveCount(0)
  })

  test('relations hidden by RLS read as unavailable, not unassigned', async ({ page }) => {
    await mockSupabase(page)
    await signIn(page)
    await page.goto('/tramites')
    await expect(page.getByText('Equipo no disponible')).toBeVisible()
    await expect(page.getByText('Cliente no disponible')).toBeVisible()
    await page.goto('/equipos/e2')
    await expect(page.getByText('El cliente asignado no está disponible para tu rol.')).toBeVisible()
  })

  test('inventory shows the movement author', async ({ page }) => {
    await mockSupabase(page)
    await signIn(page)
    await page.goto('/inventario')
    await expect(page.getByText(/· Tú$/)).toBeVisible()
    await expect(page.getByText(/· Otro usuario$/)).toBeVisible()
  })

  test('admin cannot change their own role', async ({ page }) => {
    await mockSupabase(page)
    await signIn(page)
    await page.goto('/admin')
    await expect(page.getByRole('heading', { name: 'Permisos por rol' })).toBeVisible()
    await expect(page.locator(`#role-${ME}`)).toBeDisabled()
    await expect(page.locator(`#role-${OTHER}`)).toBeEnabled()
  })

  test('new service from Historial defaults to maintenance and closes on Escape', async ({ page }) => {
    await mockSupabase(page)
    await signIn(page)
    await page.goto('/tramites')
    await page.getByRole('button', { name: 'Historial' }).click()
    const trigger = page.getByRole('button', { name: 'Nuevo servicio' })
    await trigger.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Nuevo mantenimiento' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Mantenimiento' })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('a failed sign-out keeps the session and says so', async ({ page }) => {
    // Un 500 del servidor no impide el cierre local (supabase-js lo ignora con scope local).
    // signOut() devuelve false solo si falla lo local: se simula un almacenamiento que no permite borrar el token.
    await mockSupabase(page, { logoutError: true })
    await signIn(page)
    await page.evaluate(() => {
      const original = Storage.prototype.removeItem
      Storage.prototype.removeItem = function (key) {
        if (String(key).endsWith('-auth-token')) throw new Error('storage locked')
        return original.call(this, key)
      }
    })
    await page.getByRole('button', { name: 'Cerrar sesión' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'No se pudo cerrar la sesión' })).toBeVisible()
    await expect(page).toHaveURL(/\/$/)
  })

  test('a session that cannot be validated explains the error and offers retry', async ({ page }) => {
    await mockSupabase(page, { userError: true })
    await page.goto('/auth')
    await page.getByLabel('Correo electrónico').fill('ui@example.invalid')
    await page.getByLabel('Código de acceso', { exact: true }).fill('isolated-ui-password')
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'No se pudo validar el acceso' })).toBeVisible()
    // BR-04: en rutas protegidas no se redirige en silencio; se ofrece Reintentar y Cerrar sesión.
    await page.goto('/equipos')
    const panel = page.getByRole('alert').filter({ hasText: 'No se pudo validar tu sesión' })
    await expect(panel).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()
  })
})
