import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './PageDraftPanel.module.css'

// Where the lesson's title goes in the translated heading, so it can carry its own `lang`.
const LESSON = '\u0000'

// The page draft of an import: what it adds pages to.
export function PageDraftPanel({
  lesson,
  ended,
  headingRef,
}: {
  // Unknown: the heading names no lesson.
  lesson?: { title: string; lang: string }
  ended: boolean
  headingRef: Ref<HTMLHeadingElement>
}) {
  const { t } = useTranslation()
  const key = !lesson ? 'titleNoLesson' : ended ? 'titleEnded' : 'title'
  const [before, after] = t(`imports.pages.${key}`, { lesson: LESSON }).split(
    LESSON,
  )
  return (
    <section>
      <h2 ref={headingRef} className={styles.title} tabIndex={-1}>
        {before}
        {lesson ? <span lang={lesson.lang}>{lesson.title}</span> : null}
        {after}
      </h2>
    </section>
  )
}
