import type { TFunction } from 'i18next'

// The texts of an import of one kind.
export type ImportTexts = {
  added: (count: number) => string
  skipped: (count: number) => string
  // The entries would take the dictionary over its limit.
  full: string
  // The reason of a rejected line, by the backend's `field:code`, and for any other one.
  reasons: Partial<Record<string, string>> & { unknown: string }
  // Where the added entries are.
  under: (course: string) => string
}

// What the page and the add and import dialogs say for the courses offered, or for the
// chosen course.
export type CourseTexts = {
  addAction: string
  empty: string
  // Why "Import" and "Add" are disabled for a deactivated student.
  deactivatedHint?: string
  addTitle: string
  // The labels of the add dialog, and of the edit dialog of this kind.
  fields: { text: string; translation: string; context: string }
  importTitle: string
  importText: string
  importHint: string
}

// What is said of an entry of one kind.
export type EntryTexts = CourseTexts & {
  editTitle: string
  deleteBody: string
  deleteKeep: string
  deleteConfirm: string
  gone: string
  added: (word: string, course: string) => string
  // The add and edit dialogs' own message for a refusal code.
  errors?: Partial<Record<string, string>>
  importTexts: ImportTexts
}

// `BOTH` is for courses of both kinds with none chosen.
export type KindTexts = {
  WORD: EntryTexts
  TERM: EntryTexts
  BOTH: CourseTexts
}

// The student's texts; the teacher's page replaces those it says in its own words.
export function studentKindTexts(t: TFunction): KindTexts {
  const skipped = (count: number) => t('vocabulary.import.skipped', { count })
  const format = t('vocabulary.import.reasons.format')
  const unknown = t('vocabulary.import.reasons.unknown')
  return {
    WORD: {
      addAction: t('vocabulary.add.action'),
      empty: t('vocabulary.empty'),
      addTitle: t('vocabulary.add.title'),
      fields: {
        text: t('vocabulary.form.word'),
        translation: t('vocabulary.form.translation'),
        context: t('vocabulary.form.context'),
      },
      importTitle: t('vocabulary.import.title'),
      importText: t('vocabulary.import.text'),
      importHint: t('vocabulary.import.hint'),
      editTitle: t('vocabulary.edit.title'),
      deleteBody: t('vocabulary.delete.body'),
      deleteKeep: t('vocabulary.delete.keep'),
      deleteConfirm: t('vocabulary.delete.confirm'),
      gone: t('vocabulary.errors.gone'),
      added: (word) => t('vocabulary.added', { word }),
      importTexts: {
        added: (count) => t('vocabulary.import.added', { count }),
        skipped,
        full: t('vocabulary.import.full'),
        reasons: {
          'line:INVALID_FORMAT': format,
          'text:REQUIRED': t('vocabulary.import.reasons.noWord'),
          'translation:REQUIRED': t('vocabulary.import.reasons.noTranslation'),
          'text:TOO_LONG': t('vocabulary.import.reasons.longWord'),
          'translation:TOO_LONG': t(
            'vocabulary.import.reasons.longTranslation',
          ),
          unknown,
        },
        under: () => t('vocabulary.import.otherWords'),
      },
    },
    TERM: {
      addAction: t('vocabulary.add.actionTerm'),
      empty: t('vocabulary.emptyTerms'),
      addTitle: t('vocabulary.add.titleTerm'),
      fields: {
        text: t('vocabulary.form.term'),
        translation: t('vocabulary.form.definition'),
        context: t('vocabulary.form.example'),
      },
      importTitle: t('vocabulary.import.titleTerm'),
      importText: t('vocabulary.import.textTerm'),
      importHint: t('vocabulary.import.hintTerm'),
      editTitle: t('vocabulary.edit.titleTerm'),
      deleteBody: t('vocabulary.delete.bodyTerm'),
      deleteKeep: t('vocabulary.delete.keepTerm'),
      deleteConfirm: t('vocabulary.delete.confirmTerm'),
      gone: t('vocabulary.errors.goneTerm'),
      added: (word, course) => t('vocabulary.addedTerm', { word, course }),
      errors: {
        DUPLICATE_ENTRY: t('vocabulary.errors.duplicateTerm'),
        VOCABULARY_LIMIT_REACHED: t('vocabulary.errors.fullTerm'),
      },
      importTexts: {
        added: (count) => t('vocabulary.import.addedTerm', { count }),
        skipped,
        full: t('vocabulary.import.fullTerm'),
        reasons: {
          'line:INVALID_FORMAT': format,
          'text:REQUIRED': t('vocabulary.import.reasons.noTerm'),
          'translation:REQUIRED': t('vocabulary.import.reasons.noDefinition'),
          'text:TOO_LONG': t('vocabulary.import.reasons.longTerm'),
          'translation:TOO_LONG': t('vocabulary.import.reasons.longDefinition'),
          unknown,
        },
        under: (course) => t('vocabulary.import.underCourse', { course }),
      },
    },
    BOTH: {
      addAction: t('vocabulary.add.actionBoth'),
      empty: t('vocabulary.emptyBoth'),
      addTitle: t('vocabulary.add.titleBoth'),
      fields: {
        text: t('vocabulary.form.wordOrTerm'),
        translation: t('vocabulary.form.translationOrDefinition'),
        context: t('vocabulary.form.sentence'),
      },
      importTitle: t('vocabulary.import.titleBoth'),
      importText: t('vocabulary.import.textBoth'),
      importHint: t('vocabulary.import.hintBoth'),
    },
  }
}
