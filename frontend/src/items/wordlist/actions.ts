import { createContext } from 'react'

// `true` where the View offers the add actions: the student's lesson page. The teacher's
// preview page and the editor's box provide nothing, so they show the list alone
// (web-item-wordlist R2).
export const WordlistActions = createContext(false)
