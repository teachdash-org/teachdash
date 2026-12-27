import {
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from 'react'
import { useTranslation } from 'react-i18next'
import { orderedZones, zoneHint, zoneLabel, zoneMatcher } from '../zoneText'
import field from './Field.module.css'
import { SearchIcon } from './icons'
import { LiveStatus } from './LiveStatus'
import searchField from './SearchField.module.css'
import { Select } from './Select'
import styles from './TimeZoneSelect.module.css'

// The time zone field of a form: a search input that filters the native select under it, in
// one group named by the label. The value is the IANA id (web-client R2).
export function TimeZoneSelect({
  label,
  value,
  onChange,
  zones,
  error,
  required,
  disabled,
  inputRef,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  // The ids to offer, in any order.
  zones: string[]
  error?: string
  required?: boolean
  disabled?: boolean
  // Lets a form move the focus to the select.
  inputRef?: Ref<HTMLSelectElement>
}) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const id = useId()
  const searchId = `${id}-search`
  const selectId = `${id}-select`
  const resultId = `${id}-result`
  const [query, setQuery] = useState('')
  // The status region joins the page when the search is first used, so that a form where
  // nobody searches keeps its single status region.
  const [announces, setAnnounces] = useState(false)
  // The zone that Enter picked, announced until the search or the choice changes.
  const [picked, setPicked] = useState<string>()
  // Set by a press of Enter in the search, so that only its release there acts.
  const armed = useRef(false)

  const ordered = useMemo(() => orderedZones(zones, lang), [zones, lang])
  const labels = useMemo(
    () => Object.fromEntries(ordered.map((zone) => [zone.id, zoneLabel(zone)])),
    [ordered],
  )
  const searching = query.trim() !== ''
  const matches = ordered.filter(zoneMatcher(query, lang))
  const matched = new Set(matches.map((zone) => zone.id))
  // The chosen zone stays an option whatever the search says.
  const options = ordered
    .map((zone) => zone.id)
    .filter((zone) => zone === value || matched.has(zone))
  const chosen = ordered.find((zone) => zone.id === value)

  // What the search found: shown under the input and announced.
  let result = ''
  if (searching) {
    result =
      matches.length === 0
        ? t('timeZone.noMatches')
        : t('timeZone.matches', { count: matches.length })
  }

  // Every Enter keydown is prevented, as Enter in a search field would submit the whole form.
  // The action waits for the release: a held key whose focus moved on the press would repeat in
  // the select, and only the select's own handler would keep it from submitting there.
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') {
      return
    }
    event.preventDefault()
    // A key that ends an input method composition can arrive after `compositionend`, told
    // apart only by the key code.
    const { isComposing, keyCode } = event.nativeEvent
    // Each new press replaces the arm, also one whose release never came.
    if (!event.repeat) armed.current = !isComposing && keyCode !== 229
  }

  function onKeyUp(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || !armed.current) {
      return
    }
    armed.current = false
    if (!searching || matches.length === 0) {
      return
    }
    if (matches.length > 1) {
      document.getElementById(selectId)?.focus()
      return
    }
    const only = matches[0].id
    // As a native select, which fires no change for the value it has.
    if (only !== value) {
      onChange(only)
    }
    setPicked(only)
  }

  return (
    <fieldset className={styles.group}>
      <legend className={`${styles.legend} ${field.label}`}>{label}</legend>
      <div className={styles.parts}>
        <div className={`${field.field} ${field.flush}`}>
          <label htmlFor={searchId}>{t('timeZone.search')}</label>
          <div className={field.selectWrap}>
            <input
              id={searchId}
              name="timeZoneSearch"
              type="search"
              autoComplete="off"
              className={`${field.input} ${field.selectWithIcon} ${searchField.input} ${styles.search}`}
              value={query}
              disabled={disabled}
              aria-controls={selectId}
              aria-describedby={searching ? resultId : undefined}
              onFocus={() => setAnnounces(true)}
              onChange={(event) => {
                setPicked(undefined)
                setQuery(event.target.value)
              }}
              onKeyDown={onKeyDown}
              onKeyUp={onKeyUp}
              onBlur={() => {
                armed.current = false
              }}
            />
            <span
              className={`${field.selectIcon} ${styles.icon}`}
              aria-hidden="true"
            >
              <SearchIcon />
            </span>
          </div>
          {searching ? (
            <p id={resultId} className={field.hint}>
              {result}
            </p>
          ) : null}
        </div>
        <Select
          id={selectId}
          label={label}
          hideLabel
          flush
          value={value}
          onChange={(next) => {
            setPicked(undefined)
            onChange(next)
          }}
          options={options}
          labels={labels}
          hint={chosen ? zoneHint(chosen) : undefined}
          error={error}
          required={required}
          disabled={disabled}
          inputRef={inputRef}
        />
      </div>
      {announces ? (
        <LiveStatus
          message={
            picked === value
              ? t('timeZone.picked', { zone: labels[value] })
              : result
          }
        />
      ) : null}
    </fieldset>
  )
}
