import { expect, test } from 'vitest'
import { leaves } from './bundleTools'
import en from './en.json'
import ru from './ru.json'

const BUSY_KEYS = [
  'login.submitting',
  'forgotPassword.submitting',
  'setPassword.submitting',
  'profile.saving',
  'profile.changingPassword',
  'adminTeachers.create.submitting',
  'adminTeachers.deactivate.confirming',
  'adminTeachers.busy.inviteLink',
  'adminTeachers.busy.resetLink',
  'adminTeachers.busy.reactivate',
  'items.adding',
  'items.delete.confirming',
  'studentLesson.sending',
  'studentLesson.checking',
  'homeworkPage.saving',
  'homeworkPage.sending',
  'homeworkReview.dialog.returning',
  'homeworkReview.dialog.completing',
  'header.loggingOut',
  'mailedLink.sending',
  'emailCorrect.saving',
  'vocabulary.import.submitting',
  'imports.delete.confirming',
  'live.end.confirming',
  'live.start.starting',
  'live.start.opening',
  'live.add.adding',
  'live.follow.sending',
  'imports.region.getting',
  'imports.pages.submitting',
  'imports.pages.stopping',
  'studentLookup.searching',
  'studentLookup.sending',
]

const enLeaves = new Map(leaves(en))
const ruLeaves = new Map(leaves(ru))

test('[web-client/R29-S5] The busy labels exist in both languages, end with the single ellipsis and differ between languages', () => {
  for (const key of BUSY_KEYS) {
    const english = enLeaves.get(key)
    const russian = ruLeaves.get(key)
    for (const [language, text] of [
      ['en', english],
      ['ru', russian],
    ] as const) {
      expect(text, `${language} ${key}`).toBeTruthy()
      expect(text!.endsWith('…'), `${language} ${key}`).toBe(true)
      expect(text!.endsWith('...'), `${language} ${key}`).toBe(false)
      expect(text!.indexOf('…'), `${language} ${key}`).toBe(text!.length - 1)
    }
    expect(russian, key).not.toBe(english)
  }
})

test('[web-client/R29-S5] A busy label mirrors the name of the idle action it replaces', () => {
  expect(en.adminTeachers.busy.inviteLink).toBe('Creating invite link…')
  expect(en.adminTeachers.busy.resetLink).toBe('Creating reset link…')
  expect(ru.adminTeachers.busy.resetLink).toBe('Создание ссылки для сброса…')
  expect(ru.adminTeachers.busy.reactivate).toBe('Повторная активация…')
  expect(ru.setPassword.submitting).toBe('Сохранение пароля…')
})

test('[web-course-students/R1-S16] The assign and unassign busy labels are nouns that end with the single ellipsis', () => {
  const keys = [
    'courseStudents.assignDialog.submitting',
    'courseStudents.unassign.confirming',
  ]
  for (const key of keys) {
    const english = enLeaves.get(key)
    const russian = ruLeaves.get(key)
    for (const text of [english, russian]) {
      expect(text, key).toBeTruthy()
      expect(text!.indexOf('…'), key).toBe(text!.length - 1)
      expect(text!.endsWith('...'), key).toBe(false)
    }
    expect(russian, key).not.toBe(english)
  }
  expect(ru.courseStudents.assignDialog.submitting).toBe('Прикрепление…')
  expect(ru.courseStudents.unassign.confirming).toBe('Открепление…')
})

test('[web-course-students/R4-S1] The pending statuses of the lessons page are nouns with one closing ellipsis, in both languages', () => {
  for (const key of ['lessonAccess.opening', 'lessonAccess.closing']) {
    const english = enLeaves.get(key)
    const russian = ruLeaves.get(key)
    for (const text of [english, russian]) {
      expect(text, key).toBeTruthy()
      expect(text!.indexOf('…'), key).toBe(text!.length - 1)
      expect(text!.endsWith('...'), key).toBe(false)
    }
    expect(russian, key).not.toBe(english)
  }
  expect(ru.lessonAccess.opening).toBe('Открытие урока: {{title}}…')
  expect(ru.lessonAccess.closing).toBe('Закрытие урока: {{title}}…')
})

// The strings of the item editor (design.md "Copy" of #119), in `en` and `ru`.
const NBSP = ' '
const ITEM_EDITOR_COPY: Record<string, [string, string]> = {
  'items.editor.titleLabel': ['Title (optional)', 'Название (необязательно)'],
  'items.editor.titleErrors.TOO_LONG': [
    'The title is too long: at most 200 characters.',
    `Название слишком длинное: не больше 200${NBSP}символов.`,
  ],
  'items.editor.titleErrors.INVALID_FORMAT': [
    'Use at least one letter or digit in the title.',
    'Добавьте в название хотя бы одну букву или цифру.',
  ],
  'items.theory.textLabel': ['Text', 'Текст'],
  'items.theory.errors.REQUIRED': ['Enter the text.', 'Введите текст.'],
  'items.theory.errors.TOO_LONG': [
    'The text is too long: at most 20,000 characters.',
    `Текст слишком длинный: не больше 20${NBSP}000${NBSP}символов.`,
  ],
  'items.editor.save': ['Save', 'Сохранить'],
  'items.editor.saving': ['Saving…', 'Сохранение…'],
  'items.editor.discard': ['Discard', 'Сбросить'],
  'items.editor.note.saved': ['Saved', 'Сохранено'],
  'items.editor.note.unsaved': [
    'Unsaved changes',
    'Есть несохранённые изменения',
  ],
  'items.editor.note.busy': [
    'Wait for the upload to finish',
    'Дождитесь окончания загрузки',
  ],
  'items.editor.saved': ['Changes saved.', 'Изменения сохранены.'],
  'items.editor.preview.heading': [
    'How students see it',
    'Как это увидят ученики',
  ],
  'items.editor.preview.empty': [
    'The text appears here as students will see it.',
    'Здесь появится текст так, как его увидят ученики.',
  ],
  'items.editor.conflict.message': [
    'This item was changed after you opened it, for example in another tab or on another device. Save again to replace that change with your text, or load the saved version.',
    'Этот элемент изменили после того, как вы его открыли, например в другой вкладке или на другом устройстве. Сохраните ещё раз, чтобы заменить те изменения вашим текстом, или загрузите сохранённую версию.',
  ],
  'items.editor.conflict.saveAgain': ['Save again', 'Сохранить ещё раз'],
  'items.editor.conflict.load': [
    'Load saved version',
    'Загрузить сохранённую версию',
  ],
  'items.editor.conflict.reloadFailed': [
    'The saved version could not be loaded.',
    'Не удалось загрузить сохранённую версию.',
  ],
  'items.editor.gone.message': [
    'This item no longer exists, so the changes cannot be saved. Copy the text if you need it.',
    'Этого элемента больше нет, поэтому изменения нельзя сохранить. Скопируйте текст, если он вам нужен.',
  ],
  'items.editor.gone.close': ['Close item', 'Закрыть элемент'],
  'items.discard.title': ['Discard changes?', 'Сбросить изменения?'],
  'items.discard.body': [
    'The unsaved changes to this item will be lost.',
    'Несохранённые изменения этого элемента будут потеряны.',
  ],
  'items.discard.cancel': ['Keep editing', 'Продолжить редактирование'],
  'items.discard.confirm': ['Discard changes', 'Сбросить изменения'],
}

test('[web-content-items/R8-S34] The new strings exist in both languages and the limit message stays', () => {
  // given both bundles; when the keys of the item editor are read
  for (const [key, [english, russian]] of Object.entries(ITEM_EDITOR_COPY)) {
    // then each exists in both bundles with its text
    expect(enLeaves.get(key), `en ${key}`).toBe(english)
    expect(ruLeaves.get(key), `ru ${key}`).toBe(russian)
    expect(english.trim(), key).not.toBe('')
    expect(russian.trim(), key).not.toBe('')
  }

  // and the busy label ends with the single "…" and differs between the languages
  const busy = ['en', 'ru'].map((language) =>
    (language === 'en' ? enLeaves : ruLeaves).get('items.editor.saving'),
  )
  for (const text of busy) {
    expect(text!.indexOf('…')).toBe(text!.length - 1)
    expect(text!.endsWith('...')).toBe(false)
  }
  expect(busy[0]).not.toBe(busy[1])

  // and every Russian number and its unit, and the groups of a number, are joined by U+00A0
  for (const key of Object.keys(ITEM_EDITOR_COPY)) {
    const russian = ruLeaves.get(key)!
    for (const match of russian.matchAll(/\d(\s)(?=\d|символов)/gu)) {
      expect(match[1].charCodeAt(0), key).toBe(0xa0)
    }
  }
  expect(ruLeaves.get('items.theory.errors.TOO_LONG')).toContain(
    `20${NBSP}000${NBSP}символов`,
  )
  expect(ruLeaves.get('items.editor.titleErrors.TOO_LONG')).toContain(
    `200${NBSP}символов`,
  )

  // and the item limit keeps its message, with no other one for it
  expect(enLeaves.get('errors.ITEM_LIMIT_REACHED')).toBe(
    'You have reached the item limit for this part.',
  )
  expect(ruLeaves.get('errors.ITEM_LIMIT_REACHED')).toBe(
    'Достигнут предел числа элементов в этой части.',
  )
  for (const bundle of [enLeaves, ruLeaves]) {
    expect(
      [...bundle.keys()].filter((key) => key.includes('ITEM_LIMIT')),
    ).toEqual(['errors.ITEM_LIMIT_REACHED'])
  }
})

test('[web-content-items/R15-S8] The draft strings exist in both languages and the neighbouring texts stay', () => {
  // given both bundles; when the three keys are read
  const draftCopy: Record<string, [string, string]> = {
    'items.draft.notSaved': ['Not saved yet', 'Ещё не сохранено'],
    'items.draft.preview': [
      'Appears here after you save the item.',
      'Появится здесь после сохранения элемента.',
    ],
    'items.editor.positionDraft': [
      'New item in “{{part}}”',
      'Новый элемент в части «{{part}}»',
    ],
  }

  // then each exists in both bundles with its text, and the Russian one writes ё as ё
  for (const [key, [english, russian]] of Object.entries(draftCopy)) {
    expect(enLeaves.get(key), `en ${key}`).toBe(english)
    expect(ruLeaves.get(key), `ru ${key}`).toBe(russian)
  }
  expect(ruLeaves.get('items.draft.notSaved')).toContain('Ещё')
  for (const key of Object.keys(draftCopy)) {
    expect(ruLeaves.get(key), key).not.toContain('Еще')
  }

  // and the texts of the saved item keep their wording, and no other draft message is added
  expect(enLeaves.get('items.created')).toBe('Item added.')
  expect(ruLeaves.get('items.created')).toBe('Элемент добавлен.')
  expect(enLeaves.get('items.editor.saved')).toBe('Changes saved.')
  expect(ruLeaves.get('items.editor.saved')).toBe('Изменения сохранены.')
  expect(enLeaves.get('errors.ITEM_LIMIT_REACHED')).toBe(
    'You have reached the item limit for this part.',
  )
  expect(ruLeaves.get('errors.ITEM_LIMIT_REACHED')).toBe(
    'Достигнут предел числа элементов в этой части.',
  )
  for (const bundle of [enLeaves, ruLeaves]) {
    expect(
      [...bundle.keys()].filter((key) => key.startsWith('items.draft.')),
    ).toEqual(['items.draft.notSaved', 'items.draft.preview'])
  }
})
