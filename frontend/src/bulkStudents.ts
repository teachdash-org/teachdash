// The pasted list of "Add several students": one student per line, name and email address in
// any order. Only the structure is checked here; the backend judges names and addresses.

export const BULK_MAX_LINES = 30

export type BulkStudent = {
  // The line of the text, from 1, blank lines counted.
  number: number
  // The line as typed.
  line: string
  name: string
  email: string
}

export type BulkProblem = {
  number: number
  // The line trimmed at its ends, as the message quotes it.
  text: string
} & (
  | { kind: 'noEmail' | 'twoEmails' | 'noName' }
  // `first`: the line that has the same address first.
  | { kind: 'duplicate'; first: number }
)

export type ParsedStudents = {
  // Meaningful only with no problem and not `tooMany`.
  students: BulkStudent[]
  problems: BulkProblem[]
  // The lines that are not blank.
  count: number
  tooMany: boolean
}

// What separates the parts of a line; `\s` includes a tab and a no-break space.
const SEPARATORS = /([\s,;<>]+)/

function cleanName(rest: string): string {
  return rest
    .replace(/^[\s,;<>]+|[\s,;<>]+$/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^"(.*)"$/, '$1')
    .trim()
}

export function parseStudentLines(text: string): ParsedStudents {
  const students: BulkStudent[] = []
  const problems: BulkProblem[] = []
  // The first line of each address, lower-cased.
  const seen = new Map<string, number>()
  let count = 0
  text.split(/\r?\n/).forEach((line, index) => {
    const quoted = line.trim()
    if (quoted === '') {
      return
    }
    count += 1
    const number = index + 1
    // Parts and separators alternate, the parts at the even places.
    const pieces = line.split(SEPARATORS)
    const emails = pieces.filter(
      (piece, at) => at % 2 === 0 && piece.includes('@'),
    )
    if (emails.length !== 1) {
      const kind = emails.length === 0 ? 'noEmail' : 'twoEmails'
      problems.push({ number, text: quoted, kind })
      return
    }
    const email = emails[0]
    const name = cleanName(
      pieces
        .filter((piece, at) => at % 2 !== 0 || !piece.includes('@'))
        .join(''),
    )
    const key = email.toLowerCase()
    const first = seen.get(key)
    if (first === undefined) {
      seen.set(key, number)
    }
    if (name === '') {
      problems.push({ number, text: quoted, kind: 'noName' })
    } else if (first !== undefined) {
      problems.push({ number, text: quoted, kind: 'duplicate', first })
    } else {
      students.push({ number, line, name, email })
    }
  })
  return { students, problems, count, tooMany: count > BULK_MAX_LINES }
}
