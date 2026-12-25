// The tile of the photo list (design.md decision 4).

// How an upload failed; the tile's message and its buttons follow from it.
export type FailKind =
  'network' | 'generic' | 'tooLarge' | 'quota' | 'unsupported' | 'invalid'
export type Failure = { kind: FailKind; limitBytes?: number }

// A network failure and any status the table does not name can be tried again; the others
// (and a 400 at `mediaIds[i]`) cannot be helped by a retry.
export const retryable = (failure: Failure) =>
  failure.kind === 'network' || failure.kind === 'generic'

export type Tile = {
  key: number
  state: 'preparing' | 'uploading' | 'uploaded' | 'failed' | 'rejected'
  // 0 to 100.
  progress: number
  mediaId?: string
  // The object URL of a fresh photo's prepared blob; none for a stored photo (its file is read
  // from the server) or before the photo is prepared.
  thumb?: string
  stored?: boolean
  // The place of a stored photo in the stored array (see `storedTiles`).
  at?: number
  failure?: Failure
}

export type ButtonName = 'cancel' | 'remove' | 'retry'
