import { useState } from 'react'

/**
 * For a dialog a key opens, with no button of its own that opened it (Ctrl+K,
 * Ctrl+/): its `onCloseAutoFocus`, giving the focus back to what had it as
 * the dialog opened (S-CHAT-06, S-CHAT-07: "focus về chỗ cũ"). Radix would
 * give it to the dialog's trigger, which it has none of.
 */
export function useFocusBack(): (event: Event) => void {
    const [had] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null))
    return (event) => {
        event.preventDefault()
        // Gone with the page (a place opened): the browser's own start.
        if (had?.isConnected) had.focus()
    }
}
