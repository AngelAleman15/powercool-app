import { test, expect } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { SEED_EQUIPO } from './qr-helpers.mjs'

// CSV y PDF contra Supabase real (local). Los clientes creados llevan el prefijo "QA Claude".
const configPath = process.env.STAGING_CONFIG || new URL('../../../.staging/config.json', import.meta.url)
const cfg = JSON.parse(readFileSync(configPath, 'utf8'))
const RUN = `QA Claude ${Date.now().toString(36)}`

async function login(page, role) {
  await page.goto('/auth')
  await page.getByLabel('Correo electrónico').fill(cfg.users[role].email)
  await page.getByLabel('Código de acceso', { exact: true }).fill(cfg.users[role].password)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(page.getByRole('heading', { name: /Bienvenido/ })).toBeVisible()
}

async function pickFile(page, path) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Importar CSV' }).click()
  await (await chooser).setFiles(path)
}

const errorNotice = (page) => page.getByRole('alert').filter({ hasText: /No se puede importar|El archivo pesa|No se pudo leer/ })

test.describe.serial('CSV de clientes', () => {
  let excelFile = ''

  test('importa un CSV de Excel (punto y coma, Windows-1252) con tildes y ñ', async ({ page }, testInfo) => {
    await login(page, 'admin')
    await page.goto('/clientes')
    excelFile = testInfo.outputPath('excel.csv')
    const content = `Nombre;Correo;Teléfono;Dirección;Ciudad\r\n${RUN} Café Ñandú;cafe-${Date.now()}@example.invalid;+598 99 123 456;"Av. 18 de Julio 1234; piso 2";Paysandú\r\n${RUN} Clínica Güemes;;099 000 000;;Montevideo\r\n`
    writeFileSync(excelFile, Buffer.from(content, 'latin1'))
    await pickFile(page, excelFile)
    const dialog = page.getByRole('dialog', { name: 'Revisar importación' })
    await expect(dialog).toContainText('punto y coma')
    await expect(dialog).toContainText('Windows-1252')
    await expect(dialog.getByText('Se agregarán').locator('..')).toContainText('2')
    await dialog.getByRole('button', { name: 'Importar 2 clientes' }).click()
    await expect(page.getByRole('status').filter({ hasText: '2 clientes agregados' })).toBeVisible()
    await page.getByLabel('Buscar clientes').fill(`${RUN} Café`)
    await expect(page.getByRole('link', { name: `${RUN} Café Ñandú` })).toBeVisible()
  })

  test('reimportar el mismo archivo no duplica ni modifica', async ({ page }) => {
    await login(page, 'admin')
    await page.goto('/clientes')
    await pickFile(page, excelFile)
    const dialog = page.getByRole('dialog', { name: 'Revisar importación' })
    await expect(dialog.getByText('Ya existentes (no se modifican)').locator('..')).toContainText('2')
    await expect(dialog.getByRole('button', { name: 'Importar 0 clientes' })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Cancelar' }).click()
  })

  test('archivo vacío, formato incorrecto, sin columna nombre y demasiado grande', async ({ page }, testInfo) => {
    await login(page, 'admin')
    await page.goto('/clientes')
    const cases = [
      ['vacio.csv', '', /está vacío/],
      ['imagen.csv', Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), /no es un CSV de texto/],
      ['sin-nombre.csv', 'email,ciudad\r\na@b.uy,Salto\r\n', /Falta la columna «nombre»/],
      ['grande.csv', `nombre\r\n${'x'.repeat(1024 * 1024 + 10)}\r\n`, /El archivo pesa/],
    ]
    for (const [name, content, expected] of cases) {
      const file = testInfo.outputPath(name)
      writeFileSync(file, content)
      await pickFile(page, file)
      await expect(errorNotice(page), name).toContainText(expected)
      await expect(page.getByRole('dialog', { name: 'Revisar importación' })).toHaveCount(0)
    }
  })

  test('filas inválidas y repetidas se informan con su número de fila', async ({ page }, testInfo) => {
    await login(page, 'admin')
    await page.goto('/clientes')
    const file = testInfo.outputPath('mixto.csv')
    writeFileSync(file, `nombre,email,latitud\n${RUN} Uno,,\n,sin@nombre.uy,\n${RUN} Dos,correo-malo,\n${RUN} Uno,,\n${RUN} Tres,,-34.9\n`)
    await pickFile(page, file)
    const dialog = page.getByRole('dialog', { name: 'Revisar importación' })
    await expect(dialog).toContainText('Fila 3: falta el nombre')
    await expect(dialog).toContainText('Fila 4: el correo no es válido')
    await expect(dialog).toContainText('Fila 5: repetido dentro del archivo')
    await dialog.getByRole('button', { name: 'Importar 2 clientes' }).click()
    await expect(page.getByRole('status').filter({ hasText: '2 clientes agregados, 3 filas omitidas' })).toBeVisible()
  })

  test('fallo parcial del servidor: informa qué filas no se guardaron y guarda las demás', async ({ page }, testInfo) => {
    await login(page, 'admin')
    await page.goto('/clientes')
    // Falla inyectada SOLO para las peticiones que contienen la fila marcada; el resto llega al servidor real.
    await page.route('**/rest/v1/clientes*', async (route) => {
      if (route.request().method() === 'POST' && (route.request().postData() || '').includes('RECHAZAR')) {
        return route.fulfill({ status: 400, json: { code: '23514', message: 'violates check constraint' } })
      }
      return route.continue()
    })
    const file = testInfo.outputPath('parcial.csv')
    writeFileSync(file, `nombre\n${RUN} Parcial A\n${RUN} RECHAZAR\n${RUN} Parcial B\n`)
    await pickFile(page, file)
    await page.getByRole('dialog', { name: 'Revisar importación' }).getByRole('button', { name: 'Importar 3 clientes' }).click()
    const report = page.getByRole('status').filter({ hasText: 'no se pudieron guardar' })
    await expect(report).toContainText('2 clientes agregados')
    await expect(report).toContainText('Fila 3:')
  })

  test('permiso denegado por el servidor detiene la importación con un mensaje claro', async ({ page }, testInfo) => {
    await login(page, 'admin')
    await page.goto('/clientes')
    await page.route('**/rest/v1/clientes*', (route) => route.request().method() === 'POST'
      ? route.fulfill({ status: 403, json: { code: '42501', message: 'new row violates row-level security policy' } })
      : route.continue())
    const file = testInfo.outputPath('denegado.csv')
    writeFileSync(file, `nombre\n${RUN} Denegado\n`)
    await pickFile(page, file)
    await page.getByRole('dialog', { name: 'Revisar importación' }).getByRole('button', { name: 'Importar 1 cliente' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Se detuvo la importación' })).toContainText('No tienes permiso')
  })

  test('roles sin módulo de clientes no acceden a importar', async ({ page }) => {
    await login(page, 'tecnico')
    await page.goto('/clientes')
    await expect(page).toHaveURL(/\/sin-acceso$/)
  })

  test('exportación coherente con lo que se ve', async ({ page }, testInfo) => {
    await login(page, 'admin')
    await page.goto('/clientes')
    await page.getByLabel('Buscar clientes').fill(RUN)
    const shown = await page.getByText(/Mostrando \d+ - \d+ de \d+ clientes/).textContent()
    const total = Number(shown.match(/de (\d+) clientes/)[1])
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exportar CSV' }).click()
    const file = testInfo.outputPath('export.csv')
    await (await download).saveAs(file)
    const bytes = readFileSync(file)
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const lines = bytes.toString('utf8').replace(/^﻿/, '').trim().split('\r\n')
    expect(lines[0]).toBe('nombre,email,telefono,direccion,ciudad,latitud,longitud')
    expect(lines).toHaveLength(total + 1)
    expect(lines.join('\n')).toContain(`${RUN} Café Ñandú`)
    expect(lines.join('\n')).toContain('"Av. 18 de Julio 1234; piso 2"')
  })
})

test('PDF de la ficha: descarga, contenido e imagen QR', async ({ page }, testInfo) => {
  await login(page, 'admin')
  await page.goto(`/equipos/${SEED_EQUIPO}`)
  await page.getByRole('button', { name: /Exportar PDF|PDF/ }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Exportar ficha en PDF' })
  await expect(dialog.getByRole('checkbox')).toBeChecked()
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Exportar PDF' }).click()
  const pdfDownload = await download
  expect(pdfDownload.suggestedFilename()).toMatch(/^equipo-.+-completo\.pdf$/)
  const file = testInfo.outputPath(pdfDownload.suggestedFilename())
  await pdfDownload.saveAs(file)
  const pdf = readFileSync(file).toString('latin1')
  expect(pdf.startsWith('%PDF-')).toBe(true)
  for (const text of ['FICHA DE EQUIPO', 'Marca ficticia', 'Modelo prueba', 'Equipo', 'Cliente', 'Historial de servicios', SEED_EQUIPO]) expect(pdf, text).toContain(text)
  expect(pdf).toMatch(/\/Subtype \/Image/)
  await expect(dialog).toHaveCount(0)
})
