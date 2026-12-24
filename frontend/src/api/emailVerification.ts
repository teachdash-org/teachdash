import { apiRequest } from './client'

// Public: confirms the address of a join with the emailed token, which works once. Any
// success is a new session, so a body that cannot be read only loses the teacher's name ('').
export async function sendEmailVerification(token: string): Promise<string> {
  const response = await apiRequest('email-verifications', {
    method: 'POST',
    body: { token },
    sessionCheck: false,
  })
  try {
    const body = (await response.json()) as { teacherName?: unknown } | null
    return typeof body?.teacherName === 'string' ? body.teacherName : ''
  } catch {
    return ''
  }
}
