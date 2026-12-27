import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { getStudent } from '../api/teacherStudents'
import { listStudentVocabularyCourses, vocabularyApi } from '../api/vocabulary'
import { useAuth } from '../auth/AuthProvider'
import { ownLinkState } from './linkState'
import { NotFoundPage } from './NotFoundPage'
import { VocabularyScreen } from './VocabularyScreen'
import { studentKindTexts } from './vocabularyTexts'

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
}

// The not-found page in place of the dictionary: no view changed, so the frame does not
// move the focus.
function StudentNotFound() {
  useEffect(() => {
    document.querySelector<HTMLElement>('main h1')?.focus()
  }, [])
  return <NotFoundPage />
}

// A teacher's page of the dictionary of an own student.
export function TeacherVocabularyPage() {
  const { studentId = '' } = useParams()
  // Another student starts a fresh page.
  return <StudentDictionary key={studentId} studentId={studentId} />
}

function StudentDictionary({ studentId }: { studentId: string }) {
  const { t } = useTranslation()
  const location = useLocation()
  const auth = useAuth().state
  const userId = auth.status === 'user' ? auth.user.id : undefined
  const passed = ownLinkState(location.state, userId).studentName
  const fromState =
    typeof passed === 'string' && passed !== '' ? passed : undefined
  const [api] = useState(() =>
    vocabularyApi(
      `teacher/students/${encodeURIComponent(studentId)}/vocabulary`,
    ),
  )
  // The student and the courses are one read: either failing fails it, and a 404 of either
  // means there is no such student.
  const loadCourses = useCallback(async () => {
    const [student, read] = await Promise.allSettled([
      getStudent(studentId),
      listStudentVocabularyCourses(studentId),
    ])
    if (student.status === 'rejected' || read.status === 'rejected') {
      const failures: unknown[] = [student, read].flatMap((result) =>
        result.status === 'rejected' ? [result.reason] : [],
      )
      throw failures.find(isNotFound) ?? failures[0]
    }
    const { name, active } = student.value
    return {
      nativeLanguage: read.value.nativeLanguage,
      courses: read.value.courses.map((course) => ({
        ...course,
        instructionLanguage: null,
      })),
      student: { name, active },
    }
  }, [studentId])
  const language = (code: string) =>
    t(`languages.${code}`, { defaultValue: code })

  return (
    <VocabularyScreen
      api={api}
      loadCourses={loadCourses}
      texts={({ nativeLanguage, student }, courses) => {
        const name = student?.name ?? fromState
        // Terms have no translation language: nothing is said of it where no course has one.
        const termsOnly =
          !!courses?.length &&
          courses.every((course) => course.targetLanguage === null)
        const translated = termsOnly ? undefined : nativeLanguage
        const shared = studentKindTexts(t)
        return {
          title: name
            ? t('teacherVocabulary.title', { name })
            : t('teacherVocabulary.titleFallback'),
          lead: translated
            ? t('teacherVocabulary.language', {
                language: language(translated),
              })
            : undefined,
          // Terms are read of the courses, so their texts always have the student's name.
          byKind: {
            WORD: {
              ...shared.WORD,
              empty: name
                ? t('teacherVocabulary.empty', { name })
                : t('teacherVocabulary.emptyUnnamed'),
              deactivatedHint: t('teacherVocabulary.hint.deactivated'),
              deleteBody: t('teacherVocabulary.deleteBody'),
              // An entry is added only once the student has been read, so the name is known.
              added: (word) => t('teacherVocabulary.added', { word, name }),
              errors: {
                DUPLICATE_ENTRY: t('teacherVocabulary.errors.duplicate'),
                VOCABULARY_LIMIT_REACHED: t('teacherVocabulary.errors.full'),
              },
              importTexts: {
                ...shared.WORD.importTexts,
                added: (count) =>
                  t('teacherVocabulary.import.added', { count, name }),
                skipped: (count) =>
                  t('teacherVocabulary.import.skipped', { count }),
                full: t('teacherVocabulary.import.full'),
              },
            },
            TERM: {
              ...shared.TERM,
              empty: t('teacherVocabulary.emptyTerms', { name }),
              deactivatedHint: t('teacherVocabulary.hint.deactivatedTerm'),
              deleteBody: t('teacherVocabulary.deleteBodyTerm'),
              added: (word, course) =>
                t('teacherVocabulary.addedTerm', { word, name, course }),
              errors: {
                DUPLICATE_ENTRY: t('teacherVocabulary.errors.duplicateTerm'),
                VOCABULARY_LIMIT_REACHED: t(
                  'teacherVocabulary.errors.fullTerm',
                ),
              },
              importTexts: {
                ...shared.TERM.importTexts,
                added: (count) =>
                  t('teacherVocabulary.import.addedTerm', { count, name }),
                skipped: (count) =>
                  t('teacherVocabulary.import.skipped', { count }),
                full: t('teacherVocabulary.import.fullTerm'),
              },
            },
            BOTH: {
              ...shared.BOTH,
              empty: t('teacherVocabulary.emptyBoth', { name }),
              deactivatedHint: t('teacherVocabulary.hint.deactivatedBoth'),
            },
          },
          loadFailed: t('teacherVocabulary.loadFailed'),
          coursesFailed: t('teacherVocabulary.coursesFailed'),
          noCourseHint: t('teacherVocabulary.hint.noCourse'),
          // The teacher's term dialogs mark no language.
          noTermLang: true,
          translationLabel: translated
            ? t('teacherVocabulary.translationLabel', {
                language: language(translated),
              })
            : undefined,
        }
      }}
      addedByLabel={(addedBy) =>
        t(
          addedBy === 'TEACHER'
            ? 'teacherVocabulary.addedByYou'
            : 'teacherVocabulary.addedByStudent',
        )
      }
      back={{
        to: '/teacher/students',
        label: t('teacherVocabulary.back'),
        parent: t('rail.students'),
      }}
      notFound={<StudentNotFound />}
      holdLead
    />
  )
}
