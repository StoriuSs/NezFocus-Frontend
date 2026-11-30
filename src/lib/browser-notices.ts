/**
 * The browser's notifications (REQ-NOTIF-04, 06 S-NOTI-02, D-263): whether
 * this browser lets NezFocus show them, asking it, and showing one when no
 * NezFocus tab of the browser is in sight (D-260). Each feature says its own
 * kind (a mention, a direct message, a call, a change of phase) through
 * `showNotice`; nothing here knows them.
 */

/** What this browser says, or that it has no Notification API (S-ME-06 hides its group then). */
export type NoticePermission = NotificationPermission | 'unsupported'

/** The longest content shown: longer is cut with "…" (06 S-NOTI-02). */
export const NOTICE_TEXT_MAX = 120

/** How long the other tabs have to say one of them is in sight. */
export const VISIBLE_ASK_MS = 150

/** How long a tab holds the right to show an event's notice: a tab hearing it later lets it go. */
export const NOTICE_HOLD_MS = 10_000

/** The app's tile (X-02), as the samples show it beside each notice. */
const ICON = '/apple-touch-icon-180.png'

export function noticePermission(): NoticePermission {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
    return Notification.permission
}

/**
 * Asks the browser (a click must lead here, or it refuses). What it says
 * after: `default` when the person closed its box without choosing. Read
 * from the browser, not from what asking returns: an older Safari returns
 * nothing and calls back instead.
 */
export async function askNoticePermission(): Promise<NoticePermission> {
    if (noticePermission() === 'unsupported') return 'unsupported'
    try {
        await Notification.requestPermission()
    } catch {
        // Refused outright: the browser's word stands.
    }
    return noticePermission()
}

/*
 * "Is a NezFocus tab in sight?" One tab asks on a channel of the browser's
 * tabs; each tab in sight answers. The channel opens on first use, never
 * at import (this module is in the first download).
 */
const CHANNEL = 'visible-tabs'
type Word = { kind: 'ask'; id: string } | { kind: 'here'; id: string }

let channel: BroadcastChannel | null = null
function open(): BroadcastChannel | null {
    if (channel || typeof BroadcastChannel === 'undefined') return channel
    channel = new BroadcastChannel(CHANNEL)
    channel.addEventListener('message', (event: MessageEvent<Word>) => {
        if (event.data?.kind === 'ask' && document.visibilityState === 'visible')
            channel?.postMessage({ kind: 'here', id: event.data.id } satisfies Word)
    })
    return channel
}

/** Lets the other tabs ask this one whether it is in sight; the AppShell opens it as the app starts. */
export function answerVisibleAsks(): void {
    open()
}

/** Whether this tab or another NezFocus tab of the browser is in sight now. */
export async function anyTabVisible(): Promise<boolean> {
    if (document.visibilityState === 'visible') return true
    const current = open()
    if (!current) return false
    const id = `${Date.now()}-${Math.random()}`
    return new Promise((resolve) => {
        const heard = (event: MessageEvent<Word>) => {
            if (event.data?.kind !== 'here' || event.data.id !== id) return
            done(true)
        }
        const timer = setTimeout(() => done(false), VISIBLE_ASK_MS)
        function done(answer: boolean) {
            clearTimeout(timer)
            current?.removeEventListener('message', heard)
            resolve(answer)
        }
        current.addEventListener('message', heard)
        current.postMessage({ kind: 'ask', id } satisfies Word)
    })
}

/** Words on one line, cut at `NOTICE_TEXT_MAX` characters (not halfway through a letter). */
export function noticeText(text: string): string {
    const line = text.replace(/\s+/g, ' ').trim()
    const characters = Array.from(line)
    return characters.length <= NOTICE_TEXT_MAX ? line : `${characters.slice(0, NOTICE_TEXT_MAX - 1).join('')}…`
}

export interface Notice {
    /** The event's own id: one tab of the browser shows it (D-263). */
    id: string
    /** The same tag replaces the notice before it (a DM, a session, a call). */
    tag: string
    title: string
    body?: string
    /** Sound again though it replaces one with the same tag (a new message, a new phase). */
    renotify?: boolean
    /** Stays until closed (a call, closed by its feature as it is answered or ends). */
    stay?: boolean
    /** After the tab is brought forward: open where the notice is about. */
    onClick?: () => void
}

/**
 * Shows `notice` when the browser allows it and no NezFocus tab is in sight
 * (NOTIF-04, D-260); one tab of the browser for each event (`navigator.locks`
 * on its id, D-263; without it, the tag alone keeps it to one notice). A
 * click brings the tab forward, runs `onClick` and closes it. The notice
 * shown, or null.
 */
export async function showNotice(notice: Notice): Promise<Notification | null> {
    if (noticePermission() !== 'granted' || (await anyTabVisible())) return null
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
    if (!locks) return make(notice)
    return new Promise((resolve) => {
        let settled = false
        locks
            .request(`notice-${notice.id}`, { ifAvailable: true }, async (lock) => {
                settled = true
                resolve(lock ? make(notice) : null)
                // Held a while: a tab hearing the event later finds it taken.
                if (lock) await new Promise((done) => setTimeout(done, NOTICE_HOLD_MS))
            })
            // The lock refused (a sandboxed page): the tag alone keeps it to one notice.
            .catch(() => {
                if (!settled) resolve(make(notice))
            })
    })
}

function make({ tag, title, body, renotify = false, stay = false, onClick }: Notice): Notification | null {
    try {
        const shown = new Notification(title, {
            body: body === undefined ? undefined : noticeText(body),
            tag,
            icon: ICON,
            requireInteraction: stay,
            // `renotify` is not in every browser's types yet.
            ...({ renotify } as NotificationOptions)
        })
        shown.onclick = () => {
            window.focus()
            onClick?.()
            shown.close()
        }
        return shown
    } catch {
        // A browser with the API that refuses it outside a service worker (Chrome on Android).
        return null
    }
}
