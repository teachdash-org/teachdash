// The messages of a list's row actions, kept per row (/admin and /teacher/students).

// A failure or a next-step text of a row action. An instruction outlives the view; `seq` orders
// the messages; `rowOnly` marks one that no longer shows above the list while its row is hidden.
export type Message = {
  text: string
  instruction?: boolean
  seq: number
  rowOnly?: boolean
}

// `rows` stand in their person's follow row; `noRow` has no row and stands above the list.
export type Messages = { rows: Record<string, Message>; noRow?: Message }

export const NO_MESSAGES: Messages = { rows: {} }

// The row whose message stands above the list: the latest of those whose row is not shown.
export function aboveTheList(
  rows: Messages['rows'],
  shownIds: ReadonlySet<string>,
): string | undefined {
  return Object.keys(rows)
    .filter((id) => !shownIds.has(id) && !rows[id].rowOnly)
    .sort((a, b) => rows[b].seq - rows[a].seq)[0]
}

// A row press removes what stands above the list and, unless it is a resend (`keepOwn`), the
// message of its own row. A hidden row's older message does not come up in its place.
export function afterPress(
  { rows }: Messages,
  id: string,
  keepOwn: boolean,
  shownIds: ReadonlySet<string>,
): Messages {
  const above = aboveTheList(rows, shownIds)
  const kept: Messages['rows'] = {}
  for (const [rowId, message] of Object.entries(rows)) {
    if (rowId !== above && (keepOwn || rowId !== id)) {
      kept[rowId] = shownIds.has(rowId)
        ? message
        : { ...message, rowOnly: true }
    }
  }
  return { rows: kept }
}

export function withoutRow(messages: Messages, id: string): Messages {
  const rows = { ...messages.rows }
  delete rows[id]
  return { ...messages, rows }
}
