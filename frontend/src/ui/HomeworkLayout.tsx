import { useRef, type ReactNode } from 'react'
import styles from './HomeworkLayout.module.css'
import { useKeepFieldClear } from './keepFieldClear'
import { MAIN_ID } from './Page'

// A press that is under way ends at its click, or at a key: a touch gives the focus after
// `pointerup`.
const RELEASE_EVENTS = ['click', 'pointercancel', 'keydown'] as const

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
  // A field reached by Tab must not stay under the sticky bar (web-homework R16-S4).
  const text = useRef<HTMLDivElement>(null)
  const fieldClear = useKeepFieldClear(text, RELEASE_EVENTS)

  return (
    <main
      id={MAIN_ID}
      tabIndex={-1}
      className={panel ? styles.main : `${styles.main} ${styles.noPanel}`}
    >
      <div className={styles.head}>{head}</div>
      <div
        ref={text}
        className={styles.text}
        onFocus={fieldClear.onFocus}
        onPointerDown={fieldClear.onPointerDown}
      >
        {children}
      </div>
      {panel ? <aside className={styles.panel}>{panel}</aside> : null}
    </main>
  )
}
