import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import type { ExtractedDraft } from '../api/imports'
import { createItem } from '../api/items'
import type { EditorCheck } from '../items/registry'
import type { SaveErrors } from '../ui/EditorPane'
import { useDraftPlace } from './useDraftPlace'
import {
  alreadySaved,
  imageFailure,
  isTargetGone,
  itemPath,
  lessonPath,
  type Message,
} from './regionMessages'
import type {
  Crop,
  ImageOutcome,
  RegionImage,
  SavedImage,
} from './useRegionImage'
import { normaliseTitle } from './useItemDraft'
import { saveErrorsFor, withUnshownBanner } from './saveErrors'

// The course of a draft, as it was when the draft was asked for.
export type DraftCourse = {
  id: string
  title: string
  // The content language of the course.
  lang: string
}

export type RegionDraft = {
  // Tells one draft from the next.
  number: number
  course: DraftCourse
  type: string
  title: string
  payload: unknown
  // The model proposed the answers.
  suggested: boolean
  // The answers are printed in the region, so an image of it shows them.
  answersPrinted: boolean
  // The region the draft was asked for.
  crop: Crop
  // The checkbox that saves the region as an image before the exercise.
  alsoImage: boolean
}

export type Missing = { lesson?: boolean; part?: boolean }

// What a Save said: `then` is a second sentence.
type Saved = Message & { then?: string; to: string }

// The unsaved draft of a region, its lesson and part, and the Save that creates the item.
export function useRegionDraft({
  image,
  address,
  onCourseGone,
  onImageLine,
  onSaved,
}: {
  image: RegionImage
  address: { lessonId: string | null; partId: string | null }
  onCourseGone: (courseId: string) => void
  // The status line of the saved image has appeared, or gone.
  onImageLine: (image: SavedImage | undefined) => void
  onSaved: () => void
}) {
  const [draft, setDraft] = useState<RegionDraft>()
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<SaveErrors>()
  const [missing, setMissing] = useState<Missing>({})
  const [imageBanner, setImageBanner] = useState<Message>()
  // The saved image as it was when "Save" was pressed: a running save changes no line.
  const [imageAtPress, setImageAtPress] = useState<SavedImage>()
  // The lesson of a request whose outcome is unknown, and what the last save said.
  const [maybeAt, setMaybeAt] = useState<string>()
  const [saved, setSaved] = useState<Saved>()
  // Counts the failed saves that have to put focus back.
  const [failure, setFailure] = useState<{
    form: HTMLFormElement
    pressedFrom: Element | null
  }>()
  const place = useDraftPlace(address, onCourseGone, (courseId, isGone) => {
    if (!image.dropGone(courseId, isGone)) return
    setDraft((current) => current && { ...current, alsoImage: true })
    onImageLine(undefined)
  })
  const lessonSelect = useRef<HTMLSelectElement>(null)
  const partSelect = useRef<HTMLSelectElement>(null)
  const drafts = useRef(0)
  // Set before the first `await`, so a double press sends one request.
  const inFlight = useRef(false)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // The effects of the form, which focus an invalid field, have run before this one.
  useEffect(() => {
    if (!failure) return
    const { form, pressedFrom } = failure
    const active = document.activeElement
    if (active !== document.body && active !== pressedFrom) return
    const target =
      form.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      form.querySelector<HTMLElement>('button[type="submit"]')
    target?.focus()
  }, [failure])

  function open(extracted: ExtractedDraft, course: DraftCourse, crop: Crop) {
    drafts.current += 1
    setDraft({
      number: drafts.current,
      course,
      type: extracted.type,
      title: extracted.title ?? '',
      payload: extracted.payload,
      suggested: extracted.answerSource === 'suggested',
      answersPrinted: extracted.answerSource === 'page',
      crop,
      alsoImage: false,
    })
    setErrors(undefined)
    setMissing({})
    setMaybeAt(undefined)
    setFailure(undefined)
    setSaved(undefined)
    place.open(course.id)
  }

  async function save(form: HTMLFormElement, check?: EditorCheck) {
    if (!draft || inFlight.current || image.busy()) return
    const found = check?.()
    if (found && Object.keys(found).length > 0) {
      setErrors({ payload: found })
      return
    }
    const { lessonId, partId } = place
    setMissing({ lesson: !lessonId, part: !!lessonId && !partId })
    if (!lessonId || !partId) {
      ;(lessonId ? partSelect : lessonSelect).current?.focus()
      return
    }
    const courseId = draft.course.id
    const partTitle =
      place.parts.items.find((part) => part.id === partId)?.title ?? ''
    const before = image.saved[courseId]
    const pressedFrom = document.activeElement
    inFlight.current = true
    setSaving(true)
    setImageAtPress(before)
    setErrors(undefined)
    setImageBanner(undefined)
    setMaybeAt(undefined)
    setFailure(undefined)

    // Ends a save that did not create the exercise.
    function fail() {
      inFlight.current = false
      setSaving(false)
      const now = image.savedIn(courseId)
      if (now && !before) onImageLine(now)
      setFailure({ form, pressedFrom })
    }

    // Stays undefined for a save of the exercise alone.
    let savedImage: Extract<ImageOutcome, { kind: 'saved' }> | undefined
    if (draft.alsoImage || before) {
      const outcome = await image.run(
        draft.crop,
        { courseId, lessonId, partId, partTitle },
        { kind: 'draft' },
      )
      if (!mounted.current) return
      if (outcome.kind !== 'saved') {
        if (isTargetGone(outcome)) {
          await place.reread()
          if (!mounted.current) return
        } else {
          const message = imageFailure(outcome, 'draft')
          setErrors({ payload: {}, banner: message.key })
          setImageBanner(message)
        }
        fail()
        return
      }
      savedImage = outcome
    }

    let id: string | undefined
    let caught: unknown
    try {
      const item = await createItem(
        courseId,
        lessonId,
        partId,
        draft.type,
        draft.payload,
        normaliseTitle(draft.title),
      )
      id = item.id
    } catch (error) {
      caught = error
    }
    if (!mounted.current) return
    const status = caught instanceof ApiError ? caught.status : undefined
    // The save stays busy until the lists are read again.
    if (status === 404) await place.reread()
    if (!mounted.current) return
    if (id !== undefined) {
      inFlight.current = false
      setSaving(false)
      setDraft(undefined)
      setSaved({
        ...(!savedImage || savedImage.absent
          ? { key: 'imports.region.saved' }
          : savedImage.inChosenPart
            ? { key: 'imports.region.image.bothSaved' }
            : { ...alreadySaved(savedImage), then: 'imports.region.saved' }),
        to: itemPath({
          place: { courseId, lessonId, partId, partTitle },
          itemId: id,
        }),
      })
      onSaved()
      return
    }
    if (status !== 404) {
      if (status !== undefined && status >= 400 && status < 500) {
        setErrors(saveErrorsFor(caught))
      } else {
        // The item may exist: the backend has no key that makes a second request safe.
        setErrors({ payload: {}, banner: 'imports.region.maybeSaved' })
        setMaybeAt(lessonPath(courseId, lessonId))
      }
    }
    fail()
  }

  // The status line that stands in place of the checkbox.
  const imageLine = saving
    ? imageAtPress
    : draft && image.saved[draft.course.id]

  return {
    draft,
    saving,
    errors,
    imageBanner,
    missing,
    maybeAt,
    imageLine,
    savingImage: saving && !imageLine && draft?.alsoImage === true,
    saved,
    place,
    lessonSelect,
    partSelect,
    open,
    save,
    setAlsoImage: (alsoImage: boolean) =>
      setDraft((current) => current && { ...current, alsoImage }),
    setTitle: (title: string) =>
      setDraft((current) => current && { ...current, title }),
    setPayload: (payload: unknown) =>
      setDraft((current) => current && { ...current, payload }),
    discard() {
      setDraft(undefined)
      setErrors(undefined)
      setMaybeAt(undefined)
    },
    clearSaved: () => setSaved(undefined),
    clearMissing: () => setMissing({}),
    showUnshown: () =>
      setErrors((current) =>
        current && current.banner === undefined
          ? withUnshownBanner(current)
          : current,
      ),
  }
}

export type RegionDraftState = ReturnType<typeof useRegionDraft>
