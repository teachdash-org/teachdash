import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  addWordlistWords,
  deleteItemAnswer,
  listAnswers,
  submitAnswer,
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
import type { AnswerStore } from './answerStore'
import type { translationFor } from './translationFor'

// The parts of a student's lesson with their answerable items. It stays mounted with no parts,
// so the translation around them does too.
export function StudentLessonParts({
  courseId,
  lessonId,
  parts,
  store,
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
  onUnsavedChange,
  readOwn,
  partExtra,
  itemBadge,
  anchorOf,
  current,
}: {
  courseId: string
  lessonId: string
  parts: StudentLessonView['parts']
  // What the page holds about the stored answers.
  store: AnswerStore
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
  onUnsavedChange?: (itemId: string, unsaved: boolean) => void
  // Runs a frame's own re-read and records it.
  readOwn: (
    itemId: string,
    read: () => Promise<StoredAnswer[]>,
  ) => Promise<unknown>
  // After a part's heading, and before an item's title.
  partExtra?: (partId: string) => ReactNode
  itemBadge?: (itemId: string) => ReactNode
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
          badge={itemBadge?.(item.id)}
          // An entry with an `AnswerResult` is answerable: its form is the answer frame.
          frame={(entry) => (
            <AnswerFrame
              entry={entry}
              itemId={item.id}
              content={item.content}
              lang={lang}
              title={item.title}
              // Held fields stay empty, whatever the store still holds.
              record={held ? undefined : store.get(item.id)}
              store={store}
              send={(itemId, body) =>
                submitAnswer(courseId, lessonId, itemId, body)
              }
              remove={(itemId) => deleteItemAnswer(courseId, lessonId, itemId)}
              reread={async () => {
                await readOwn(item.id, () => listAnswers(courseId, lessonId))
                return store.get(item.id)
              }}
              held={held}
              recheck={recheck}
              probe={probe}
              onNotFound={onNotFound}
              onReload={onReload}
              onStoredChange={onStoredChange}
              readOnly={readOnly}
              hideLockLine={readOnly}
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
