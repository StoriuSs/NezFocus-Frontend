import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    answerVisibleAsks,
    anyTabVisible,
    askNoticePermission,
    NOTICE_TEXT_MAX,
    noticePermission,
    noticeText,
    showNotice
} from '@/lib/browser-notices'
import { installNotices, resetNotices, setTabVisible } from '@/test/browser-notices'

/** Another NezFocus tab of the browser: answers "here" while `visible`. */
function otherTab(visible: boolean) {
    const channel = new BroadcastChannel('visible-tabs')
    channel.onmessage = (event: MessageEvent<{ kind: string; id: string }>) => {
        if (event.data.kind === 'ask' && visible) channel.postMessage({ kind: 'here', id: event.data.id })
    }
    return channel
}

/** `navigator.locks` as browsers grant it: `ifAvailable` gets null while another holds the name. */
function fakeLocks() {
    const held = new Set<string>()
    const request = vi.fn(
        async (name: string, _options: { ifAvailable: boolean }, callback: (lock: object | null) => Promise<void>) => {
            if (held.has(name)) return callback(null)
            held.add(name)
            try {
                await callback({ name })
            } finally {
                held.delete(name)
            }
        }
    )
    vi.stubGlobal('navigator', { ...navigator, locks: { request } })
}

const channels: BroadcastChannel[] = []

beforeEach(() => {
    vi.spyOn(window, 'focus').mockImplementation(() => undefined)
})

afterEach(() => {
    for (const channel of channels.splice(0)) channel.close()
    resetNotices()
    vi.restoreAllMocks()
})

describe('the browser word (NOTIF-04, D-122)', () => {
    it('says the browser has no API, and asks nothing then', async () => {
        expect(noticePermission()).toBe('unsupported')
        expect(await askNoticePermission()).toBe('unsupported')
    })

    it('asks the browser and keeps what it answers', async () => {
        const fake = installNotices('default', 'denied')
        expect(noticePermission()).toBe('default')
        expect(await askNoticePermission()).toBe('denied')
        expect(fake.requestPermission).toHaveBeenCalledTimes(1)
        expect(noticePermission()).toBe('denied')
    })

    it('reads the answer from the browser where asking returns nothing (an old Safari calls back instead)', async () => {
        const fake = installNotices('default', 'granted')
        fake.requestPermission.mockImplementationOnce((async () => {
            fake.permission = 'granted'
        }) as never)
        expect(await askNoticePermission()).toBe('granted')
    })
})

describe('whether a NezFocus tab is in sight (D-260)', () => {
    it('is this one, when it is in sight', async () => {
        expect(await anyTabVisible()).toBe(true)
    })

    it('asks the other tabs: one in sight answers', async () => {
        setTabVisible(false)
        channels.push(otherTab(false), otherTab(true))
        expect(await anyTabVisible()).toBe(true)
    })

    it('answers another tab asking, while in sight only (D-260)', async () => {
        answerVisibleAsks()
        const asker = new BroadcastChannel('visible-tabs')
        channels.push(asker)
        const heard: unknown[] = []
        asker.onmessage = (event) => heard.push(event.data)
        asker.postMessage({ kind: 'ask', id: 'a1' })
        await vi.waitFor(() => expect(heard).toEqual([{ kind: 'here', id: 'a1' }]))

        setTabVisible(false)
        asker.postMessage({ kind: 'ask', id: 'a2' })
        await new Promise((done) => setTimeout(done, 50))
        expect(heard).toHaveLength(1)
    })

    it('is none when every other tab is hidden too', async () => {
        setTabVisible(false)
        channels.push(otherTab(false))
        expect(await anyTabVisible()).toBe(false)
    })
})

describe('the words of a notice (06 S-NOTI-02)', () => {
    it('puts them on one line, cut at 120 characters with "…"', () => {
        expect(noticeText('  Mai đi\n\nthư viện   không?  ')).toBe('Mai đi thư viện không?')
        const long = 'ơ'.repeat(130)
        const cut = noticeText(long)
        expect(Array.from(cut)).toHaveLength(NOTICE_TEXT_MAX)
        expect(cut.endsWith('…')).toBe(true)
        expect(noticeText('ơ'.repeat(NOTICE_TEXT_MAX))).toBe('ơ'.repeat(NOTICE_TEXT_MAX))
    })
})

describe('showing a notice', () => {
    const notice = { id: 'm1', tag: 'dm-1', title: 'Chi', body: 'Mai đi thư viện không?' }

    it('shows nothing while the browser has not allowed it', async () => {
        const fake = installNotices('default')
        setTabVisible(false)
        expect(await showNotice(notice)).toBeNull()
        expect(fake.shown).toHaveLength(0)
    })

    it('shows nothing while a NezFocus tab is in sight, this one or another', async () => {
        const fake = installNotices('granted')
        expect(await showNotice(notice)).toBeNull()
        setTabVisible(false)
        channels.push(otherTab(true))
        expect(await showNotice(notice)).toBeNull()
        expect(fake.shown).toHaveLength(0)
    })

    it('shows it with every tab hidden: its tag, words and the app tile; a click brings the tab and opens its place', async () => {
        const fake = installNotices('granted')
        setTabVisible(false)
        const open = vi.fn()
        const shown = await showNotice({ ...notice, renotify: true, onClick: open })
        expect(shown).toBe(fake.shown[0])
        expect(fake.shown[0]!.title).toBe('Chi')
        expect(fake.shown[0]!.options).toMatchObject({
            body: 'Mai đi thư viện không?',
            tag: 'dm-1',
            renotify: true,
            requireInteraction: false,
            icon: '/apple-touch-icon-180.png'
        })

        fake.shown[0]!.click()
        expect(window.focus).toHaveBeenCalled()
        expect(open).toHaveBeenCalledTimes(1)
        expect(fake.shown[0]!.closed).toBe(true)
    })

    it('stays until closed when asked to (a call)', async () => {
        const fake = installNotices('granted')
        setTabVisible(false)
        await showNotice({ ...notice, stay: true })
        expect(fake.shown[0]!.options.requireInteraction).toBe(true)
    })

    it('shows an event once, however many tabs hear it (D-263)', async () => {
        const fake = installNotices('granted')
        setTabVisible(false)
        fakeLocks()
        const [first, second] = await Promise.all([showNotice(notice), showNotice(notice)])
        expect(fake.shown).toHaveLength(1)
        expect([first, second].filter(Boolean)).toHaveLength(1)
        // Another event of the same DM is its own.
        await showNotice({ ...notice, id: 'm2' })
        expect(fake.shown).toHaveLength(2)
    })

    it('shows it with the tag alone when the browser refuses the lock (a sandboxed page)', async () => {
        const fake = installNotices('granted')
        setTabVisible(false)
        vi.stubGlobal('navigator', {
            ...navigator,
            locks: { request: () => Promise.reject(new Error('SecurityError')) }
        })
        expect(await showNotice(notice)).toBe(fake.shown[0])
    })

    it('shows nothing, and does not throw, where the browser refuses a notice outside a service worker', async () => {
        installNotices('granted')
        setTabVisible(false)
        vi.stubGlobal(
            'Notification',
            Object.assign(
                function Refused() {
                    throw new TypeError('Illegal constructor')
                },
                { permission: 'granted' }
            )
        )
        expect(await showNotice(notice)).toBeNull()
    })
})
