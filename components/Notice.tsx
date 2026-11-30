import type { ReactNode } from "react"

type NoticeTone = "error" | "success" | "info" | "warning"

const toneClasses: Record<NoticeTone, string> = {
  error: "border-red-200 bg-red-50 text-red-800",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  info: "border-blue-100 bg-blue-50 text-blue-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
}

type NoticeProps = {
  tone?: NoticeTone
  children: ReactNode
  action?: ReactNode
  className?: string
}

/**
 * Inline feedback for operations and loading failures.
 * Errors are announced assertively (role="alert"); everything else politely.
 */
export default function Notice({ tone = "info", children, action, className = "" }: NoticeProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-4 py-3 text-sm leading-5 ${toneClasses[tone]} ${className}`}
    >
      <div className="min-w-0">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
