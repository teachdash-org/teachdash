import { createContext } from 'react'

// What is known of the course's target language: 'terms' it has none (web-item-wordlist R4),
// 'words' it has one, 'unknown' its request is loading or failed, or the course is not in the
// answer. Only 'terms' changes the look. In a module of its own: the Editor and the View read
// it, and `termList.ts` imports them through the entry.
export type ListCase = 'unknown' | 'words' | 'terms'

export const TermListContext = createContext<ListCase>('unknown')
