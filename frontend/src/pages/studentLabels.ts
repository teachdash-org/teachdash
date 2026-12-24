// The label of a student option is the name; the email is added only where the name is
// repeated in the list.
export function studentLabels(
  students: { id: string; name: string; email?: string }[],
): Record<string, string> {
  const counts = new Map<string, number>()
  for (const student of students) {
    counts.set(student.name, (counts.get(student.name) ?? 0) + 1)
  }
  return Object.fromEntries(
    students.map((student) => [
      student.id,
      (counts.get(student.name) ?? 0) > 1 && student.email
        ? `${student.name} (${student.email})`
        : student.name,
    ]),
  )
}
