import { useEffect, useRef, type FocusEvent, type ReactNode } from 'react'
import styles from './HomeworkLayout.module.css'
import { keepFieldClear } from './keepFieldClear'
import { MAIN_ID } from './Page'

// The `main` of the student's homework page: the head, the text and the panel, in this DOM
// order at every width. A container query puts the panel beside the two from 59rem; one tree
// serves both, so no item is remounted by a resize (a recording survives it).
export function HomeworkLayout({
  head,
  children,
  panel,
}: {
  head: ReactNode
  children: ReactNode
  panel?: ReactNode
}) {
  // A press that is under way: the focus it gives a field must not scroll the page before
  // the click lands. A touch gives that focus after `pointerup`, so the press ends at its
  // click, or at a key.
  const pressing = useRef(false)
  useEffect(() => {
    const release = () => {
      pressing.current = false
    }
    const ends = ['click', 'pointercancel', 'keydown'] as const
    ends.forEach((type) => document.addEventListener(type, release, true))
    return () =>
      ends.forEach((type) => document.removeEventListener(type, release, true))
  }, [])
  // A field reached by Tab must not stay under the sticky bar (web-homework R16-S4).
  function onFieldFocus(event: FocusEvent<HTMLElement>) {
    if (!pressing.current) keepFieldClear(event)
  }

  return (
    <main id={MAIN_ID} tabIndex={-1} className={styles.main}>
      <div className={styles.head}>{head}</div>
      <div
        className={styles.text}
        onFocus={onFieldFocus}
        onPointerDown={() => {
          pressing.current = true
        }}
      >
        {children}
      </div>
      {panel ? <aside className={styles.panel}>{panel}</aside> : null}
    </main>
  )
}
