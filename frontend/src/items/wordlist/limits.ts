// The limits of a word list as the backend states them (item-wordlist R2). They serve only the
// hint, the counters and the disabled states of the Editor: the client refuses no Save.
export const MAX_WORDS = 50
export const MAX_WORD_LENGTH = 100
export const MAX_TRANSLATION_LENGTH = 200
// The definition of a term list (web-item-wordlist R4).
export const MAX_DEFINITION_LENGTH = 500

// The lengths from which a field shows its character counter.
export const WORD_COUNTER_FROM = 80
export const TRANSLATION_COUNTER_FROM = 160
export const DEFINITION_COUNTER_FROM = 400
