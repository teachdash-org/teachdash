import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  addWordlistWords,
  deleteItemAnswer,
  listAnswers,
  submitAnswer,
  type SentAnswer,
  type StoredAnswer,
  type LessonItem as LessonItemData,
  type StudentLessonView,
} from '../api/studentLessons'
import type { Lang } from '../items/registry'
import { WordlistActions } from '../items/wordlist/actions'
import { AnswerFrame, type StoredChange } from '../ui/AnswerFrame'
import { LessonItemView } from '../ui/LessonItemView'
import { Section } from '../ui/Section'
import { Text } from '../ui/Text'
import { TranslateProvider } from '../ui/TranslateProvider'
import type { translationFor } from './translationFor'

// The parts of a student's lesson with their answerable items. It stays mounted with no parts,
// so the translation around them does too.
export function StudentLessonParts({
  courseId,
  lessonId,
  parts,
  answers,
  held,
  generation,
  lang,
  translation,
  onReload,
  recheck,
  probe,
  onNotFound,
  onStoredChange,
  readOnly,
  onSaved,
  onUnsavedChange,
  readOwn,
  onRemove,
  removedSaves,
  partExtra,
  itemExtra,
  anchorOf,
  current,
}: {
  courseId: string
  lessonId: string
  parts: StudentLessonView['parts']
  // The stored answers by item id.
  answers: ReadonlyMap<string, StoredAnswer>
  // The answers read failed: the frames are held.
  held: boolean
  // A new value remounts the items.
  generation: number
  lang: Lang
  translation: ReturnType<typeof translationFor>
  onReload: () => Promise<void | boolean>
  recheck: () => Promise<'gone' | 'there'>
  probe: () => Promise<'gone' | 'there' | 'failed'>
  onNotFound: () => void
  onStoredChange: (itemId: string, change: StoredChange) => void
  // Every frame is locked and says nothing about it: the page says why.
  readOnly?: boolean
  onSaved?: (itemId: string, sent: SentAnswer) => void
  onUnsavedChange?: (itemId: string, unsaved: boolean) => void
  // Runs a frame's own re-read; the page may answer it with a newer read of its own.
  readOwn?: (
    itemId: string,
    read: () => Promise<StoredAnswer[]>,
  ) => Promise<StoredAnswer[]>
  // A frame's own removal started.
  onRemove?: (itemId: string, request: Promise<void>) => void
  // By item id, the `submittedAt` of a saved answer the page no longer finds.
  removedSaves?: ReadonlyMap<string, string>
  // After a part's heading, and before an item's title.
  partExtra?: (partId: string) => ReactNode
  itemExtra?: (itemId: string) => ReactNode
  // Gives a part's heading or an item's block an id to scroll to and focus.
  anchorOf?: (kind: 'part' | 'item', id: string) => string
  // The block marked as the current place; an item's block is a group of this name.
  current?: { kind: 'part' | 'item'; id: string; name: string } | null
}) {
  const { t } = useTranslation()

  function renderItem(item: LessonItemData) {
    const marked = current?.kind === 'item' && current.id === item.id
    return (
      // a word list offers its add actions here, not in the teacher's preview
      <WordlistActions
        key={item.id}
        value={{
          add: (words) => addWordlistWords(courseId, lessonId, item.id, words),
          reload: onReload,
        }}
      >
        <LessonItemView
          itemId={item.id}
          type={item.type}
          title={item.title}
          lang={lang}
          source={{ content: item.content }}
          anchorId={anchorOf?.('item', item.id)}
          current={marked}
          groupName={marked ? current.name : undefined}
          extra={itemExtra?.(item.id)}
          // An entry with an `AnswerResult` is answerable: its form is the answer frame.
          frame={(entry) => (
            <AnswerFrame
              entry={entry}
              itemId={item.id}
              content={item.content}
              lang={lang}
              title={item.title}
              stored={answers.get(item.id)}
              send={(itemId, body) =>
                submitAnswer(courseId, lessonId, itemId, body)
              }
              remove={(itemId) => {
                const request = deleteItemAnswer(courseId, lessonId, itemId)
                onRemove?.(itemId, request)
                return request
              }}
              reread={() => {
                const read = () => listAnswers(courseId, lessonId)
                return readOwn ? readOwn(item.id, read) : read()
              }}
              held={held}
              recheck={recheck}
              probe={probe}
              onNotFound={onNotFound}
              onReload={onReload}
              onStoredChange={onStoredChange}
              readOnly={readOnly}
              hideLockLine={readOnly}
              onSaved={onSaved}
              removedSave={removedSaves?.get(item.id)}
              onUnsavedChange={onUnsavedChange}
            />
          )}
        />
      </WordlistActions>
    )
  }

  return (
    <TranslateProvider translation={translation}>
      {parts.map((part) => (
        <Section
          key={`${generation}/${part.id}`}
          title={part.title}
          id={anchorOf?.('part', part.id)}
          current={current?.kind === 'part' && current.id === part.id}
        >
          {partExtra?.(part.id)}
          {part.items.length === 0 ? (
            <Text>{t('studentLesson.partEmpty')}</Text>
          ) : (
            part.items.map(renderItem)
          )}
        </Section>
      ))}
    </TranslateProvider>
  )
}
