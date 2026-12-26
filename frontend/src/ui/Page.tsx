import type {
  FocusEventHandler,
  PointerEventHandler,
  ReactNode,
  Ref,
} from 'react'
import styles from './Page.module.css'

export const MAIN_ID = 'main-content'

// The builder layout holds three panes: `aside` (the lesson tree) and `editor` (the item's
// pane, from 64rem) sit beside `main`, outside it, so the skip link and the main landmark are
// the outline only. Below 64rem there is no tree and no editor pane.
export function Page({
  children,
  layout = 'reading',
  aside,
  editor,
  ref,
  onFocus,
  onPointerDown,
}: {
  children: ReactNode
  layout?: 'reading' | 'full' | 'form' | 'home' | 'lesson' | 'builder'
  aside?: ReactNode
  editor?: ReactNode
  // For the `main` of every layout but the builder.
  ref?: Ref<HTMLElement>
  onFocus?: FocusEventHandler<HTMLElement>
  onPointerDown?: PointerEventHandler<HTMLElement>
}) {
  if (layout === 'builder') {
    return (
      <div className={styles.builderFrame}>
        {aside}
        <main
          id={MAIN_ID}
          tabIndex={-1}
          className={
            editor ? `${styles.builder} ${styles.withEditor}` : styles.builder
          }
        >
          {children}
        </main>
        {editor}
      </div>
    )
  }
  return (
    <main
      ref={ref}
      onFocus={onFocus}
      onPointerDown={onPointerDown}
      id={MAIN_ID}
      tabIndex={-1}
      className={styles[layout === 'reading' ? 'page' : layout]}
    >
      {children}
    </main>
  )
}

export function PageContent({
  children,
  ref,
}: {
  children: ReactNode
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div ref={ref} className={styles.content}>
      {children}
    </div>
  )
}

// The builder outline's body: the page's blocks under the header, with the page gutters.
export function BuilderBody({
  children,
  ref,
}: {
  children: ReactNode
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div ref={ref} className={styles.builderBody}>
      {children}
    </div>
  )
}

export function PageIntro({
  children,
  ref,
}: {
  children: ReactNode
  ref: Ref<HTMLDivElement>
}) {
  return (
    <div ref={ref} className={styles.intro}>
      {children}
    </div>
  )
}
