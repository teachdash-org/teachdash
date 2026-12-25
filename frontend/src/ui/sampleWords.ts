// The word for "apple" in each content language of `languages.*`, for an example that pairs
// a course's language with the reader's. A language with no word gets no example. Serbian is
// in Cyrillic, the default script of `lang="sr"`.
export const sampleWords: Partial<Record<string, string>> = {
  de: 'Apfel',
  en: 'apple',
  es: 'manzana',
  fr: 'pomme',
  it: 'mela',
  pl: 'jabłko',
  pt: 'maçã',
  ru: 'яблоко',
  sr: 'јабука',
  uk: 'яблуко',
}
