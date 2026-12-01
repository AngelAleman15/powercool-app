import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { APP_ORIGIN, SEED_EQUIPO, writeQrPng } from './qr-helpers.mjs'

// QR contra Supabase real (local). Lectura desde imagen + errores de cámara.
const configPath = process.env.STAGING_CONFIG || new URL('../../../.staging/config.json', import.meta.url)
const cfg = JSON.parse(readFileSync(configPath, 'utf8'))

async function login(page, role) {
  await page.goto('/auth')
  await page.getByLabel('Correo electrónico').fill(cfg.users[role].email)
  await page.getByLabel('Código de acceso', { exact: true }).fill(cfg.users[role].password)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page.getByRole('heading', { name: /Bienvenido/ })).toBeVisible()
}

const status = (page) => page.locator('p[role="status"]')

test('QR válido desde imagen navega a la ficha y no duplica escaneos recientes', async ({ page }, testInfo) => {
  await login(page, 'tecnico')
  const file = await writeQrPng(testInfo.outputPath('seed.png'), `${APP_ORIGIN}/equipos/${SEED_EQUIPO}`)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.goto('/escanear-qr')
    await page.locator('input[type="file"]').setInputFiles(file)
    await expect(page).toHaveURL(new RegExp(`/equipos/${SEED_EQUIPO}$`), { timeout: 15_000 })
  }
  await page.goto('/escanear-qr')
  await expect(page.getByRole('link', { name: new RegExp(SEED_EQUIPO) })).toHaveCount(1)
})

test('QR de otro sitio se rechaza sin navegar', async ({ page }, testInfo) => {
  await login(page, 'tecnico')
  await page.goto('/escanear-qr')
  await page.locator('input[type="file"]').setInputFiles(await writeQrPng(testInfo.outputPath('ajeno.png'), 'https://example.com/equipos/123'))
  await expect(status(page)).toHaveText(/no fue generado por PowerCool/)
  await expect(page).toHaveURL(/\/escanear-qr$/)
})

test('QR de texto sin URL se rechaza', async ({ page }, testInfo) => {
  await login(page, 'tecnico')
  await page.goto('/escanear-qr')
  await page.locator('input[type="file"]').setInputFiles(await writeQrPng(testInfo.outputPath('texto.png'), 'HOLA MUNDO'))
  await expect(status(page)).toHaveText(/no fue generado por PowerCool/)
})

test('imagen sin QR legible informa el problema', async ({ page }, testInfo) => {
  await login(page, 'tecnico')
  await page.goto('/escanear-qr')
  const blank = testInfo.outputPath('blanco.png')
  // PNG 1x1 blanco válido.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64')
  await import('node:fs').then(({ writeFileSync }) => writeFileSync(blank, png))
  await page.locator('input[type="file"]').setInputFiles(blank)
  await expect(status(page)).toHaveText(/No (encontramos un QR legible|pudimos leer esta imagen)/)
})

test('QR de un equipo inexistente no navega', async ({ page }, testInfo) => {
  await login(page, 'tecnico')
  await page.goto('/escanear-qr')
  await page.locator('input[type="file"]').setInputFiles(await writeQrPng(testInfo.outputPath('inexistente.png'), `${APP_ORIGIN}/equipos/99999999-0000-4000-8000-000000000000`))
  await expect(status(page)).toHaveText(/no existe o tu rol no tiene acceso/)
  await expect(page).toHaveURL(/\/escanear-qr$/)
})

test('rol sin permiso de equipos: el enlace del QR lleva a Sin acceso', async ({ browser }) => {
  const adminContext = await browser.newContext()
  const admin = await adminContext.newPage()
  await login(admin, 'admin')
  await admin.goto('/admin')
  const toggle = admin.getByRole('switch', { name: 'Equipos para Solo lectura' })
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  try {
    const visorContext = await browser.newContext()
    const visor = await visorContext.newPage()
    await login(visor, 'visor')
    await visor.goto(`/equipos/${SEED_EQUIPO}`)
    await expect(visor).toHaveURL(/\/sin-acceso$/)
    await visor.goto('/escanear-qr')
    await expect(visor).toHaveURL(/\/sin-acceso$/)
    await visorContext.close()
  } finally {
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await adminContext.close()
  }
})

test('cámara con permiso denegado lo explica', async ({ browser }) => {
  const context = await browser.newContext({ permissions: [] })
  const page = await context.newPage()
  // Simula la respuesta del navegador cuando el usuario bloqueó la cámara.
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError')) })
  await login(page, 'tecnico')
  await page.goto('/escanear-qr')
  await page.getByRole('button', { name: 'Activar cámara' }).click()
  await expect(status(page)).toHaveText(/permiso de cámara está bloqueado/)
  await context.close()
})

test('dispositivo sin cámara lo explica', async ({ browser }) => {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Requested device not found', 'NotFoundError')) })
  await login(page, 'tecnico')
  await page.goto('/escanear-qr')
  await page.getByRole('button', { name: 'Activar cámara' }).click()
  await expect(status(page)).toHaveText(/No se encontró ninguna cámara/)
  await context.close()
})
