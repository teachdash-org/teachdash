import type { ReactNode, Ref } from 'react'
import styles from './Section.module.css'

// A titled block of a page, such as one form.
export function Section({
  title,
  headingRef,
  id,
  children,
}: {
  // A title whose teacher-written part carries `lang` is a node.
  title: ReactNode
  // For a link or an address that points at the heading, which is then a focus target too.
  id?: string
  // For a page that moves focus to the heading (`tabIndex={-1}`: a focus target, not a tab stop).
  headingRef?: Ref<HTMLHeadingElement>
  children?: ReactNode
}) {
  return (
    <section className={styles.section}>
      <h2
        ref={headingRef}
        id={id}
        tabIndex={headingRef || id ? -1 : undefined}
        className={id ? `${styles.heading} ${styles.anchor}` : styles.heading}
      >
        {title}
      </h2>
      {children}
    </section>
  )
}
