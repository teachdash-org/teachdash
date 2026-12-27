import { createContext } from 'react'

// True in a course known to have no target language (web-item-wordlist R4). In a module of its
// own: the Editor and the View read it, and `termList.ts` imports them through the entry.
export const TermListContext = createContext(false)
