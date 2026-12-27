import { Fragment, useId, type ReactNode } from 'react'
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
  partExtra,
  itemBefore,
  itemExtra,
  currentPartId,
  currentItemId,
}: {
  parts: PreviewPart[]
  // The course language; with no course it is '' and the content has no `lang` of its own.
  lang: string
  // Each part's `h2`, for the page that moves focus to it.
  headingRef: (partId: string, element: HTMLHeadingElement | null) => void
  onRetryPart: (partId: string) => void
  // Under a part's heading, and as a sibling directly before an item's block. A hidden part
  // has only its heading and `partExtra`, which is then given the id that describes the heading.
  partExtra?: (partId: string, hiddenMarkId?: string) => ReactNode
  itemBefore?: (item: Item, partId: string) => ReactNode
  // A block of the page's own under an item's title.
  itemExtra?: (item: Item, partId: string) => ReactNode
  // The part and item to mark as current.
  currentPartId?: string | null
  currentItemId?: string | null
}) {
  const { t } = useTranslation()
  const id = useId()

  return parts.map(({ part, items }) => {
    // Students never see a hidden item.
    const shown =
      items.status === 'ready'
        ? items.items.filter((item) => !item.teacherOnly)
        : []
    const markId = part.hidden ? `${id}-${part.id}` : undefined
    return (
      <Section
        key={part.id}
        describedBy={markId}
        title={part.title}
        headingRef={(element) => headingRef(part.id, element)}
        current={part.id === currentPartId}
      >
        {partExtra?.(part.id, markId)}
        {part.hidden ? null : items.status === 'loading' ? (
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
            <Fragment key={item.id}>
              {itemBefore?.(item, part.id)}
              <LessonItemView
                itemId={item.id}
                type={item.type}
                title={item.title === '' ? null : item.title}
                lang={lang}
                source={{ payload: item.payload }}
                current={item.id === currentItemId}
                extra={itemExtra?.(item, part.id)}
              />
            </Fragment>
          ))
        )}
      </Section>
    )
  })
}
