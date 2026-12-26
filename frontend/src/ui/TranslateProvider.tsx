import type { ReactNode } from 'react'
import { TranslateOfferedContext } from './translateContext'
import { TranslateControl, type Translation } from './TranslateControl'

export type { Translation }

// One per page. `translation` is `null` where nothing is offered (web-translate R1); it may
// appear later, and the items below are not remounted when it does. The button and the panel
// live in `TranslateControl`, so a selection re-renders no item.
export function TranslateProvider({
  translation,
  children,
}: {
  translation: Translation | null
  children: ReactNode
}) {
  return (
    <TranslateOfferedContext value={translation !== null}>
      {children}
      {translation && <TranslateControl translation={translation} />}
    </TranslateOfferedContext>
  )
}
