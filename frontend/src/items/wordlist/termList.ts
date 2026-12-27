import { use, useMemo } from 'react'
import { ItemTypesContext, type AnyItemTypeEntry } from '../registry'
import { wordlistEntry } from './entry'
import type { ListCase } from './TermListContext'

// A course known to have no target language has a list of terms in place of the word list
// (web-item-wordlist R4). It is the same type with the same Editor and View, so that neither
// remounts when the course answers; they read the case from `TermListContext`.
// Its names are not the catalogue's (web-content-items R12).
export const termListEntry: typeof wordlistEntry = {
  ...wordlistEntry,
  names: {
    short: 'items.types.termList.short',
    full: 'items.types.termList.full',
    description: 'items.types.termList.description',
  },
  needsTargetLanguage: false,
  // No `translationLanguage` key: a list of terms has no language to start with.
  draftPayload: () => ({ words: [{ word: '', translation: '' }] }),
}

export type CourseItemTypes = {
  types: readonly AnyItemTypeEntry[]
  termList: ListCase
}

// The one source of the fact and of the item types it gives, for every page that shows a
// lesson. It takes the course's target language: null when the course answered that it has
// none, undefined while the course is not known.
export function useCourseItemTypes(
  targetLanguage: string | null | undefined,
): CourseItemTypes {
  const types = use(ItemTypesContext)
  const termList: ListCase =
    targetLanguage === null
      ? 'terms'
      : targetLanguage === undefined
        ? 'unknown'
        : 'words'
  return useMemo(
    () => ({
      termList,
      types:
        termList === 'terms'
          ? types.map((entry) =>
              entry.code === termListEntry.code ? termListEntry : entry,
            )
          : types,
    }),
    [types, termList],
  )
}
