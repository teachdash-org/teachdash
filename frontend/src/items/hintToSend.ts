// The hint a typed text asks for: none for a text of Unicode White_Space alone (items R13),
// else the text exactly as typed.
export function hintToSend(text: string): string | null {
  return /^\p{White_Space}*$/u.test(text) ? null : text
}
