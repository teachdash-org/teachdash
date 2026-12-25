import type { TFunction } from 'i18next'
import { catalogueRow } from '../items/catalogue'

// What an answered item is called on the teacher's results page: the snapshot title, else the
// catalogue name of the type, else "Other item" (web-course-students R6-S4).
export function itemHeading(type: string, title: string | null, t: TFunction) {
  return title !== null && title !== ''
    ? title
    : t(catalogueRow(type)?.names.full ?? 'items.types.other.full')
}

// The id of an answered item's heading, and the hash of a link to it.
export const answerAnchor = (itemId: string) => `answer-${itemId}`
