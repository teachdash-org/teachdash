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
  onRead,
  onRemove,
  removedSaves,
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
  // A frame's own re-read answered, with the entry of its item if there is one.
  onRead?: (itemId: string, entry: StoredAnswer | undefined) => void
  // A frame's own removal started.
  onRemove?: (itemId: string, request: Promise<void>) => void
  // By item id, the `submittedAt` of a saved answer the page no longer finds.
  removedSaves?: ReadonlyMap<string, string>
}) {
  const { t } = useTranslation()

  function renderItem(item: LessonItemData) {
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
              reread={async () => {
                const all = await listAnswers(courseId, lessonId)
                onRead?.(
                  item.id,
                  all.find((answer) => answer.itemId === item.id),
                )
                return all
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
        <Section key={`${generation}/${part.id}`} title={part.title}>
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
