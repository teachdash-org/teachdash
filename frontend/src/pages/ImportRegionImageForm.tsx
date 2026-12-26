import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import type { Course } from '../api/courses'
import { MAX_CAPTION_LENGTH } from '../items/image/limits'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { TextArea } from '../ui/TextArea'
import { TextLink } from '../ui/TextLink'
import { ImportRegionPickers } from './ImportRegionPickers'
import { messageValues } from './regionMessages'
import type { DraftPlace } from './useDraftPlace'
import type { RegionImageForm } from './useRegionImageForm'

// Where the region goes as an image item, with its caption.
export function ImportRegionImageForm({
  form,
  place,
  courses,
  courseId,
  onCourse,
  saving,
  onSave,
  onCancel,
}: {
  form: RegionImageForm
  place: DraftPlace
  courses: readonly Course[]
  courseId: string
  onCourse: (courseId: string) => void
  saving: boolean
  onSave: () => void
  onCancel: () => void
}) {
  const { t, i18n } = useTranslation()
  const {
    course,
    missing,
    courseSelect,
    lessonSelect,
    partSelect,
    captionField,
    saveButton,
    alertBox,
  } = form
  // The chosen course turned out to be gone; its pickers say so.
  const lost =
    course !== undefined &&
    place.gone === 'course' &&
    place.courseId === course.id

  useEffect(() => {
    if (lost && focusUnmoved(saveButton.current)) {
      courseSelect.current?.focus()
    }
  }, [lost, courseSelect, saveButton])

  return (
    <>
      {form.alert && !form.alert.quiet ? (
        // Takes focus after the failure.
        <div ref={alertBox} tabIndex={-1}>
          <StatusMessage tone="danger">
            {t(
              form.alert.key,
              messageValues(form.alert, i18n.resolvedLanguage),
            )}
          </StatusMessage>
        </div>
      ) : null}
      <StatusMessage tone="neutral">
        {form.note ? (
          <>
            {t(form.note.key, form.note.values)}{' '}
            <TextLink to={form.note.to} target="_blank">
              {t('imports.region.open')}
            </TextLink>
          </>
        ) : undefined}
      </StatusMessage>
      <Select
        label={t('imports.region.course')}
        value={courseId}
        onChange={onCourse}
        options={courses.map((entry) => entry.id)}
        labels={Object.fromEntries(
          courses.map((entry) => [entry.id, entry.title]),
        )}
        optionLang={Object.fromEntries(
          courses.map((entry) => [
            entry.id,
            entry.targetLanguage ?? entry.instructionLanguage,
          ]),
        )}
        placeholder={t('coursePicker.placeholder')}
        error={
          missing.course && !courseId ? t('coursePicker.required') : undefined
        }
        disabled={saving}
        inputRef={courseSelect}
        flush
      />
      {course && (courseId || lost) ? (
        <ImportRegionPickers
          place={place}
          courseTitle={course.title}
          lang={course.lang}
          disabled={saving}
          missing={missing}
          onChoose={form.clearMissing}
          lessonRef={lessonSelect}
          partRef={partSelect}
          headingRef={courseSelect}
        />
      ) : (
        // With no course there is nothing to read.
        <>
          <Select
            label={t('items.moveTo.lesson')}
            placeholder={t('items.moveTo.chooseLesson')}
            ariaRequired
            value=""
            options={[]}
            onChange={() => {}}
            disabled
            flush
          />
          <Select
            label={t('items.moveTo.part')}
            placeholder={t('items.moveTo.choosePart')}
            ariaRequired
            value=""
            options={[]}
            onChange={() => {}}
            disabled
            flush
          />
        </>
      )}
      <TextArea
        label={t('items.image.caption')}
        value={form.caption}
        onChange={form.setCaption}
        rows={3}
        lang={course?.lang}
        error={
          form.captionRefused ||
          (form.caption.length > MAX_CAPTION_LENGTH && missing.caption)
            ? t('items.image.errors.caption.TOO_LONG', {
                max: String(MAX_CAPTION_LENGTH),
              })
            : undefined
        }
        disabled={saving}
        textareaRef={captionField}
        flush
      />
      <ButtonRow flush>
        <Button
          ref={saveButton}
          busy={saving}
          busyLabel={t('items.editor.saving')}
          onClick={onSave}
        >
          {t('imports.region.image.save')}
        </Button>
        <Button variant="secondary" disabled={saving} onClick={onCancel}>
          {t('imports.region.cancel')}
        </Button>
      </ButtonRow>
    </>
  )
}
