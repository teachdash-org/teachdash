import { createContext } from 'react'

// The limit of attempts of the saved item whose type's Editor is shown: `set` while one is stored
// or typed, `clear` puts the typed one back to the stored one. A local draft and the import region
// have none. A context, not a prop of `EditorProps`, whose shape every type shares.
export const AttemptLimitContext = createContext<
  { set: boolean; clear: () => void } | undefined
>(undefined)
