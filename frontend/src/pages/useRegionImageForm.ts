import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import type { Course } from '../api/courses'
import { MAX_CAPTION_LENGTH } from '../items/image/limits'
import { focusUnmoved } from '../ui/focusUnmoved'
import type { DraftPlace } from './useDraftPlace'
import { lessonPath } from './useRegionDraft'
import type {
  Crop,
  ImageOutcome,
  RegionImage,
  SavedImage,
} from './useRegionImage'

// A text kept as its key, so that a change of language translates it.
export type Message = { key: string; values?: Record<string, string> }

// The course chosen in the form, kept to name it once it is gone.
type FormCourse = { id: string; title: string; lang: string }

const NOTHING_MISSING = {
  course: false,
  lesson: false,
  part: false,
  caption: false,
}

const itemPath = ({ place, itemId }: SavedImage) =>
  `${lessonPath(place.courseId, place.lessonId)}?item=${encodeURIComponent(itemId)}`

function failureOf(outcome: ImageOutcome): Message {
  switch (outcome.kind) {
    case 'unknown':
      return { key: 'imports.region.image.maybeSaved' }
    case 'full':
      return {
        key: 'items.moveTo.limit',
        values: { part: outcome.place.partTitle },
      }
    case 'failed':
      if (
        outcome.error instanceof ApiError &&
        outcome.error.status === undefined
      ) {
        return { key: 'imports.region.errors.network' }
      }
  }
  return { key: 'imports.region.image.errors.generic' }
}

// The form of "Save as image". It is held by the page: a save runs on when the form closes.
export function useRegionImageForm({
  image,
  place,
  onSaved,
}: {
  image: RegionImage
  place: DraftPlace
  onSaved: () => void
}) {
  const [open, setOpen] = useState(false)
  const [caption, setCaption] = useState('')
  const [course, setCourse] = useState<FormCourse>()
  // What the last "Save image" was pressed without.
  const [missing, setMissing] = useState(NOTHING_MISSING)
  const [alert, setAlert] = useState<Message>()
  const [note, setNote] = useState<Message & { to: string }>()
  const [saved, setSaved] = useState<Message & { to: string }>()
  const [focus, setFocus] = useState<{ to: 'alert' | 'save' }>()
  const courseSelect = useRef<HTMLSelectElement>(null)
  const lessonSelect = useRef<HTMLSelectElement>(null)
  const partSelect = useRef<HTMLSelectElement>(null)
  const captionField = useRef<HTMLTextAreaElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const alertBox = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!focus) return
    const target = focus.to === 'alert' ? alertBox : saveButton
    target.current?.focus()
  }, [focus])

  function chooseCourse(next: Course | undefined) {
    setCourse(
      next && {
        id: next.id,
        title: next.title,
        lang: next.targetLanguage ?? next.instructionLanguage,
      },
    )
    if (next) place.open(next.id)
  }

  function clearMessages() {
    setAlert(undefined)
    setNote(undefined)
  }

  function reset() {
    setCaption('')
    setMissing(NOTHING_MISSING)
    clearMessages()
  }

  async function save(crop: Crop, courseId: string) {
    const { lessonId, partId } = place
    const found = {
      course: !courseId,
      lesson: !!courseId && !lessonId,
      part: !!lessonId && !partId,
      caption: caption.length > MAX_CAPTION_LENGTH,
    }
    setMissing(found)
    clearMessages()
    setSaved(undefined)
    if (Object.values(found).some(Boolean)) {
      const first = found.course
        ? courseSelect
        : found.lesson
          ? lessonSelect
          : found.part
            ? partSelect
            : captionField
      first.current?.focus()
      return
    }
    const partTitle =
      place.parts.items.find((part) => part.id === partId)?.title ?? ''
    const outcome = await image.run(
      crop,
      { courseId, lessonId, partId, partTitle },
      { kind: 'form', caption },
    )
    if (outcome.kind === 'left') return
    if (outcome.kind === 'saved') {
      setSaved({
        key: outcome.already
          ? 'imports.region.image.already'
          : 'imports.region.image.saved',
        values: { part: outcome.place.partTitle },
        to: itemPath(outcome),
      })
      setOpen(false)
      reset()
      onSaved()
      return
    }
    const unmoved = focusUnmoved(saveButton.current)
    if (outcome.kind === 'elsewhere' || outcome.kind === 'captionNotAdded') {
      setNote({
        key:
          outcome.kind === 'elsewhere'
            ? 'imports.region.image.already'
            : 'imports.region.image.captionNotAdded',
        values: { part: outcome.place.partTitle },
        to: itemPath(outcome),
      })
      if (unmoved) setFocus({ to: 'save' })
    } else {
      setAlert(failureOf(outcome))
      if (unmoved) setFocus({ to: 'alert' })
    }
  }

  return {
    open,
    caption,
    setCaption,
    course,
    missing,
    alert,
    note,
    saved,
    courseSelect,
    lessonSelect,
    partSelect,
    captionField,
    saveButton,
    alertBox,
    show(next: Course | undefined) {
      setOpen(true)
      reset()
      chooseCourse(next)
    },
    chooseCourse,
    close() {
      setOpen(false)
      reset()
    },
    save,
    clearMessages,
    clearNote: () => setNote(undefined),
    clearSaved: () => setSaved(undefined),
    clearMissing: () => setMissing(NOTHING_MISSING),
  }
}

export type RegionImageForm = ReturnType<typeof useRegionImageForm>
