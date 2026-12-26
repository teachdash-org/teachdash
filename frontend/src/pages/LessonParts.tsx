import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Item } from '../api/items'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { LessonItemView } from '../ui/LessonItemView'
import { Section } from '../ui/Section'
import { Text } from '../ui/Text'
import type { PreviewPart } from './useLessonPreview'

// A lesson's parts as a student would see them, with what is entered kept on the page.
export function LessonParts({
  parts,
  lang,
  headingRef,
  onRetryPart,
  itemExtra,
}: {
  parts: PreviewPart[]
  // The course language; with no course it is '' and the content has no `lang` of its own.
  lang: string
  // Each part's `h2`, for the page that moves focus to it.
  headingRef: (partId: string, element: HTMLHeadingElement | null) => void
  onRetryPart: (partId: string) => void
  // A block of the page's own under an item's title.
  itemExtra?: (item: Item, partId: string) => ReactNode
}) {
  const { t } = useTranslation()

  return parts.map(({ part, items }) => {
    // Students never see a hidden item.
    const shown =
      items.status === 'ready'
        ? items.items.filter((item) => !item.teacherOnly)
        : []
    return (
      <Section
        key={part.id}
        title={part.title}
        headingRef={(element) => headingRef(part.id, element)}
      >
        {items.status === 'loading' ? (
          <Text>{t('ui.loading')}</Text>
        ) : items.status === 'failed' ? (
          <ErrorWithRetry
            message={t('items.loadFailed')}
            retryVariant="secondary"
            busy={items.retrying}
            onRetry={() => onRetryPart(part.id)}
          />
        ) : shown.length === 0 ? (
          <Text>{t('studentLesson.partEmpty')}</Text>
        ) : (
          shown.map((item) => (
            <LessonItemView
              key={item.id}
              itemId={item.id}
              type={item.type}
              title={item.title === '' ? null : item.title}
              lang={lang}
              source={{ payload: item.payload }}
              extra={itemExtra?.(item, part.id)}
            />
          ))
        )}
      </Section>
    )
  })
}
