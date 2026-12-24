import { apiRequest } from './client'
import { toUser } from './toUser'
import type { User } from '../auth/AuthProvider'

// Without a native language the field is left out of the request.
export type ProfileUpdate = {
  name: string
  timeZone: string
  nativeLanguage?: string
}
export type PasswordChange = { currentPassword: string; newPassword: string }

export async function updateProfile(update: ProfileUpdate): Promise<User> {
  const response = await apiRequest('me', { method: 'PATCH', body: update })
  return toUser(await response.json())
}

// The backend answers 204 with no body, so none is parsed.
export async function changePassword(change: PasswordChange): Promise<void> {
  await apiRequest('me/password', { method: 'POST', body: change })
}
