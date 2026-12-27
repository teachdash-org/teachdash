import type { ReactNode } from 'react'
import { ItemTypesContext } from '../registry'
import type { CourseItemTypes } from './termList'
import { TermListContext } from './TermListContext'

// Stands at the same place whatever the course is: only its values change.
export function CourseItemTypesProvider({
  value,
  children,
}: {
  value: CourseItemTypes
  children: ReactNode
}) {
  return (
    <ItemTypesContext value={value.types}>
      <TermListContext value={value.termList}>{children}</TermListContext>
    </ItemTypesContext>
  )
}
