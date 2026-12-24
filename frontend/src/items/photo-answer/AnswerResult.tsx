import type { ComponentType } from 'react'
import type { AnswerResultProps } from '../registry'
import type { PhotoAnswer } from './check'
import type { PhotoAnswerContent } from './project'

// Completed in group 6 (the viewer of the sent photos).
export const PhotoAnswerResult: ComponentType<
  AnswerResultProps<PhotoAnswerContent, PhotoAnswer>
> = () => null
