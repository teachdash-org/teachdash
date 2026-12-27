import { createContext, use, useMemo } from 'react'
import { ItemTypesContext, type AnyItemTypeEntry } from '../registry'
import { wordlistEntry } from './entry'

// A course known to have no target language has a list of terms in place of the word list
// (web-item-wordlist R4). It is the same type with the same Editor and View, so that neither
// remounts when the course answers; they read the case from this context.
export const TermListContext = createContext(false)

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
  termList: boolean
}

// The one source of the fact and of the item types it gives, for every page that shows a
// lesson. `termList` is true only for a course that answered and has no target language.
export function useCourseItemTypes(termList: boolean): CourseItemTypes {
  const types = use(ItemTypesContext)
  return useMemo(
    () => ({
      termList,
      types: termList
        ? types.map((entry) =>
            entry.code === termListEntry.code ? termListEntry : entry,
          )
        : types,
    }),
    [types, termList],
  )
}
