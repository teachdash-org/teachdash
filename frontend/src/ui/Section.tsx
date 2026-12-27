import type { ReactNode, Ref } from 'react'
import styles from './Section.module.css'

// A titled block of a page, such as one form.
export function Section({
  title,
  headingRef,
  id,
  describedBy,
  first,
  current,
  level = 2,
  children,
}: {
  // A title whose teacher-written part carries `lang` is a node.
  title: ReactNode
  // For a link or an address that points at the heading, which is then a focus target too.
  id?: string
  // The id of what describes the heading.
  describedBy?: string
  // For a page that moves focus to the heading (`tabIndex={-1}`: a focus target, not a tab stop).
  headingRef?: Ref<HTMLHeadingElement>
  // The first block under the page header, above a list: no top margin, a section's space
  // below (the page content's own block gap is part of it).
  first?: boolean
  // Marks the heading as the current place.
  current?: boolean
  // The heading's level. 2 and 3 look the same; 4 is a block under a level 3 heading.
  level?: 2 | 3 | 4
  children?: ReactNode
}) {
  const Heading = `h${level}` as const
  const block =
    level === 3
      ? `${styles.section} ${styles.level3}`
      : level === 4
        ? `${styles.section} ${styles.level4}`
        : styles.section
  return (
    <section className={first ? styles.first : block}>
      <Heading
        ref={headingRef}
        id={id}
        aria-describedby={describedBy}
        tabIndex={headingRef || id ? -1 : undefined}
        aria-current={current ? 'true' : undefined}
        className={id ? `${styles.heading} ${styles.anchor}` : styles.heading}
      >
        {title}
      </Heading>
      {children}
    </section>
  )
}
