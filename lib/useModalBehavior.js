"use client"

import { useEffect, useRef } from "react"

/**
 * Shared modal behavior: closes on Escape, locks page scroll while open and
 * returns focus to the element that opened the modal when it closes.
 */
export function useModalBehavior(open, onClose) {
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return undefined

    const previouslyFocused = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault()
        onCloseRef.current?.()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      document.body.style.overflow = previousOverflow
      if (previouslyFocused instanceof HTMLElement) window.setTimeout(() => previouslyFocused.focus(), 0)
    }
  }, [open])
}
