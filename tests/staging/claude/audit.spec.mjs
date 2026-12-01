import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { SEED_EQUIPO } from './qr-helpers.mjs'

// Recorrido de auditoría con los cuatro roles reales en escritorio y móvil.
const configPath = process.env.STAGING_CONFIG || new URL('../../../.staging/config.json', import.meta.url)
const cfg = JSON.parse(readFileSync(configPath, 'utf8'))

const ROUTES = ['/', '/clientes', '/clientes/10000000-0000-4000-8000-000000000001', '/equipos', '/equipos/nuevo', `/equipos/${SEED_EQUIPO}`, '/tramites', '/tramites/40000000-0000-4000-8000-000000000001', '/calendario', '/inventario', '/escanear-qr', '/configuracion', '/admin']

// Rutas que cada rol NO debe abrir (permisos por defecto del seed).
const DENIED = {
  admin: [],
  owner: [],
  tecnico: ['/clientes', '/clientes/10000000-0000-4000-8000-000000000001', '/inventario', '/admin'],
  visor: ['/clientes', '/clientes/10000000-0000-4000-8000-000000000001', '/tramites', '/tramites/40000000-0000-4000-8000-000000000001', '/calendario', '/inventario', '/admin'],
}

const BAD_TEXT = /ClimaControl|\bundefined\b|\bNaN\b|Invalid Date|\[object Object\]|violates|permission denied|Failed to fetch|row-level security|JWT|PGRST/i

async function login(page, role) {
  await page.goto('/auth')
  await page.getByLabel('Correo electrónico').fill(cfg.users[role].email)
  await page.getByLabel('Código de acceso', { exact: true }).fill(cfg.users[role].password)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page.getByRole('heading', { name: /Bienvenido/ })).toBeVisible()
}

function inspectPage() {
  const visible = (element) => { const box = element.getBoundingClientRect(); const style = getComputedStyle(element); return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' }
  const nameOf = (element) => (element.getAttribute('aria-label') || element.getAttribute('title') || element.textContent || [...element.querySelectorAll('img')].map((img) => img.alt).join(' ')).trim()
  const unnamed = [...document.querySelectorAll('button, a[href], [role="button"], [role="switch"]')].filter((element) => visible(element) && !nameOf(element)).map((element) => element.outerHTML.slice(0, 120))
  const unlabeled = [...document.querySelectorAll('input, select, textarea')].filter((element) => {
    if (element.type === 'hidden' || element.type === 'file' || !visible(element)) return false
    if (element.getAttribute('aria-label') || element.getAttribute('aria-labelledby') || element.closest('label')) return false
    return !(element.id && document.querySelector(`label[for="${CSS.escape(element.id)}"]`))
  }).map((element) => element.outerHTML.slice(0, 120))
  const imagesWithoutAlt = [...document.querySelectorAll('img')].filter((img) => visible(img) && !img.hasAttribute('alt')).map((img) => img.outerHTML.slice(0, 120))
  return { text: document.querySelector('main')?.innerText || '', overflow: document.documentElement.scrollWidth > innerWidth, unnamed, unlabeled, imagesWithoutAlt }
}

for (const role of ['admin', 'owner', 'tecnico', 'visor']) {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    test(`auditoría ${role} @${viewport.width}`, async ({ page }) => {
      const findings = []
      page.on('pageerror', (error) => findings.push(`JS: ${error.message}`))
      await page.setViewportSize(viewport)
      await login(page, role)
      for (const route of ROUTES) {
        await page.goto(route)
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(300)
        const path = new URL(page.url()).pathname
        const shouldDeny = DENIED[role].includes(route)
        if (shouldDeny && path !== '/sin-acceso') findings.push(`${route}: debió negarse y abrió ${path}`)
        if (!shouldDeny && path !== route) findings.push(`${route}: redirigió a ${path}`)
        const result = await page.evaluate(inspectPage)
        const bad = result.text.match(BAD_TEXT)
        if (bad) findings.push(`${path}: texto inválido «${bad[0]}»`)
        if (result.overflow) findings.push(`${path}: desborde horizontal`)
        for (const item of result.unnamed) findings.push(`${path}: control sin nombre ${item}`)
        for (const item of result.unlabeled) findings.push(`${path}: campo sin etiqueta ${item}`)
        for (const item of result.imagesWithoutAlt) findings.push(`${path}: imagen sin alt ${item}`)
      }
      expect([...new Set(findings)], findings.join('\n')).toEqual([])
    })
  }
}
