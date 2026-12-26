import { useLayoutEffect, useRef, type ReactNode } from 'react'

// A block that may be removed with the focus inside. It says so then: its cleanup runs while
// the focused element is still in the page, and the owner names the target after the commit.
export function FocusWatch({
  className,
  onLeaveFocused,
  children,
}: {
  className?: string
  onLeaveFocused: () => void
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const leave = useRef(onLeaveFocused)
  useLayoutEffect(() => {
    leave.current = onLeaveFocused
  })
  useLayoutEffect(() => {
    const element = box.current
    return () => {
      if (element?.contains(document.activeElement)) leave.current()
    }
  }, [])
  return (
    <div ref={box} className={className}>
      {children}
    </div>
  )
}
