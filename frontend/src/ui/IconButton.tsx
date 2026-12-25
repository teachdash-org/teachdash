import {
  useImperativeHandle,
  useRef,
  type ComponentPropsWithRef,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { icons, type IconName } from './icons'
import { Tooltip } from './Tooltip'
import styles from './IconButton.module.css'

type Props = Omit<
  ComponentPropsWithRef<'button'>,
  'aria-label' | 'children' | 'title'
> & {
  icon: IconName
  labelKey: string
  labelContext?: string
  // The whole accessible name, where it is not "label: context"; the tooltip stays `labelKey`.
  accessibleName?: string
  compact?: boolean
  tooltipDisabled?: boolean
  avoidBelow?: RefObject<HTMLElement | null>
}

export function IconButton({
  icon,
  labelKey,
  labelContext,
  accessibleName: givenName,
  compact,
  tooltipDisabled,
  avoidBelow,
  disabled,
  className,
  type = 'button',
  ref,
  ...buttonProps
}: Props) {
  const { t } = useTranslation()
  const trigger = useRef<HTMLButtonElement>(null)
  useImperativeHandle(ref, () => trigger.current!, [])
  const Icon = icons[icon]
  const label = t(labelKey)
  const accessibleName =
    givenName ?? (labelContext ? `${label}: ${labelContext}` : label)
  const classes = [styles.button, compact && styles.compact, className]
    .filter(Boolean)
    .join(' ')

  return (
    <>
      <button
        {...buttonProps}
        ref={trigger}
        type={type}
        className={classes}
        aria-label={accessibleName}
        disabled={disabled}
      >
        <Icon />
      </button>
      <Tooltip
        triggerRef={trigger}
        text={label}
        disabled={disabled || tooltipDisabled}
        avoidBelow={avoidBelow}
      />
    </>
  )
}
