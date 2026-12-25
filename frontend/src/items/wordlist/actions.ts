import { createContext } from 'react'
import type { AddedWords, WordsToAdd } from '../../api/studentLessons'

export type WordlistAdd = {
  add: (words: WordsToAdd) => Promise<AddedWords>
  // Reads the lesson again, for a list that changed or is gone.
  reload: () => Promise<unknown>
}

// Given where the View offers the add actions: the student's lesson page. The teacher's
// preview page and the editor's box provide nothing, so they show the list alone
// (web-item-wordlist R2).
export const WordlistActions = createContext<WordlistAdd | null>(null)
