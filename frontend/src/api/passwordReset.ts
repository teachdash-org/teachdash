import { apiRequest, discardBody } from './client'

// Asks for a reset link by email. Only a 202 means the request was taken, and nothing in
// its answer is read, so nothing from a response can reach the page.
export async function requestPasswordReset(email: string): Promise<void> {
  const response = await apiRequest('password-resets', {
    method: 'POST',
    body: { email },
  })
  discardBody(response)
  if (response.status !== 202) {
    throw new Error('The reset request was not accepted')
  }
}
