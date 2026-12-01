import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeClientCsv, buildClientCsv, decodeCsvBytes, detectDelimiter, escapeCsvCell, MAX_IMPORT_ROWS, parseCsv } from '../lib/clientCsv.js'

test('valid comma CSV with accents and quoted commas', () => {
  const result = analyzeClientCsv('nombre,email,ciudad,direccion\nClínica Peñarol,info@example.invalid,Montevideo,"Av. 18 de Julio 1234, piso 2"\n')
  assert.equal(result.fatal, '')
  assert.equal(result.valid.length, 1)
  assert.equal(result.valid[0].client.nombre, 'Clínica Peñarol')
  assert.equal(result.valid[0].client.direccion, 'Av. 18 de Julio 1234, piso 2')
})

test('semicolon and tab separators are detected', () => {
  assert.equal(detectDelimiter('nombre;email;ciudad\nA;b@c.uy;Salto'), ';')
  assert.equal(detectDelimiter('nombre\temail\nA\tb@c.uy'), '\t')
  assert.equal(detectDelimiter('"a;b",c\n'), ',')
  const result = analyzeClientCsv('Nombre;Correo;Teléfono\nHotel Ñandú;hotel@example.invalid;+598 99 123 456\n')
  assert.equal(result.delimiter, ';')
  assert.equal(result.valid[0].client.email, 'hotel@example.invalid')
  assert.equal(result.valid[0].client.telefono, '+598 99 123 456')
})

test('Windows-1252 files from Excel keep their accents', () => {
  const bytes = Uint8Array.from([0x6e, 0x6f, 0x6d, 0x62, 0x72, 0x65, 0x0a, 0x43, 0x61, 0x66, 0xe9, 0x20, 0xd1, 0x61, 0x6e, 0x64, 0xfa]) // "nombre\nCafé Ñandú"
  const { text, encoding } = decodeCsvBytes(bytes)
  assert.equal(encoding, 'windows-1252')
  assert.equal(analyzeClientCsv(text).valid[0].client.nombre, 'Café Ñandú')
})

test('UTF-8 BOM is removed', () => {
  const bytes = new TextEncoder().encode('﻿nombre\nÁrea Sur\n')
  assert.equal(decodeCsvBytes(bytes).text.startsWith('nombre'), true)
})

test('empty, headers-only, binary and unterminated files are rejected clearly', () => {
  assert.match(analyzeClientCsv('   \n').fatal, /vacío/)
  assert.match(analyzeClientCsv('nombre,email\n').fatal, /no tiene filas/)
  assert.match(analyzeClientCsv('PK\u0003\u0004\u0000\u0000').fatal, /no es un CSV/)
  assert.match(analyzeClientCsv('nombre\n"sin cerrar\n').fatal, /comillas sin cerrar/)
})

test('missing nombre column is a fatal error', () => {
  assert.match(analyzeClientCsv('email,ciudad\na@b.uy,Salto\n').fatal, /columna «nombre»/)
})

test('rows without name or with invalid data are reported with their line', () => {
  const result = analyzeClientCsv('nombre,email,latitud\n,x@y.uy,\nBueno,correo-malo,\nOtro,,95\nVálido,,-34.9\n')
  assert.equal(result.valid.length, 1)
  assert.deepEqual(result.issues.map((issue) => issue.line), [2, 3, 4])
  assert.match(result.issues[0].reason, /falta el nombre/)
  assert.match(result.issues[1].reason, /correo/)
  assert.match(result.issues[2].reason, /latitud/)
})

test('duplicates inside the file and against existing clients are skipped, not overwritten', () => {
  const existing = [{ nombre: 'Clínica Norte', email: 'norte@example.invalid' }]
  const result = analyzeClientCsv('nombre,email\nclinica  norte,NORTE@example.invalid\nNuevo,\nnuevo,\n', existing)
  assert.equal(result.duplicatesExisting, 1)
  assert.equal(result.duplicatesInFile, 1)
  assert.equal(result.valid.length, 1)
})

test('files above the row limit are rejected before importing', () => {
  const body = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, index) => `Cliente ${index}`).join('\n')
  assert.match(analyzeClientCsv(`nombre\n${body}\n`).fatal, /máximo/)
})

test('line numbers account for quoted multi-line cells', () => {
  const { rows } = parseCsv('nombre,direccion\nA,"línea 1\nlínea 2"\nB,x\n', ',')
  assert.deepEqual(rows.map((row) => row.line), [1, 2, 4])
})

test('export: BOM, CRLF, quoting and formula injection guard', () => {
  const csv = buildClientCsv([{ nombre: '=HYPERLINK("x")', email: 'a@b.uy', telefono: '+598 99 000 000', direccion: 'Calle 1; apto 2', ciudad: 'Paysandú' }])
  assert.equal(csv.charCodeAt(0), 0xfeff)
  assert.match(csv, /\r\n/)
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/)
  assert.match(csv, /,\+598 99 000 000,/)
  assert.match(csv, /"Calle 1; apto 2"/)
  assert.equal(escapeCsvCell('-5 grados'), "'-5 grados")
  assert.equal(escapeCsvCell('-34.9'), '-34.9')
})

test('export round-trips through import', () => {
  const clients = [{ nombre: 'Café "El Ñandú"', email: 'cafe@example.invalid', telefono: '099 111 222', direccion: 'Rambla 1, local 3', ciudad: 'Colonia', latitud: -34.47, longitud: -57.84 }]
  const { text } = decodeCsvBytes(new TextEncoder().encode(buildClientCsv(clients)))
  const result = analyzeClientCsv(text)
  assert.equal(result.valid[0].client.nombre, 'Café "El Ñandú"')
  assert.equal(result.valid[0].client.direccion, 'Rambla 1, local 3')
  assert.equal(result.valid[0].client.latitud, -34.47)
})
