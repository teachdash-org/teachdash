import { useLayoutEffect, useRef, type RefObject } from 'react'

// The place of a mailed-link notice in the page: the full-span row after a person or above the
// list. The notice itself is rendered once, in `host`, which the slot in use adopts: so it is
// never remounted when it moves and keeps its state. Focus that was inside it goes with it.
// (A copy of the slot of the admin teachers page, which keeps its own until it can share this.)
export function NoticeSlot({
  host,
  focusMemoryRef,
}: {
  host: HTMLDivElement
  focusMemoryRef: RefObject<HTMLElement | null>
}) {
  const slot = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    slot.current?.appendChild(host)
    const saved = focusMemoryRef.current
    focusMemoryRef.current = null
    if (saved?.isConnected && saved.matches(':enabled')) {
      saved.focus()
    }
    return () => {
      // Runs while the old controls are still attached; a plain unmount keeps nothing.
      const active = document.activeElement
      focusMemoryRef.current =
        active instanceof HTMLElement && host.contains(active) ? active : null
      queueMicrotask(() => {
        focusMemoryRef.current = null
      })
    }
  }, [host, focusMemoryRef])
  return <div ref={slot} />
}
