import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { listMyCourses } from '../api/studentCourses'
import { studentVocabulary } from '../api/vocabulary'
import { useAuth } from '../auth/AuthProvider'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
import { Text } from '../ui/Text'
import { VocabularyScreen } from './VocabularyScreen'

const loadMyCourses = async () => ({ courses: await listMyCourses() })

// The student's own dictionary.
export function VocabularyPage() {
  const { t } = useTranslation()
  const { state } = useAuth()
  const practiseHintId = useId()

  return (
    <VocabularyScreen
      api={studentVocabulary}
      loadCourses={loadMyCourses}
      sessionLanguage={
        state.status === 'user' ? state.user.nativeLanguage : undefined
      }
      texts={() => ({
        title: t('rail.dictionary'),
        empty: t('vocabulary.empty'),
        loadFailed: t('vocabulary.loadFailed'),
        coursesFailed: t('vocabulary.coursesFailed'),
        noCourseHint: t('vocabulary.add.hint'),
        deleteBody: t('vocabulary.delete.body'),
        added: (word) => t('vocabulary.added', { word }),
      })}
      addedByLabel={(addedBy) =>
        addedBy === 'TEACHER' ? t('vocabulary.fromTeacher') : undefined
      }
      extra={({ total, query, searched, canAdd }) => {
        // The search of the shown total; with nothing shown, the one in the URL. With a
        // search the unsearched total is not known, so "Practise" is enabled.
        const searchActive = (total === undefined ? query : searched) !== ''
        const canPractise = searchActive || !!total
        const hinted = !canPractise && total === 0 && canAdd
        return {
          action: canPractise ? (
            <ButtonLink to="/student/vocabulary/practice" icon="play">
              {t('vocabulary.practice.action')}
            </ButtonLink>
          ) : (
            <Button
              variant="quiet"
              icon="play"
              disabled
              ariaDescribedBy={hinted ? practiseHintId : undefined}
            >
              {t('vocabulary.practice.action')}
            </Button>
          ),
          hint: hinted ? (
            <div id={practiseHintId}>
              <Text noMargin>{t('vocabulary.practice.hint')}</Text>
            </div>
          ) : null,
        }
      }}
    />
  )
}
