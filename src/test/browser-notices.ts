import { vi } from 'vitest'

/**
 * The browser's Notification API, faked for tests (NOTIF-04): what this
 * browser says (`permission`), what it answers when asked (`answer`), and
 * every notification shown. `installNotices` puts it on `window`; without
 * it, the browser has no API at all (jsdom has none).
 */
export class FakeNotification {
    static permission: NotificationPermission = 'default'
    /** What the browser's box answers; `default`: closed without choosing. */
    static answer: NotificationPermission = 'granted'
    static shown: FakeNotification[] = []
    static requestPermission = vi.fn(async () => {
        FakeNotification.permission = FakeNotification.answer
        return FakeNotification.answer
    })

    onclick: (() => void) | null = null
    closed = false

    constructor(
        readonly title: string,
        readonly options: NotificationOptions & { renotify?: boolean } = {}
    ) {
        FakeNotification.shown.push(this)
    }

    close() {
        this.closed = true
    }

    /** A click on the notice, as the system passes it on. */
    click() {
        this.onclick?.()
    }
}

/** The API on `window`, saying `permission` and answering `answer`; nothing shown yet. */
export function installNotices(
    permission: NotificationPermission = 'default',
    answer: NotificationPermission = 'granted'
): typeof FakeNotification {
    FakeNotification.permission = permission
    FakeNotification.answer = answer
    FakeNotification.shown = []
    FakeNotification.requestPermission.mockClear()
    vi.stubGlobal('Notification', FakeNotification)
    return FakeNotification
}

/** The tab in sight or hidden (`document.visibilityState`), as the browser says it. */
export function setTabVisible(visible: boolean): void {
    Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => (visible ? 'visible' : 'hidden')
    })
    document.dispatchEvent(new Event('visibilitychange'))
}

/** Back to jsdom's own answer (always `visible`), and no Notification API. */
export function resetNotices(): void {
    Reflect.deleteProperty(document, 'visibilityState')
    vi.unstubAllGlobals()
}
