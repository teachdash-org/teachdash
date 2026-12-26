// What the upload controls share for a pasted or dropped file.
import type { DragEvent } from 'react'

// A paste that a control took or ignored as its own: the page-wide listener of another
// control does not take it again.
export const handledPastes = new WeakSet<Event>()

export function isEditable(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

// A clipboard image often has no name: it is called `screenshot`.
export function withName(file: File) {
  if (file.name !== '') return file
  const extension = EXTENSIONS[file.type] ?? 'png'
  return new File([file], `screenshot.${extension}`, { type: file.type })
}

export function hasFiles(event: DragEvent) {
  return Array.from(event.dataTransfer.types).includes('Files')
}
