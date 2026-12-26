import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Course } from '../api/courses'
import type { ImportStatus } from '../api/imports'
import { MAX_CAPTION_LENGTH } from '../items/image/limits'
import { focusUnmoved } from '../ui/focusUnmoved'
import type { DraftPlace } from './useDraftPlace'
import {
  alreadySaved,
  apiErrorOf,
  imageFailure,
  isNotReady,
  isTargetGone,
  itemPath,
  type Message,
} from './regionMessages'
import type { Crop, ImageOutcome, RegionImage } from './useRegionImage'

// The course chosen in the form, kept to name it once it is gone.
type FormCourse = { id: string; title: string; lang: string }

const NOTHING_MISSING = {
  course: false,
  lesson: false,
  part: false,
  caption: false,
}

// What a failed save needs of the page.
type PageActions = {
  readImport: () => Promise<ImportStatus | 'gone'>
  // `unmoved`: focus is still where the save left it.
  onRegionRefused: (unmoved: boolean) => void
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
  // As of now, for a save that ends after the form has closed.
  const openNow = useRef(open)
  const [caption, setCaption] = useState('')
  const [course, setCourse] = useState<FormCourse>()
  // What the last "Save image" was pressed without.
  const [missing, setMissing] = useState(NOTHING_MISSING)
  const [alert, setAlert] = useState<Message>()
  const [note, setNote] = useState<Message & { to: string }>()
  const [saved, setSaved] = useState<Message & { to: string }>()
  // The server refused the region, or the caption, of the last save.
  const [regionRefused, setRegionRefused] = useState(false)
  const [captionRefused, setCaptionRefused] = useState(false)
  // The reads that explain a failed save are running; the form stays busy.
  const [reading, setReading] = useState(false)
  const readingNow = useRef(false)
  const [focus, setFocus] = useState<{
    to: 'alert' | 'save' | 'caption' | 'course'
  }>()
  const courseSelect = useRef<HTMLSelectElement>(null)
  const lessonSelect = useRef<HTMLSelectElement>(null)
  const partSelect = useRef<HTMLSelectElement>(null)
  const captionField = useRef<HTMLTextAreaElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const alertBox = useRef<HTMLDivElement>(null)
  // The messages of the last commit: what the teacher has been shown.
  const shown = useRef<{ alert?: typeof alert; note?: typeof note }>({})

  useLayoutEffect(() => {
    shown.current = { alert, note }
  })

  useEffect(() => {
    openNow.current = open
  }, [open])

  useEffect(() => {
    if (!focus) return
    const target = {
      alert: alertBox,
      save: saveButton,
      caption: captionField,
      course: courseSelect,
    }[focus.to]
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

  // What a change of the region takes away.
  function clearRegionMessages() {
    setNote(undefined)
    setRegionRefused(false)
  }

  function clearMessages() {
    setAlert(undefined)
    setCaptionRefused(false)
    clearRegionMessages()
  }

  function reset() {
    setCaption('')
    setMissing(NOTHING_MISSING)
    clearMessages()
  }

  const focusIfUnmoved = (to: NonNullable<typeof focus>['to']) => {
    if (focusUnmoved(saveButton.current)) setFocus({ to })
  }

  function say(message: Message) {
    setAlert(message)
    focusIfUnmoved('alert')
  }

  // For a failure the form says elsewhere: the import may go before it is rendered.
  const sayQuietly = (outcome: ImageOutcome) =>
    setAlert({ ...imageFailure(outcome, 'form'), quiet: true })

  async function explain(
    outcome: ImageOutcome,
    { readImport, onRegionRefused }: PageActions,
  ) {
    if (isTargetGone(outcome)) {
      const found = await place.reread()
      // With the form gone, its lists can no longer say it.
      if (!openNow.current) say(imageFailure(outcome, 'form'))
      else {
        sayQuietly(outcome)
        focusIfUnmoved(found?.courseGone ? 'course' : 'save')
      }
      return
    }
    const error = apiErrorOf(outcome)
    const step = outcome.kind === 'failed' ? outcome.step : undefined
    const refused = (field: string) =>
      error?.status === 400 &&
      error.fieldErrors.some((entry) => entry.field.startsWith(field))
    if (openNow.current && step === 'crop' && refused('rect.')) {
      setRegionRefused(true)
      sayQuietly(outcome)
      onRegionRefused(focusUnmoved(saveButton.current))
      return
    }
    if (
      outcome.kind === 'failed' &&
      outcome.step === 'crop' &&
      error &&
      (error.status === 404 || isNotReady(error))
    ) {
      let status
      try {
        status = await readImport()
      } catch (readError) {
        const failedRead: ImageOutcome = {
          kind: 'failed',
          step: 'read',
          error: readError,
          place: outcome.place,
        }
        say(imageFailure(failedRead, 'form'))
        return
      }
      // Any other state says itself why, in the place of the form.
      if (status !== 'ready') return
    }
    const captionTooLong =
      step === 'create' &&
      error?.status === 400 &&
      error.fieldErrors.some(
        ({ field, code }) => field === 'payload.caption' && code === 'TOO_LONG',
      )
    if (openNow.current && captionTooLong) {
      setCaptionRefused(true)
      sayQuietly(outcome)
      focusIfUnmoved('caption')
      return
    }
    say(imageFailure(outcome, 'form'))
  }

  async function save(crop: Crop, courseId: string, actions: PageActions) {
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
        ...(outcome.already
          ? alreadySaved(outcome)
          : { key: 'imports.region.image.saved' }),
        to: itemPath(outcome),
      })
      setOpen(false)
      reset()
      onSaved()
      return
    }
    if (outcome.kind === 'elsewhere' || outcome.kind === 'captionNotAdded') {
      setNote({
        ...(outcome.kind === 'elsewhere'
          ? alreadySaved(outcome)
          : {
              key: 'imports.region.image.captionNotAdded',
              values: { part: outcome.place.partTitle },
            }),
        to: itemPath(outcome),
      })
      focusIfUnmoved('save')
      return
    }
    readingNow.current = true
    setReading(true)
    await explain(outcome, actions)
    readingNow.current = false
    setReading(false)
  }

  return {
    open,
    caption,
    setCaption(next: string) {
      setCaption(next)
      setCaptionRefused(false)
    },
    captionRefused,
    regionRefused,
    reading,
    // As of now, for a press that may come before the next render.
    busy: () => readingNow.current,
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
    // `unavailable`: the import is gone or not ready. Only the messages already shown go;
    // one that lands with the import's answer is still to be said.
    close({ unavailable = false } = {}) {
      setOpen(false)
      if (!unavailable) return reset()
      setCaption('')
      setMissing(NOTHING_MISSING)
      setCaptionRefused(false)
      setRegionRefused(false)
      setAlert((now) => (now === shown.current.alert ? undefined : now))
      setNote((now) => (now === shown.current.note ? undefined : now))
    },
    save,
    clearMessages,
    clearRegionMessages,
    clearSaved: () => setSaved(undefined),
    clearMissing: () => setMissing(NOTHING_MISSING),
  }
}

export type RegionImageForm = ReturnType<typeof useRegionImageForm>
