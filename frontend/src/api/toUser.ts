import type { User } from '../auth/AuthProvider'
import { toId } from './toId'

// Rejects only what makes a user unusable: a check stricter than the backend would lock a
// signed-in person out. `name` labels the account menu.
export function toUser(value: unknown): User {
  const user = value as Record<string, unknown> | null | undefined
  const id = toId(user?.id)
  const role = user?.role
  if (
    id === undefined ||
    (role !== 'ADMIN' && role !== 'TEACHER' && role !== 'STUDENT') ||
    typeof user?.name !== 'string'
  ) {
    throw new Error('Response is not a user')
  }
  const { name, email, timeZone, nativeLanguage } = user
  return {
    id,
    name,
    email: typeof email === 'string' ? email : '',
    role,
    timeZone: typeof timeZone === 'string' ? timeZone : '',
    ...(typeof nativeLanguage === 'string' && nativeLanguage !== ''
      ? { nativeLanguage }
      : {}),
  }
}
