import type { ReactNode, Ref } from 'react'
import styles from './Section.module.css'

// A titled block of a page, such as one form.
export function Section({
  title,
  headingRef,
  id,
  first,
  current,
  children,
}: {
  // A title whose teacher-written part carries `lang` is a node.
  title: ReactNode
  // For a link or an address that points at the heading, which is then a focus target too.
  id?: string
  // For a page that moves focus to the heading (`tabIndex={-1}`: a focus target, not a tab stop).
  headingRef?: Ref<HTMLHeadingElement>
  // The first block under the page header, above a list: no top margin, a section's space
  // below (the page content's own block gap is part of it).
  first?: boolean
  // Marks the heading as the current place.
  current?: boolean
  children?: ReactNode
}) {
  return (
    <section className={first ? styles.first : styles.section}>
      <h2
        ref={headingRef}
        id={id}
        tabIndex={headingRef || id ? -1 : undefined}
        aria-current={current ? 'true' : undefined}
        className={id ? `${styles.heading} ${styles.anchor}` : styles.heading}
      >
        {title}
      </h2>
      {children}
    </section>
  )
}
