// The answer of a voice recording item as the answer frame holds it (design.md decision 6):
// `{mediaId}` once a recording is attached (or stored), `{pending: true}` while a recording is
// asked for, made, reviewed or uploaded, `null` when nothing is attached.
export type VoiceRecordingAnswer = {
  mediaId?: string
  pending?: true
} | null

// The client check run before a send: `REQUIRED` for no attachment, `NOT_ATTACHED` for a
// recording that is not attached yet, nothing for an attached one; total over any value.
export function voiceRecordingCheck(
  value: unknown,
): Readonly<Record<number, readonly string[]>> | undefined {
  const fields =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {}
  if (typeof fields.mediaId === 'string') return undefined
  return { 0: [fields.pending === true ? 'NOT_ATTACHED' : 'REQUIRED'] }
}
