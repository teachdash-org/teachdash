import { Button } from '../../ui/Button'
import { FieldErrors } from '../../ui/FieldErrors'
import { IconButton } from '../../ui/IconButton'
import { TextInput } from '../../ui/TextInput'
import { isBlank } from '../isBlank'
import { focusKey, newId } from '../rowList/rows'
import type { RowFocus } from '../rowList/useRowFocus'
import styles from './TextList.module.css'

export type TextEntry = { id: number; text: string }

// A list of texts the teacher adds to and removes from (the extra labels of the item, the other
// accepted answers of a picture): an input with a remove button each, then "Add" with its counter
// and the list's messages. "Add" focuses the new input; a removal the input that took its place,
// else the one before, else "Add".
export function TextList({
  entries,
  max,
  focus,
  part,
  addName,
  lang,
  errors,
  listId,
  listMessages,
  itemName,
  removeKey,
  removeContext,
  addText,
  addLabel,
  counter,
  onChange,
}: {
  entries: readonly TextEntry[]
  max: number
  focus: RowFocus
  // the focus names of the inputs and of "Add"
  part: string
  addName: string
  lang: string | undefined
  errors: ReadonlyMap<number, string>
  listId: string
  listMessages: readonly string[]
  // the name of the input at a 0-based position
  itemName: (index: number) => string
  removeKey: string
  // what the remove button's name says after its label: the text, or the input's name
  removeContext: (subject: string) => string
  addText: string
  // the accessible name of "Add", where the text alone does not tell the lists apart
  addLabel?: string
  counter?: string
  onChange: (next: TextEntry[]) => void
}) {
  const { register } = focus

  function add() {
    const entry = { id: newId(), text: '' }
    focus.focusAdded(focusKey(part, entry.id))
    onChange([...entries, entry])
  }

  function remove(id: number) {
    const at = entries.findIndex((entry) => entry.id === id)
    const next = entries.filter((entry) => entry.id !== id)
    const target = next[at] ?? next[at - 1]
    focus.focusAfter(target === undefined ? addName : focusKey(part, target.id))
    onChange(next)
  }

  return (
    <div className={styles.body}>
      {entries.length > 0 ? (
        <ol className={styles.rows}>
          {entries.map((entry, index) => {
            const name = itemName(index)
            return (
              <li key={entry.id} className={styles.row}>
                <div className={styles.input}>
                  <TextInput
                    flush
                    label={name}
                    value={entry.text}
                    lang={lang}
                    autoComplete="off"
                    error={errors.get(entry.id)}
                    inputRef={register(focusKey(part, entry.id))}
                    onChange={(text) =>
                      onChange(
                        entries.map((other) =>
                          other.id === entry.id
                            ? { id: entry.id, text }
                            : other,
                        ),
                      )
                    }
                  />
                </div>
                <IconButton
                  icon="close"
                  compact
                  className={styles.remove}
                  labelKey={removeKey}
                  labelContext={removeContext(
                    isBlank(entry.text) ? name : entry.text,
                  )}
                  onClick={() => remove(entry.id)}
                />
              </li>
            )
          })}
        </ol>
      ) : null}
      <div className={styles.addRow}>
        <Button
          variant="quiet"
          icon="plus"
          ref={register(addName)}
          disabled={entries.length >= max}
          onClick={add}
          ariaLabel={addLabel}
        >
          {addText}
        </Button>
        {counter === undefined ? null : (
          <span className={styles.counter}>{counter}</span>
        )}
      </div>
      <FieldErrors id={listId} messages={listMessages} />
    </div>
  )
}
