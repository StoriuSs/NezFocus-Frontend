/**
 * The app's keyboard shortcuts (DESIGN.md › Platform & Input): what the
 * shell's own keys share, Ctrl+K (S-CHAT-06) and Ctrl+/ (S-CHAT-07).
 */

/** An Apple keyboard: the keys show ⌘ where others show Ctrl (C-02 › Kbd). */
export function isApple(): boolean {
    if (typeof navigator === 'undefined') return false
    const platform =
        (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
        navigator.platform
    return /mac|iphone|ipad/i.test(platform)
}

/** "Ctrl K" as this keyboard says it: "⌘ K" on a Mac. */
export function keysText(keys: string): string {
    return isApple() ? keys.replace(/\bCtrl\b/g, '⌘') : keys
}

/**
 * Ctrl (⌘ on a Mac) with `key` and nothing else: `k` or `/`. A keyboard
 * typing no Latin character there (Russian, Greek) is read by the key's
 * place (`code`); one typing another (Dvorak's z, German's -) keeps its own
 * shortcut: Ctrl+Z stays undo.
 */
export function isShortcut(event: KeyboardEvent, key: 'k' | '/'): boolean {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return false
    if (/^[\x20-\x7e]$/.test(event.key)) return event.key.toLowerCase() === key
    return event.code === (key === 'k' ? 'KeyK' : 'Slash')
}

/**
 * Another dialog or menu is open (S-CHAT-06 K7): the shortcut does not open
 * its box over it. One still fading out as it closes (`data-state="closed"`),
 * or a layer kept over dialogs (`data-over-dialogs`: the incoming call
 * card), does not count.
 */
export function overlayOpen(): boolean {
    return [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"]')].some(
        (layer) => layer.getAttribute('data-state') !== 'closed' && !layer.closest('[data-over-dialogs]')
    )
}
