import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import type { Course } from '../api/courses'
import type { CatalogueRow } from '../items/catalogue'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import type { useRegionLists } from './useRegionLists'

// What the mode asks for before a draft: the exercise type, the course and "Get draft".
export function ImportRegionSetup({
  reads,
  onRetry,
  types,
  type,
  onType,
  typeMissing,
  typeRef,
  courses,
  courseId,
  onCourse,
  courseMissing,
  courseRef,
  requesting,
  failed,
  onGet,
  getRef,
  onCancel,
  cancelRef,
}: {
  reads: ReturnType<typeof useRegionLists>
  onRetry: () => void
  // The types offered, in the order of the item type picker.
  types: readonly CatalogueRow[]
  type: string
  onType: (type: string) => void
  typeMissing: boolean
  typeRef: Ref<HTMLSelectElement>
  courses: readonly Course[]
  courseId: string
  onCourse: (courseId: string) => void
  courseMissing: boolean
  courseRef: Ref<HTMLSelectElement>
  requesting: boolean
  failed: boolean
  onGet: () => void
  getRef: Ref<HTMLButtonElement>
  onCancel: () => void
  cancelRef: Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation()

  if (!reads.lists) {
    return reads.failed ? (
      <ErrorWithRetry
        message={t('imports.region.loadFailed')}
        retryVariant="secondary"
        onRetry={onRetry}
        busy={reads.retrying}
      />
    ) : (
      <Text noMargin>{t('ui.loading')}</Text>
    )
  }

  const hasTypes = types.length > 0
  const hasCourses = courses.length > 0
  return (
    <>
      {failed ? (
        <StatusMessage tone="danger">
          {t('imports.region.errors.generic')}
        </StatusMessage>
      ) : null}
      {hasTypes ? (
        <Select
          label={t('imports.region.type')}
          value={type}
          onChange={onType}
          options={types.map((row) => row.code)}
          labels={Object.fromEntries(
            types.map((row) => [row.code, t(row.names.full)]),
          )}
          placeholder={t('imports.region.chooseType')}
          error={typeMissing ? t('imports.region.typeRequired') : undefined}
          disabled={requesting}
          inputRef={typeRef}
          flush
        />
      ) : (
        <Text noMargin>{t('imports.region.noTypes')}</Text>
      )}
      {hasCourses ? (
        <Select
          label={t('imports.region.course')}
          value={courseId}
          onChange={onCourse}
          options={courses.map((course) => course.id)}
          labels={Object.fromEntries(
            courses.map((course) => [course.id, course.title]),
          )}
          optionLang={Object.fromEntries(
            courses.map((course) => [
              course.id,
              course.targetLanguage ?? course.instructionLanguage,
            ]),
          )}
          placeholder={t('coursePicker.placeholder')}
          error={courseMissing ? t('coursePicker.required') : undefined}
          disabled={requesting}
          inputRef={courseRef}
          flush
        />
      ) : (
        <div>
          <Text noMargin>{t('imports.region.noCourses')}</Text>
          <Text noMargin>
            <TextLink to="/teacher/courses">
              {t('imports.region.toCourses')}
            </TextLink>
          </Text>
        </div>
      )}
      {hasTypes && hasCourses ? (
        <>
          <ButtonRow flush>
            <Button
              ref={getRef}
              busy={requesting}
              busyLabel={t('imports.region.getting')}
              onClick={onGet}
            >
              {t('imports.region.get')}
            </Button>
          </ButtonRow>
          {requesting ? (
            <>
              <Text noMargin>{t('imports.region.wait')}</Text>
              <ButtonRow flush>
                <Button ref={cancelRef} variant="secondary" onClick={onCancel}>
                  {t('imports.region.cancel')}
                </Button>
              </ButtonRow>
            </>
          ) : null}
        </>
      ) : null}
    </>
  )
}
