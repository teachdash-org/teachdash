import { isBlank } from '../isBlank'
import { MAX_TEXT_LENGTH } from './limits'
import type { LabelPicturesContent } from './project'

// The answer of a picture labels item: one entry per picture in the stored order in every mode,
// the typed text (type) or the label's text (pick and drag), `null` for a picture with none
// (web-item-label-pictures R5 to R7).
export type Answer = (string | null)[]

const pictureCount = (content: LabelPicturesContent | undefined): number =>
  Array.isArray(content?.pictures) ? content.pictures.length : 0

const poolOf = (content: LabelPicturesContent | undefined): string[] =>
  Array.isArray(content?.labels)
    ? content.labels.filter((label) => typeof label === 'string')
    : []

// The one fit of a stored answer to the content (design.md D4), used by the View to show, by
// `check` to test and by the View to report: padded or cut to the picture count. Type keeps a
// text as stored; pick keeps a text only if it is exactly a label of the pool; drag keeps it
// only if an unused entry of the pool has exactly that text (the first unused one, in picture
// order, so repeating texts of a corrupt pool are consumed one for each picture). Anything
// else is `null`. Total over any input.
export function fit(
  answer: unknown,
  content: LabelPicturesContent | undefined,
): Answer {
  const given = Array.isArray(answer) ? answer : []
  const mode = content?.mode
  const pool = poolOf(content)
  const used = new Set<number>()
  return Array.from({ length: pictureCount(content) }, (_, index) => {
    const text: unknown = given[index]
    if (typeof text !== 'string') return null
    if (mode !== 'pick' && mode !== 'drag') return text
    if (mode === 'pick') return pool.includes(text) ? text : null
    const at = pool.findIndex((label, i) => label === text && !used.has(i))
    if (at === -1) return null
    used.add(at)
    return text
  })
}

// The pool entry each picture's text stands on in the drag mode (D4): the first entry with that
// exact text not used by an earlier picture, in picture order; `null` for a picture with no
// text or no such entry. Texts that repeat in a corrupt pool are consumed one for each picture.
export function placements(
  texts: readonly (string | null)[],
  labels: readonly string[],
): (number | null)[] {
  const used = new Set<number>()
  return texts.map((text) => {
    if (text === null) return null
    const at = labels.findIndex((label, i) => label === text && !used.has(i))
    if (at === -1) return null
    used.add(at)
    return at
  })
}

// `answer` is already what `fit` would give: the View then reports nothing.
export function fits(
  answer: unknown,
  content: LabelPicturesContent | undefined,
): boolean {
  if (!Array.isArray(answer)) return false
  const fitted = fit(answer, content)
  return (
    answer.length === fitted.length &&
    fitted.every((text, index) => text === answer[index])
  )
}

// A picture with no label: nothing or only blanks.
export const isUnlabelled = (text: string | null): boolean =>
  text === null || isBlank(text)

// The client check of the answer frame (R5-S3, R5-S5, R6-S3): `REQUIRED` for every unlabelled
// picture (after `fit`, so a pick or drag text outside the pool counts as none) and `TOO_LONG`
// for a typed text over 100 UTF-16 units counted raw, as the backend counts. Nothing when all
// pass. Never throws; `undefined` is `REQUIRED` for every picture.
export function check(
  value: Answer | undefined,
  content: LabelPicturesContent,
): Record<number, string[]> | undefined {
  const found: Record<number, string[]> = {}
  fit(value, content).forEach((text, index) => {
    if (isUnlabelled(text)) found[index] = ['REQUIRED']
    else if (text !== null && text.length > MAX_TEXT_LENGTH) {
      found[index] = ['TOO_LONG']
    }
  })
  return Object.keys(found).length > 0 ? found : undefined
}
