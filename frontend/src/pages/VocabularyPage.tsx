import { useTranslation } from 'react-i18next'
import { listMyCourses } from '../api/studentCourses'
import { studentVocabulary } from '../api/vocabulary'
import { useAuth } from '../auth/AuthProvider'
import { VocabularyScreen } from './VocabularyScreen'

const loadMyCourses = async () => ({ courses: await listMyCourses() })

// How many words are saved, terms not counted.
const readWords = async () =>
  (await studentVocabulary.list({ kind: 'WORD', page: 0, size: 1 })).total

// The student's own dictionary.
export function VocabularyPage() {
  const { t } = useTranslation()
  const { state } = useAuth()

  return (
    <VocabularyScreen
      api={studentVocabulary}
      loadCourses={loadMyCourses}
      sessionLanguage={
        state.status === 'user' ? state.user.nativeLanguage : undefined
      }
      texts={() => ({
        title: t('rail.dictionary'),
        byKind: {
          WORD: {
            addAction: t('vocabulary.add.action'),
            empty: t('vocabulary.empty'),
          },
          TERM: {
            addAction: t('vocabulary.add.actionTerm'),
            empty: t('vocabulary.emptyTerms'),
          },
          BOTH: {
            addAction: t('vocabulary.add.actionBoth'),
            empty: t('vocabulary.emptyBoth'),
          },
        },
        loadFailed: t('vocabulary.loadFailed'),
        coursesFailed: t('vocabulary.coursesFailed'),
        noCourseHint: t('vocabulary.add.hint'),
        deleteBody: t('vocabulary.delete.body'),
        added: (word) => t('vocabulary.added', { word }),
      })}
      addedByLabel={(addedBy) =>
        addedBy === 'TEACHER' ? t('vocabulary.fromTeacher') : undefined
      }
      readWords={readWords}
    />
  )
}
