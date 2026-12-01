import { test, expect } from '@playwright/test'

// Auth protocol fixtures are isolated; no real email, password or production writes.
async function isolatedAuth(page) {
  const user = { id: '00000000-0000-4000-8000-000000000001', email: 'browser@example.invalid', role: 'authenticated', aud: 'authenticated', user_metadata: { full_name: 'Prueba navegador' } }
  const payload = Buffer.from(JSON.stringify({ sub: user.id, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now()/1000)+3600 })).toString('base64url')
  const session = { access_token: 'eyJhbGciOiJIUzI1NiJ9.'+payload+'.test', refresh_token: 'isolated-refresh', token_type: 'bearer', expires_in: 3600, user }
  await page.route('http://127.0.0.1:54321/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/token')) return route.fulfill({ json: session })
    if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 204 })
    if (url.pathname.endsWith('/user')) return route.fulfill({ json: user })
    if (url.pathname.endsWith('/profiles')) return route.fulfill({ json: [{ id: user.id, full_name: 'Prueba navegador', role: 'visor' }] })
    if (url.pathname.endsWith('/role_permissions')) return route.fulfill({ json: ['dashboard','clientes','equipos','tramites','repuestos','admin'].map(module => ({ module, can_access: ['dashboard','equipos'].includes(module) })) })
    if (url.pathname.startsWith('/rest/v1/')) return route.fulfill({ json: [] })
    return route.abort()
  })
}

test('Login is responsive, labelled and usable with dark preference', async ({ page }, testInfo) => {
  const errors=[]; page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({ colorScheme: 'dark' })
  const response=await page.goto('/auth')
  expect(response.headers()['content-security-policy']).toContain("object-src 'none'")
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible()
  await expect(page.getByLabel('Correo electrónico')).toBeVisible()
  await expect(page.getByLabel('Código de acceso', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('login.png'), fullPage: true })
  expect(errors).toEqual([])
})

test('Anonymous visitor is redirected from protected modules', async ({ page }) => {
  for (const path of ['/equipos','/inventario','/admin','/clientes']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/auth$/)
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible()
  }
})

test('Isolated Auth protocol: login, persistence, permission denial, logout', async ({ page }) => {
  await isolatedAuth(page)
  const errors=[]; page.on('pageerror', error => errors.push(error.message))
  await page.goto('/auth')
  await page.getByLabel('Correo electrónico').fill('browser@example.invalid')
  await page.getByLabel('Código de acceso', { exact: true }).fill('isolated-test-password')
  await page.getByRole('button', { name: /Entrar|Ingresar|Iniciar sesión/ }).click()
  await expect(page).toHaveURL('http://127.0.0.1:43187/')
  await page.goto('/equipos')
  await page.reload()
  await expect(page.getByRole('heading', { name: /Equipos/ }).first()).toBeVisible()
  await page.goto('/inventario')
  await expect(page).toHaveURL(/\/sin-acceso$/)
  await page.goto('/equipos')
  await page.getByRole('button', { name: /Cerrar sesión|^Salir$/ }).click()
  await expect(page).toHaveURL(/\/auth$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible()
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.endsWith('-auth-token')).length)).toBe(0)
  expect(errors).toEqual([])
})
