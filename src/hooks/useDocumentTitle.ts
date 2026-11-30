import { useEffect } from 'react'
import { siteConfig } from '@/config/site'
import { showUnreadDot } from '@/lib/favicon'

// One tab title for the whole app: the page's part, the session's clock and the unread number, set from different places.
let page: string | null = null
/** The page's title is the whole title, the product's name already in it (the home page, 12). */
let pageWhole = false
let clock: string | null = null
let ring: string | null = null
let count = 0

function show() {
    // A call ringing, then the session one is in, take the page's place, on every page (07 S-ROOM-05, X-01, 09 Q12).
    const part = ring ?? clock ?? page
    const whole = part !== null && part === page && pageWhole
    const title = part === null ? siteConfig.name : whole ? part : `${part} · ${siteConfig.name}`
    document.title = count > 0 ? `(${count > 99 ? '99+' : count}) ${title}` : title
    // The icon has the dot while the title has a number (D-42, X-01).
    showUnreadDot(count > 0)
}

/**
 * The browser tab's title while this page is open (X-01): "Create account ·
 * NezFocus". Goes back to the product's name when the page closes. `null`
 * while the page has no title yet (the invite page, before the server's name
 * comes): the product's name alone. `whole`: the title as it is, the
 * product's name already in it ("NezFocus — Học nhóm theo một nhịp chung",
 * the home page, 12).
 */
export function useDocumentTitle(title: string | null, { whole = false }: { whole?: boolean } = {}): void {
    useEffect(() => {
        page = title
        pageWhole = whole
        show()
        return () => {
            page = null
            pageWhole = false
            show()
        }
    }, [title, whole])
}

/**
 * The unread number the title starts with (REQ-MSG-09, X-01): "(3)
 * NezFocus", stopping at "(99+)" like a badge; nothing at 0; the tab's icon
 * with the unread dot meanwhile (D-42). Set once, by
 * the signed-in shell, from the features that count (shared code knows none).
 */
export function useTitleCount(unread: number): void {
    useEffect(() => {
        count = unread
        show()
        return () => {
            count = 0
            show()
        }
    }, [unread])
}

/**
 * The study session one is in, in place of the page's part (REQ-STUDY-06,
 * 07 S-ROOM-05): "(2) 18:42 · Tập trung · NezFocus" on every page, the
 * unread number still first. `null` (no session, a voice room without
 * one): the page's own title again.
 */
export function useTitleClock(text: string | null): void {
    useEffect(() => {
        clock = text
        show()
    }, [text])
    useEffect(
        () => () => {
            clock = null
            show()
        },
        []
    )
}

/**
 * A call ringing to one (09 S-CALL-02 Q12, D-255): "(3) Tuấn đang gọi ·
 * NezFocus", in place of the page and of the session's clock, the unread
 * number still first; `null` once the card closes: as before.
 */
export function useTitleRing(text: string | null): void {
    useEffect(() => {
        ring = text
        show()
        return () => {
            ring = null
            show()
        }
    }, [text])
}
