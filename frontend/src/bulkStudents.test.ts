import { expect, test } from 'vitest'
import { parseStudentLines } from './bulkStudents'

const students = (text: string) =>
  parseStudentLines(text).students.map(({ name, email }) => [name, email])

test.each(['\n', '\r\n'])(
  '[web-teacher-students/R9-S3] Every separator form is read, lines ending in %j',
  (end) => {
    const text = [
      'Anna Smith, anna@example.com',
      'boris@example.com;Boris Ivanov',
      'Carol White <carol@example.com>',
      'Dina Roe\tdina@example.com',
      'eve@example.com Eve Black',
      'Fred Fox<fred@example.com>',
    ].join(end)

    expect(students(text)).toEqual([
      ['Anna Smith', 'anna@example.com'],
      ['Boris Ivanov', 'boris@example.com'],
      ['Carol White', 'carol@example.com'],
      ['Dina Roe', 'dina@example.com'],
      ['Eve Black', 'eve@example.com'],
      ['Fred Fox', 'fred@example.com'],
    ])
    // The line as typed, without its line end.
    expect(parseStudentLines(text).students[0].line).toBe(
      'Anna Smith, anna@example.com',
    )
  },
)

test.each([
  ['Anna\tSmith\tanna@example.com', 'Anna Smith'],
  ['Boris\u00a0  Ivanov boris@example.com', 'Boris Ivanov'],
  ['Smith, Carol, carol@example.com', 'Smith, Carol'],
  ['<dina@example.com>; Dina Roe;', 'Dina Roe'],
  ['Eve, eve@example.com, Berlin', 'Eve, , Berlin'],
  ['"Fox, Gina" <gina@example.com>', 'Fox, Gina'],
  ['""Hal"" hal@example.com', '"Hal"'],
  ['Ivy "Ives ivy@example.com', 'Ivy "Ives'],
])('[web-teacher-students/R9-S4] The name of %j is %j', (line, name) => {
  expect(students(line).map(([found]) => found)).toEqual([name])
})

test('[web-teacher-students/R9-S5] Blank lines are not counted and are numbered', () => {
  const parsed = parseStudentLines(
    '\nAnna Smith, anna@example.com\n \t \nBoris Ivanov',
  )

  expect(parsed.count).toBe(2)
  expect(parsed.students.map((student) => student.number)).toEqual([2])
  expect(parsed.problems).toEqual([
    { number: 4, kind: 'noEmail', text: 'Boris Ivanov' },
  ])
})

test('[web-teacher-students/R9-S8] A duplicate ignores case and names the first line', () => {
  const parsed = parseStudentLines(
    'anna@example.com\nAnna ANNA@Example.com\n  Ann anna@example.com  ',
  )

  expect(parsed.problems).toEqual([
    { number: 1, kind: 'noName', text: 'anna@example.com' },
    { number: 2, kind: 'duplicate', first: 1, text: 'Anna ANNA@Example.com' },
    { number: 3, kind: 'duplicate', first: 1, text: 'Ann anna@example.com' },
  ])
})

test('[web-teacher-students/R9-S9] One problem for one line, emails before the name', () => {
  const parsed = parseStudentLines(
    ',\na@example.com b@example.com\nAnna anna@example.com\nanna@example.com',
  )

  expect(parsed.problems.map(({ number, kind }) => [number, kind])).toEqual([
    [1, 'noEmail'],
    [2, 'twoEmails'],
    [4, 'noName'],
  ])
})

test.each([
  [30, false],
  [31, true],
])('[web-teacher-students/R9-S10] %i lines: too many %s', (lines, tooMany) => {
  const text = Array.from(
    { length: lines },
    (_, index) => `Anna a${index}@example.com\n`,
  ).join('\n')

  const parsed = parseStudentLines(text)

  expect(parsed.count).toBe(lines)
  expect(parsed.tooMany).toBe(tooMany)
  expect(parsed.problems).toEqual([])
})
