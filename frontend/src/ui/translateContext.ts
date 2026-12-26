import { createContext } from 'react'

// The attribute of an item's frame: its value is the item id of the marks inside it.
export const ITEM_ATTRIBUTE = 'data-translate-item'

// Set on the root of the button and of the panel: a selection inside them is not one of the
// lesson's.
export const OWN_UI_ATTRIBUTE = 'data-translate-ui'

// Set by the translate provider: translation is offered on this page.
export const TranslateOfferedContext = createContext(false)

// Set by the item frame for what it shows: `Translatable` marks its element. `false` (no
// provider, or a place that offers nothing, such as a builder preview or a closed homework
// item) leaves every element unmarked.
export const TranslateMarkContext = createContext(false)
