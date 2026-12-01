import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { APP_ORIGIN, SEED_EQUIPO, writeQrY4m } from './qr-helpers.mjs'

// Cámara VIRTUAL de Chromium transmitiendo un QR real: prueba getUserMedia, el video
// y la decodificación en vivo (ZXing/BarcodeDetector) contra Supabase real.
// No sustituye la prueba con un teléfono o cámara física (MANUAL_TEST_CHECKLIST.md).
const configPath = process.env.STAGING_CONFIG || new URL('../../../.staging/config.json', import.meta.url)
const cfg = JSON.parse(readFileSync(configPath, 'utf8'))
const video = writeQrY4m(join(tmpdir(), `powercool-qr-${process.pid}.y4m`), `${APP_ORIGIN}/equipos/${SEED_EQUIPO}`)

test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${video}`] },
  permissions: ['camera'],
})

test('cámara virtual: lee el QR en vivo y abre la ficha una sola vez', async ({ page }) => {
  await page.goto('/auth')
  await page.getByLabel('Correo electrónico').fill(cfg.users.tecnico.email)
  await page.getByLabel('Código de acceso', { exact: true }).fill(cfg.users.tecnico.password)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page.getByRole('heading', { name: /Bienvenido/ })).toBeVisible()

  const navigations = []
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) navigations.push(new URL(frame.url()).pathname) })
  await page.goto('/escanear-qr')
  await page.getByRole('button', { name: 'Activar cámara' }).click()
  await expect(page).toHaveURL(new RegExp(`/equipos/${SEED_EQUIPO}$`), { timeout: 20_000 })
  await expect(page.getByText('Modelo prueba').first()).toBeVisible()
  await page.waitForTimeout(1500)
  expect(navigations.filter((path) => path === `/equipos/${SEED_EQUIPO}`)).toHaveLength(1)

  // La cámara debe quedar apagada al salir del escáner.
  const tracksLive = await page.evaluate(() => [...document.querySelectorAll('video')].some((element) => element.srcObject?.getTracks?.().some((track) => track.readyState === 'live')))
  expect(tracksLive).toBe(false)
})
