import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import QRCode from 'qrcode'

export const APP_ORIGIN = 'http://127.0.0.1:43189'
export const SEED_EQUIPO = '20000000-0000-4000-8000-000000000001'

export async function writeQrPng(path, text) {
  mkdirSync(dirname(path), { recursive: true })
  await QRCode.toFile(path, text, { width: 360, margin: 2 })
  return path
}

/**
 * Video Y4M (YUV 4:2:0) con un QR estático, para la cámara virtual de Chromium
 * (--use-fake-device-for-media-stream --use-file-for-fake-video-capture).
 */
export function writeQrY4m(path, text, { width = 640, height = 480, frames = 10 } = {}) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const quiet = 4
  const cells = modules.size + quiet * 2
  const scale = Math.floor((Math.min(width, height) * 0.8) / cells)
  const offsetX = Math.floor((width - cells * scale) / 2)
  const offsetY = Math.floor((height - cells * scale) / 2)
  const luma = Buffer.alloc(width * height, 235)
  for (let row = 0; row < modules.size; row += 1) {
    for (let col = 0; col < modules.size; col += 1) {
      if (!modules.get(row, col)) continue
      for (let y = 0; y < scale; y += 1) {
        const start = (offsetY + (row + quiet) * scale + y) * width + offsetX + (col + quiet) * scale
        luma.fill(16, start, start + scale)
      }
    }
  }
  const chroma = Buffer.alloc((width / 2) * (height / 2), 128)
  const frame = Buffer.concat([Buffer.from('FRAME\n'), luma, chroma, chroma])
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, Buffer.concat([Buffer.from(`YUV4MPEG2 W${width} H${height} F15:1 Ip A1:1 C420jpeg\n`), ...Array(frames).fill(frame)]))
  return path
}
