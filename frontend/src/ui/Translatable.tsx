import { cloneElement, use, useState, type ReactElement } from 'react'
import { TranslateMarkContext } from './translateContext'

// Not `useId`: every mark would take one of React's ids, on pages that offer nothing too.
let marks = 0
const nextMark = () => `mark-${(marks += 1)}`

// Marks one element that renders exactly one stored string, so a selection in it can be
// translated (web-translate R1). The child is a DOM element, or a component that passes
// `data-translate` to its root. The shape is the same with and without a provider, so the
// element is never remounted when the provider appears.
export function Translatable({ children }: { children: ReactElement }) {
  const [id] = useState(nextMark)
  const after = use(TranslateMarkContext)
  return (
    <>
      {after === null
        ? children
        : cloneElement(
            children as ReactElement<{ 'data-translate'?: string }>,
            {
              'data-translate': id,
            },
          )}
      {after?.(id)}
    </>
  )
}
