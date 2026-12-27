// The limits of a matching payload as the backend states them (item-matching R2). They serve
// only the text of a message, the hint, the counter, the disabled states of the Editor and the
// repeat rule of its check: the client compares no pair count with them to refuse a Save, and
// no text length either, since a limit is checked by the backend alone.
export const MAX_PAIRS = 25
export const MIN_PAIRS = 2
export const MAX_LEFT_LENGTH = 100
export const MAX_RIGHT_LENGTH = 500
export const MAX_EXTRA_RIGHTS = 10
