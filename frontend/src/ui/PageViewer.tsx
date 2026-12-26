import type { KeyboardEvent, ReactNode, Ref } from 'react'
import styles from './PageViewer.module.css'

// The layout of the pages of an import: the thumbnails, a toolbar row and the page. The
// image is sized by its own column, never by the window.
export function PageViewer({
  thumbnails,
  toolbar,
  label,
  areaRef,
  onKeyDown,
  children,
}: {
  thumbnails?: ReactNode
  // The row above the page; it takes no room while there is no control.
  toolbar?: ReactNode
  // The name of the page area.
  label: string
  areaRef: Ref<HTMLDivElement>
  // The keys of the whole viewer.
  onKeyDown: (event: KeyboardEvent) => void
  children: ReactNode
}) {
  return (
    <div
      className={
        thumbnails ? `${styles.viewer} ${styles.withThumbnails}` : styles.viewer
      }
      onKeyDown={onKeyDown}
    >
      {thumbnails}
      <div className={styles.main}>
        <div className={styles.toolbar}>{toolbar}</div>
        <div
          ref={areaRef}
          className={styles.area}
          role="group"
          tabIndex={0}
          aria-label={label}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
