import Link from "next/link"

type LoadErrorStateProps = {
  title: string
  description: string
  backHref: string
  backLabel: string
  onRetry?: () => void
}

/** Full-page state for a record that could not be loaded (network or permission failure). */
export default function LoadErrorState({ title, description, backHref, backLabel, onRetry }: LoadErrorStateProps) {
  return (
    <div className="grid min-h-[60vh] place-items-center px-4 py-10">
      <div role="alert" className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center sm:p-8">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-amber-50 text-amber-600" aria-hidden="true">
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 3h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
        </span>
        <h1 className="mt-4 text-lg font-semibold text-slate-950">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          {onRetry && <button type="button" onClick={onRetry} className="min-h-11 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">Reintentar</button>}
          <Link href={backHref} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">{backLabel}</Link>
        </div>
      </div>
    </div>
  )
}
