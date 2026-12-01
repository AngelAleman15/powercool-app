import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

// Pruebas REALES contra el Supabase local de Codex (Auth, PostgREST, RLS, RPC).
// Crean registros propios con prefijo "QA Claude" y no modifican los fixtures del seed.
// Nunca apuntan a producción: playwright.config.mjs rechaza hosts que no sean loopback.

const configPath = process.env.STAGING_CONFIG || new URL('../../../.staging/config.json', import.meta.url)
const cfg = JSON.parse(readFileSync(configPath, 'utf8'))
const RUN = `QA Claude ${Date.now().toString(36)}`
const SEED_EQUIPO = '20000000-0000-4000-8000-000000000001'

async function login(page, role) {
  await page.goto('/auth')
  await page.getByLabel('Correo electrónico').fill(cfg.users[role].email)
  await page.getByLabel('Código de acceso', { exact: true }).fill(cfg.users[role].password)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: /Bienvenido/ })).toBeVisible()
}

function trackErrors(page) {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

const sidebar = (page) => page.getByRole('navigation', { name: 'Navegación principal' })

test.describe.serial('Admin · flujo operativo completo', () => {
  const cliente = `${RUN} cliente`
  const marca = `${RUN} marca`
  let clienteUrl = ''
  let equipoUrl = ''

  test('dashboard carga datos reales', async ({ page }) => {
    const errors = trackErrors(page)
    await login(page, 'admin')
    await expect(page.getByLabel('Cargando métrica')).toHaveCount(0, { timeout: 15_000 })
    await expect(page.getByRole('alert').filter({ hasText: 'No se pudo' })).toHaveCount(0)
    await expect(page.getByText('Equipos registrados')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('clientes: crear, consultar y modificar', async ({ page }) => {
    await login(page, 'admin')
    await page.goto('/clientes')
    await page.getByRole('button', { name: 'Nuevo cliente' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('input[name="nombre"]').fill(cliente)
    await dialog.locator('input[name="email"]').fill('qa-claude@example.invalid')
    await dialog.locator('input[name="ciudad"]').fill('Montevideo')
    await dialog.getByRole('button', { name: 'Crear cliente' }).click()
    await expect(page.getByText('Cliente creado.')).toBeVisible()
    await page.getByLabel('Buscar clientes').fill(cliente)
    await page.getByRole('link', { name: cliente }).first().click()
    await expect(page).toHaveURL(/\/clientes\/[0-9a-f-]+$/)
    clienteUrl = new URL(page.url()).pathname
    await expect(page.getByText(cliente).first()).toBeVisible()
    await page.getByRole('button', { name: 'Editar Cliente' }).click()
    await page.locator('input[name="telefono"]').fill('099 111 222')
    await page.getByRole('button', { name: 'Guardar Cambios' }).click()
    await expect(page.getByText('099 111 222').first()).toBeVisible()
  })

  test('equipos: registrar, cambiar estado y generar QR', async ({ page }) => {
    await login(page, 'admin')
    await page.goto('/equipos/nuevo')
    await page.getByLabel('Cliente *').selectOption({ label: `${cliente} · qa-claude@example.invalid` })
    await page.locator('input[name="marca"]').fill(marca)
    await page.locator('input[name="modelo"]').fill('M1')
    await page.getByRole('button', { name: 'Guardar equipo' }).click()
    await expect(page).toHaveURL(/\/equipos\/[0-9a-f-]+$/)
    equipoUrl = new URL(page.url()).pathname
    await expect(page.getByRole('img', { name: /Código QR del equipo/ })).toBeVisible()
    await page.goto('/equipos')
    await page.getByPlaceholder(/Buscar por equipo/).fill(marca)
    await page.getByLabel(`Cambiar estado de ${marca}`).selectOption('atencion')
    await expect(page.getByText(/Estado actualizado a «Atención»/)).toBeVisible()
  })

  test('QR: el código descargado se lee y abre la ficha', async ({ page }, testInfo) => {
    await login(page, 'admin')
    await page.goto(equipoUrl)
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('link', { name: 'Descargar QR' }).click()
    const file = testInfo.outputPath('qr.png')
    await (await downloadPromise).saveAs(file)
    await page.goto('/escanear-qr')
    await page.locator('input[type="file"]').setInputFiles(file)
    await expect(page).toHaveURL(new RegExp(`${equipoUrl}$`), { timeout: 15_000 })
    await page.goto('/escanear-qr')
    await expect(page.getByRole('link', { name: new RegExp(equipoUrl.split('/').pop()) })).toBeVisible()
  })

  test('PDF: la ficha se exporta como archivo PDF', async ({ page }, testInfo) => {
    await login(page, 'admin')
    await page.goto(equipoUrl)
    await page.getByRole('button', { name: /Exportar PDF|PDF/ }).first().click()
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('dialog').getByRole('button', { name: 'Exportar PDF' }).click()
    const download = await downloadPromise
    const file = testInfo.outputPath(download.suggestedFilename())
    await download.saveAs(file)
    expect(readFileSync(file).subarray(0, 5).toString()).toBe('%PDF-')
  })

  test('servicios: crear mantenimiento y abono, editar y cambiar estado', async ({ page }) => {
    await login(page, 'admin')
    const today = new Date()
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-15`
    await page.goto('/tramites')
    await page.getByRole('button', { name: 'Nuevo servicio' }).click()
    let dialog = page.getByRole('dialog')
    await dialog.locator('select[name="cliente_id"]').selectOption({ label: cliente })
    await dialog.locator('select[name="equipo_id"]').selectOption({ label: `${marca} M1` })
    await dialog.locator('textarea[name="descripcion"]').fill(`${RUN} limpieza`)
    await dialog.locator('input[name="monto"]').fill('1500')
    await dialog.locator('input[name="fecha_programada"]').fill(date)
    await dialog.getByRole('button', { name: 'Crear servicio' }).click()
    await expect(page.getByText('Servicio creado.')).toBeVisible()
    const card = page.locator('article').filter({ hasText: `${marca} M1` })
    await expect(card).toBeVisible()

    await card.getByRole('button', { name: 'Pendiente' }).click()
    await card.getByRole('button', { name: 'En proceso' }).click()
    await expect(page.getByText('Estado actualizado.')).toBeVisible()

    await page.getByRole('button', { name: 'Abonos' }).click()
    await page.getByRole('button', { name: 'Nuevo servicio' }).click()
    dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Nuevo abono' })).toBeVisible()
    await dialog.locator('select[name="cliente_id"]').selectOption({ label: cliente })
    await dialog.locator('select[name="equipo_id"]').selectOption({ label: `${marca} M1` })
    await dialog.locator('input[name="monto"]').fill('100')
    await dialog.getByRole('button', { name: 'Crear servicio' }).click()
    await expect(page.getByText('Servicio creado.')).toBeVisible()

    await page.getByRole('button', { name: 'Mantenimientos' }).click()
    await page.locator('article').filter({ hasText: `${marca} M1` }).getByRole('link', { name: 'Ver detalles' }).click()
    await page.getByRole('button', { name: 'Editar servicio' }).click()
    await page.getByRole('dialog').getByLabel('Importe').fill('1800')
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.getByText(/1\.800/)).toBeVisible()
  })

  test('calendario muestra el mantenimiento programado', async ({ page }) => {
    await login(page, 'admin')
    await page.goto('/calendario')
    // Vista Agenda: en Mes, los días con muchos eventos (datos de QA acumulados) se agrupan en "+N más".
    await page.getByRole('button', { name: 'Agenda' }).click()
    const event = page.getByText(`${marca} M1`, { exact: false }).first()
    await expect(event).toBeVisible({ timeout: 15_000 })
    await event.click()
    await expect(page.getByRole('dialog', { name: 'Detalle del servicio' })).toBeVisible()
  })

  test('CSV: exporta los clientes filtrados', async ({ page }, testInfo) => {
    await login(page, 'admin')
    await page.goto('/clientes')
    await page.getByLabel('Buscar clientes').fill(cliente)
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exportar CSV' }).click()
    const file = testInfo.outputPath('clientes.csv')
    await (await downloadPromise).saveAs(file)
    const content = readFileSync(file, 'utf8')
    expect(content.split('\n')[0]).toContain('nombre')
    expect(content).toContain(cliente)
    expect(clienteUrl).not.toBe('')
  })
})

test('inventario: alta de repuesto, ingreso, salida y autor real', async ({ page }) => {
  await login(page, 'admin')
  const repuesto = `${RUN} repuesto`
  await page.goto('/inventario')
  await page.getByRole('button', { name: '+ Nuevo repuesto' }).click()
  await page.getByLabel('Nombre *').fill(repuesto)
  await page.getByLabel('Stock inicial *').fill('5')
  await page.getByLabel('Stock mínimo *').fill('2')
  await page.getByRole('button', { name: 'Crear repuesto' }).click()
  await expect(page.getByText(`Repuesto «${repuesto}» creado.`)).toBeVisible()

  const form = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Registrar movimiento' }) })
  await form.getByLabel('Repuesto').selectOption({ label: repuesto })
  await form.getByLabel('Tipo').selectOption('ingreso')
  await form.getByLabel('Cantidad').fill('3')
  await form.getByRole('button', { name: 'Registrar movimiento' }).click()
  await expect(page.getByText(/Movimiento registrado: ingreso de 3/)).toBeVisible()
  await expect(page.locator('article').filter({ hasText: repuesto })).toContainText('8')

  await form.getByLabel('Tipo').selectOption('salida')
  await form.getByLabel('Cantidad').fill('20')
  await form.getByRole('button', { name: 'Registrar movimiento' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Stock insuficiente' })).toBeVisible()

  await form.getByLabel('Cantidad').fill('2')
  await form.getByRole('button', { name: 'Registrar movimiento' }).click()
  await expect(page.getByText(/Movimiento registrado: salida de 2/)).toBeVisible()
  await expect(page.locator('article').filter({ hasText: repuesto })).toContainText('6')
  const history = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Últimos movimientos' }) })
  await expect(history.locator('div.min-w-0').filter({ hasText: repuesto }).first()).toContainText('Tú')
})

test('inventario: reintento con la misma intención no duplica el movimiento', async ({ page }) => {
  await login(page, 'admin')
  await page.goto('/inventario')
  const repuesto = `${RUN} idem`
  await page.getByRole('button', { name: '+ Nuevo repuesto' }).click()
  await page.getByLabel('Nombre *').fill(repuesto)
  await page.getByLabel('Stock inicial *').fill('10')
  await page.getByLabel('Stock mínimo *').fill('1')
  await page.getByRole('button', { name: 'Crear repuesto' }).click()
  await expect(page.getByText(`Repuesto «${repuesto}» creado.`)).toBeVisible()

  // Falla de red inyectada DESPUÉS de que el servidor real procesó la petición: la respuesta se pierde.
  let dropped = false
  await page.route('**/rest/v1/rpc/registrar_movimiento_repuesto', async (route) => {
    const response = await route.fetch()
    if (!dropped) { dropped = true; return route.abort('connectionreset') }
    return route.fulfill({ response })
  })
  const form = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Registrar movimiento' }) })
  await form.getByLabel('Repuesto').selectOption({ label: repuesto })
  await form.getByLabel('Tipo').selectOption('salida')
  await form.getByLabel('Cantidad').fill('4')
  await form.getByRole('button', { name: 'Registrar movimiento' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'No hay conexión' })).toContainText('Puedes reintentar: no se duplicará.')
  await form.getByRole('button', { name: 'Registrar movimiento' }).click()
  await expect(page.getByText(/Movimiento registrado: salida de 4/)).toBeVisible()
  await expect(page.locator('article').filter({ hasText: repuesto })).toContainText('6 ')
})

test('administración: matriz, rol propio bloqueado y cambio reversible', async ({ page }) => {
  await login(page, 'admin')
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Permisos por rol' })).toBeVisible()
  await expect(page.locator(`#role-${cfg.users.admin.id}`)).toBeDisabled()
  await expect(page.getByRole('switch', { name: 'Clientes para Administrador' })).toBeDisabled()

  const toggle = page.getByRole('switch', { name: 'Repuestos para Solo lectura' })
  const before = await toggle.getAttribute('aria-checked')
  await toggle.click()
  await expect(page.getByText(/Repuestos: (habilitado|deshabilitado) para Solo lectura/)).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', String(before))
})

test('owner: administra roles no admin y no ve escritura sobre admin', async ({ page }) => {
  await login(page, 'owner')
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Permisos por rol' })).toBeVisible()
  await expect(page.locator(`#role-${cfg.users.owner.id}`)).toBeDisabled()
  await expect(page.getByRole('switch', { name: 'Clientes para Administrador' })).toBeDisabled()
  await expect(page.getByRole('switch', { name: 'Clientes para Técnico' })).toBeEnabled()
})

test('técnico: módulos permitidos, escritura en servicios y sin acceso a inventario', async ({ page }) => {
  const errors = trackErrors(page)
  await login(page, 'tecnico')
  await expect(sidebar(page).getByRole('link', { name: 'Servicios' })).toBeVisible()
  await expect(sidebar(page).getByRole('link', { name: 'Clientes' })).toHaveCount(0)
  await expect(sidebar(page).getByRole('link', { name: 'Inventario' })).toHaveCount(0)
  await page.goto('/tramites')
  await expect(page.getByRole('button', { name: 'Nuevo servicio' })).toBeVisible()
  await page.goto('/inventario')
  await expect(page).toHaveURL(/\/sin-acceso$/)
  await page.goto(`/equipos/${SEED_EQUIPO}`)
  await expect(page.getByText('Modelo prueba').first()).toBeVisible()
  expect(errors).toEqual([])
})

test('visor: solo lectura en la interfaz y escritura denegada por el backend', async ({ page }) => {
  await login(page, 'visor')
  await page.goto('/equipos')
  await expect(page.getByRole('heading', { name: 'Equipos' })).toBeVisible()
  await expect(page.getByRole('link', { name: '+ Nuevo equipo' })).toBeHidden()
  await page.goto('/equipos/nuevo')
  await expect(page.getByText('Tu rol puede consultar equipos, pero no registrarlos.')).toBeVisible()
  await page.goto(`/equipos/${SEED_EQUIPO}`)
  await expect(page.getByRole('link', { name: 'Registrar servicio' })).toBeHidden()
  await expect(page.getByText('El cliente asignado no está disponible para tu rol.')).toBeVisible()

  // Escritura directa a la API con el token real del visor: debe rechazarla la RLS.
  const status = await page.evaluate(async ({ url, anonKey }) => {
    const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))
    const token = JSON.parse(localStorage.getItem(key)).access_token
    const response = await fetch(`${url}/rest/v1/equipos`, { method: 'POST', headers: { apikey: anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ marca: 'denegado', modelo: 'x', cliente_id: '10000000-0000-4000-8000-000000000001' }) })
    return { status: response.status, body: await response.json().catch(() => null) }
  }, { url: cfg.url, anonKey: cfg.anonKey })
  expect([401, 403]).toContain(status.status)
  expect(status.body?.code).toBe('42501')
})

test('sesión: persiste al recargar y cierra correctamente', async ({ page }) => {
  await login(page, 'tecnico')
  await page.reload()
  await expect(page.getByRole('heading', { name: /Bienvenido/ })).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL(/\/auth$/)
  await page.goto('/equipos')
  await expect(page).toHaveURL(/\/auth$/)
})

test('sesión: token vencido con refresh inválido no deja la app en un estado ambiguo', async ({ page }) => {
  await login(page, 'tecnico')
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'))
    const session = JSON.parse(localStorage.getItem(key))
    session.expires_at = Math.floor(Date.now() / 1000) - 60
    session.refresh_token = 'revocado-por-prueba'
    localStorage.setItem(key, JSON.stringify(session))
  })
  await page.goto('/equipos')
  const panel = page.getByRole('alert').filter({ hasText: 'No se pudo validar tu sesión' })
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' }).or(panel)).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('heading', { name: 'Equipos' })).toHaveCount(0)
})

test('sesión: validación colgada muestra Reintentar y se recupera', async ({ page }) => {
  await login(page, 'admin')
  let hang = true
  await page.route('**/auth/v1/user', async (route) => {
    if (hang) return // la petición queda sin respuesta: el hook corta a los 10 s
    return route.continue()
  })
  await page.goto('/equipos')
  const panel = page.getByRole('alert').filter({ hasText: 'No se pudo validar tu sesión' })
  await expect(panel).toBeVisible({ timeout: 20_000 })
  hang = false
  await page.unroute('**/auth/v1/user')
  await panel.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('heading', { name: 'Equipos' })).toBeVisible({ timeout: 15_000 })
})

test('push: sin servidor configurado no ofrece activar ni afirma envíos', async ({ page }) => {
  await login(page, 'admin')
  await page.goto('/configuracion')
  await expect(page.getByRole('heading', { name: 'Notificaciones push' })).toBeVisible()
  await expect(page.getByText(/servidor de avisos push todavía no está configurado/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Activar notificaciones push' })).toBeDisabled()
  await expect(page.getByRole('heading', { name: 'Alertas internas' })).toBeVisible()
})

test('formularios: Escape no descarta lo escrito y Cancelar sí', async ({ page }) => {
  await login(page, 'admin')
  await page.goto('/clientes')
  await page.getByRole('button', { name: 'Nuevo cliente' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[name="nombre"]').fill(`${RUN} borrador`)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Tienes cambios sin guardar')).toBeVisible()
  await expect(dialog.locator('input[name="nombre"]')).toHaveValue(`${RUN} borrador`)
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(dialog).toHaveCount(0)
})

test('doble clic en Crear cliente guarda un solo registro', async ({ page }) => {
  await login(page, 'admin')
  await page.goto('/clientes')
  const name = `${RUN} doble`
  await page.getByRole('button', { name: 'Nuevo cliente' }).click()
  await page.getByRole('dialog').locator('input[name="nombre"]').fill(name)
  await page.getByRole('dialog').getByRole('button', { name: 'Crear cliente' }).dblclick()
  await expect(page.getByText('Cliente creado.')).toBeVisible()
  await page.getByLabel('Buscar clientes').fill(name)
  await expect(page.getByText(/Mostrando 1 - 1 de 1 clientes/)).toBeVisible()
})
