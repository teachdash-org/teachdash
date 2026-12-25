import { MAX_TEXT_LENGTH } from './limits'

// The text of a unit error of the answer mode (design.md decision 5): `REQUIRED` and `TOO_LONG`
// have their own texts; `INVALID_FORMAT`, `INVALID_TYPE` and a code with no `fieldErrors` text
// read the not-valid text; any other code reads `fieldErrors.<code>`. Not the Editor's
// `messages.ts`, which has another contract.
export type UnitMessage = { key: string; values: Record<string, number> }

export function unitMessage(
  code: string,
  hasKey: (key: string) => boolean,
): UnitMessage {
  const own = (name: string): UnitMessage => ({
    key: `items.labelPictures.unitErrors.${name}`,
    values: name === 'TOO_LONG' ? { max: MAX_TEXT_LENGTH } : {},
  })
  if (code === 'REQUIRED' || code === 'TOO_LONG') return own(code)
  if (
    code === 'INVALID_FORMAT' ||
    code === 'INVALID_TYPE' ||
    !hasKey(`fieldErrors.${code}`)
  ) {
    return own('invalid')
  }
  return { key: `fieldErrors.${code}`, values: {} }
}
