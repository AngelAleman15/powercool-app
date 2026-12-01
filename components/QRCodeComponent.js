"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import QRCode from "qrcode"

export default function QRCodeComponent({ id }) {

  const [qr,setQr] = useState("")

  useEffect(()=>{

    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"

    QRCode.toDataURL(
      `${origin}/equipos/${id}`,
      {
        width: 300,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#ffffff'
        }
      }
    ).then(setQr)

  },[id])

  return (

    <div className="flex flex-col items-center gap-3">

      {qr ? (
        <>
          <div className="rounded-lg border border-slate-200 bg-white p-3">
            <Image src={qr} alt={`Código QR del equipo ${id}`} width={200} height={200} className="w-full max-w-[200px] h-auto" unoptimized />
          </div>

          <a
            href={qr}
            download={`equipo-${id}.png`}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <svg aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Descargar QR
          </a>

          <p className="text-center text-xs text-slate-500">
            Escanea para acceder a la ficha del equipo
          </p>
        </>
      ) : (
        <div className="flex flex-col items-center gap-2 py-6">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" aria-hidden="true"></div>
          <p role="status" className="text-xs text-slate-500">Generando QR…</p>
        </div>
      )}

    </div>

  )
}