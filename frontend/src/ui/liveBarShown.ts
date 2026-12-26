import { createContext } from 'react'

// How the student's live lesson bar tells the frame that it is shown.
export const LiveBarShown = createContext<(shown: boolean) => void>(() => {})
