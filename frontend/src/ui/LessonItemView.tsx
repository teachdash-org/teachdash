import { use, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  entryFor,
  ItemTypesContext,
  type AnyItemTypeEntry,
  type Lang,
} from '../items/registry'
import { ItemBoundary } from './ItemBoundary'
import { LessonItem } from './LessonItem'
import { Text } from './Text'
import {
  TranslateMarkContext,
  TranslateOfferedContext,
} from './translateContext'

// What the item shows with: the student's `content` as the backend gave it, or the saved
// `payload`, which the registry entry projects inside the item's boundary (so a throwing
// `project` is the same muted line as a throwing `View`, web-content-items R22-S7).
export type LessonItemSource =
  { content: unknown; payload?: never } | { payload: unknown; content?: never }

type Props = {
  itemId: string
  type: string
  title: string | null
  lang: Lang
  source: LessonItemSource
  // The answer frame of an answerable type (the student page). Without it, or for a type
  // with no `AnswerResult`, the bare `View` is mounted with no `onAnswer`.
  frame?: (entry: AnyItemTypeEntry) => ReactNode
  // Passed to `LessonItem`.
  anchorId?: string
  current?: boolean
  groupName?: string
  badge?: ReactNode
  // As `LessonItem` takes it: outside the item's boundary and its translation.
  extra?: ReactNode
}

function Body({
  entry,
  lang,
  source,
  frame,
}: {
  entry: AnyItemTypeEntry
  lang: Lang
  source: LessonItemSource
  frame: Props['frame']
}) {
  if (entry.AnswerResult && frame) return frame(entry)
  const content =
    'payload' in source ? entry.project(source.payload) : source.content
  return <entry.View content={content} lang={lang} />
}

// One item of a lesson part, as the student page and the teacher's preview show it: the
// title, then the registry `View` in an `ItemBoundary`, or the unsupported line for a type
// with no entry (web-content-items R22-S6, R22-S7).
export function LessonItemView({
  itemId,
  type,
  title,
  lang,
  source,
  frame,
  anchorId,
  current,
  groupName,
  badge,
  extra,
}: Props) {
  const { t } = useTranslation()
  const types = use(ItemTypesContext)
  const entry = entryFor(type, types)
  const offered = use(TranslateOfferedContext)
  const unsupported = <Text>{t('studentLesson.unsupported')}</Text>
  return (
    <TranslateMarkContext value={offered}>
      <LessonItem
        title={title}
        translateItem={offered ? itemId : undefined}
        anchorId={anchorId}
        current={current}
        groupName={groupName}
        badge={badge}
        extra={extra}
      >
        {entry ? (
          <ItemBoundary
            resetKeys={[
              itemId,
              'payload' in source ? source.payload : source.content,
            ]}
            fallback={unsupported}
          >
            <Body entry={entry} lang={lang} source={source} frame={frame} />
          </ItemBoundary>
        ) : (
          unsupported
        )}
      </LessonItem>
    </TranslateMarkContext>
  )
}
