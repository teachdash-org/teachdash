import type { TFunction } from 'i18next'

// "English – Russian": two language names and a dash, no words of its own to translate.
export function languagePair(
  t: TFunction,
  sourceLanguage: string,
  translationLanguage: string,
) {
  const language = (code: string) =>
    t(`languages.${code}`, { defaultValue: code })
  return `${language(sourceLanguage)} – ${language(translationLanguage)}`
}
