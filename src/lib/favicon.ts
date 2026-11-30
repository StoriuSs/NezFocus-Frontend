/**
 * The tab's icon with the unread dot (REQ-MSG-09, D-42, D-260 7): two still
 * files each (`public/`), the one with the dot while the tab's title starts
 * with a number. No canvas drawing as the number changes.
 */
const ICONS = [
    { selector: 'link[rel="icon"][type="image/svg+xml"]', plain: '/favicon.svg', dot: '/favicon-unread.svg' },
    { selector: 'link[rel="icon"][type="image/png"]', plain: '/favicon-32.png', dot: '/favicon-unread-32.png' }
] as const

let shown = false

/** The dot on (`true`) or off, in every icon link of the page. */
export function showUnreadDot(on: boolean): void {
    if (on === shown) return
    shown = on
    for (const icon of ICONS) {
        document.querySelector<HTMLLinkElement>(icon.selector)?.setAttribute('href', on ? icon.dot : icon.plain)
    }
}
