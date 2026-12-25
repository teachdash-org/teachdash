import type { MouseEvent, ReactNode, Ref, RefObject } from 'react'
import { IconButton } from './IconButton'
import { Title } from './Title'
import styles from './TitleBar.module.css'

export type Back = {
  label: string
  // What the button leads to when that is not the parent line (the editor view's "Back: lesson").
  target?: string
  // The press; a page that asks before it leaves (R8-S26) takes the button from it.
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
  avoidBelow: RefObject<HTMLElement | null>
}

export function TitleBar({
  title,
  back,
  reading,
  titleRef,
}: {
  // A title whose teacher-written part carries `lang` is a node.
  title: ReactNode
  back?: Back
  reading?: boolean
  // For a page that moves focus to its own h1.
  titleRef?: Ref<HTMLHeadingElement>
}) {
  return (
    <div className={reading ? `${styles.bar} ${styles.reading}` : styles.bar}>
      {back && (
        <IconButton
          icon="chevLeft"
          labelKey="titleBar.back"
          labelContext={back.target ?? back.label}
          avoidBelow={back.avoidBelow}
          data-frame-back
          onClick={back.onClick}
        />
      )}
      <div className={styles.text}>
        {back && <p className={styles.parent}>{back.label}</p>}
        <Title tabIndex={-1} noMargin={!reading} ref={titleRef}>
          {title}
        </Title>
      </div>
    </div>
  )
}
