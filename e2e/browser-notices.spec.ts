import { expect, test, type Browser, type Page } from '@playwright/test'
import { apiUrl, asOwnClient, codeFromEmail, watchForProblems } from './helpers'

/**
 * The browser's notifications (REQ-NOTIF-04, 06 S-NOTI-02, M7 L4b): Bình
 * turned them on and the browser allows them; Bình's tab is hidden. An
 * writes to Bình for the first time in a DM, mentions Bình in their server,
 * calls Bình and hangs up; Bình's Solo moves from focus to its break and on
 * to its wait. Each is one notification with the words of the samples;
 * clicking the mention opens the message and reads its inbox item, clicking
 * the DM's opens the DM. With the tab in sight, none.
 *
 * The browser's Notification API and whether the tab is hidden are faked
 * in the page (a headless browser shows no notification and is never
 * hidden): each notification made is kept in `window.__notices`.
 *
 * Needs the API and Mailpit, like messaging.spec.ts, and the API started
 * with STUDY_MINUTE_MS=1000 for the Solo (a study minute a second, as
 * study.spec.ts; with real minutes the test fails at once, saying so).
 */
test.describe.configure({ mode: 'serial' })

const PASSWORD = 'Harbour-Lantern-42'
const stamp = Date.now().toString(36)
const ip = `198.51.100.${Math.floor(Math.random() * 254) + 1}`

type Who = 'an' | 'binh'
const people: Record<Who, { email: string; token: string; id: string }> = {} as never
let serverId: string
let channel: { id: string; name: string }

async function call(method: string, path: string, token?: string, body?: object) {
    const response = await fetch(`${apiUrl}/${path}`, {
        method,
        headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': ip,
            Origin: 'http://localhost:3001',
            'Idempotency-Key': crypto.randomUUID(),
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: body ? JSON.stringify(body) : undefined
    })
    return { status: response.status, body: (await response.json().catch(() => null)) as unknown }
}

async function ok<T = unknown>(method: string, path: string, token?: string, body?: object): Promise<T> {
    const { status, body: answer } = await call(method, path, token, body)
    expect(status < 300, `${method} ${path}: ${status} ${JSON.stringify(answer)}`).toBe(true)
    return (answer as { data: T }).data
}

test.beforeAll(async ({ browserName }) => {
    const account = async (who: Who, displayName: string) => {
        const email = `e2e-notices-${who}-${browserName}${stamp}@example.test`
        const sentAt = new Date()
        await ok('POST', 'auth/email-code', undefined, { email })
        const { access_token: token } = await ok<{ access_token: string }>(
            'POST',
            'auth/email-code/verify',
            undefined,
            {
                email,
                code: await codeFromEmail(email, 'code', sentAt)
            }
        )
        await ok('POST', 'auth/complete-account', token, {
            display_name: displayName,
            username: `e2e_n${who.slice(0, 2)}${stamp}`,
            password: PASSWORD,
            timezone: 'Asia/Ho_Chi_Minh',
            language: 'en',
            terms_accepted: true
        })
        const { id } = await ok<{ id: string }>('GET', 'users/me', token)
        people[who] = { email, token, id }
    }
    await account('an', 'An')
    await account('binh', 'Bình')
    const server = await ok<{ id: string; channels: { id: string; name: string; type: string }[] }>(
        'POST',
        'servers',
        people.an.token,
        { name: 'Ôn thi Giải tích 2', template: 'study' }
    )
    serverId = server.id
    channel = server.channels.find((one) => one.type === 'text')!
    const invite = await ok<{ code: string }>('POST', `servers/${serverId}/invites`, people.an.token, {
        max_age_seconds: null,
        max_uses: null
    })
    await ok('POST', `invites/${invite.code}/accept`, people.binh.token, {})
    // Bình turned them on in S-ME-06; the four kinds are on by default.
    await ok('PATCH', 'users/me/settings', people.binh.token, { browser_notifications: true })
})

interface Seen {
    title: string
    body: string | undefined
    tag: string | undefined
    stays: boolean
    closed: boolean
}

/** Bình's browser, the Notification API faked (allowed), the tab hidden or not at `window.__hide`. */
async function openAsBinh(browser: Browser): Promise<{ page: Page; problems: string[] }> {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
    await asOwnClient(context)
    await context.addInitScript(() => {
        const made: unknown[] = []
        class FakeNotification {
            static permission = 'granted'
            static requestPermission = async () => 'granted'
            onclick: (() => void) | null = null
            closed = false
            title: string
            options: NotificationOptions
            constructor(title: string, options: NotificationOptions = {}) {
                this.title = title
                this.options = options
                made.push(this)
            }
            close() {
                this.closed = true
            }
        }
        let hidden = false
        Object.defineProperty(Document.prototype, 'visibilityState', {
            configurable: true,
            get: () => (hidden ? 'hidden' : 'visible')
        })
        Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => hidden })
        Object.assign(window, {
            Notification: FakeNotification,
            __notices: made,
            __hide: (value: boolean) => {
                hidden = value
                document.dispatchEvent(new Event('visibilitychange'))
            }
        })
    })
    const page = await context.newPage()
    const problems = await watchForProblems(page)
    await page.goto('/login?method=password')
    await page.getByLabel('Email').fill(people.binh.email)
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.waitForURL(/\/study$/)
    return { page, problems }
}

const notices = (page: Page) =>
    page.evaluate(() =>
        (
            window as unknown as { __notices: { title: string; options: NotificationOptions; closed: boolean }[] }
        ).__notices.map(
            (one): Seen => ({
                title: one.title,
                body: one.options.body,
                tag: one.options.tag,
                stays: one.options.requireInteraction === true,
                closed: one.closed
            })
        )
    )
const hide = (page: Page, value: boolean) =>
    page.evaluate((v) => (window as unknown as { __hide: (v: boolean) => void }).__hide(v), value)
const clickNotice = (page: Page, index: number) =>
    page.evaluate((i) => (window as unknown as { __notices: { onclick: () => void }[] }).__notices[i]!.onclick(), index)

test('a hidden tab is told of a DM, a mention, a call and its Solo, each once; a click opens where', async ({
    browser
}) => {
    test.setTimeout(120_000)
    const { page, problems } = await openAsBinh(browser)
    // The app has read the settings (the rail drawn) before the tab goes away.
    await expect(page.getByRole('navigation', { name: 'Servers' })).toBeVisible()
    await hide(page, true)

    // An's first message to Bình: their DM is not in Bình's list yet, and comes with it.
    const dm = await ok<{ id: string }>('POST', 'me/dms', people.an.token, { user_id: people.binh.id })
    await ok('POST', `channels/${dm.id}/messages`, people.an.token, {
        content: 'Mai đi thư viện không?',
        nonce: crypto.randomUUID()
    })
    await expect
        .poll(() => notices(page), { timeout: 15_000 })
        .toEqual([{ title: 'An', body: 'Mai đi thư viện không?', tag: `dm-${dm.id}`, stays: false, closed: false }])

    // A mention in the server: who, where, the words.
    const mention = await ok<{ id: string }>('POST', `channels/${channel.id}/messages`, people.an.token, {
        content: `<@${people.binh.id}> mai bạn mang laptop giúp nhóm nhé`,
        nonce: crypto.randomUUID()
    })
    await expect
        .poll(async () => (await notices(page))[1], { timeout: 15_000 })
        .toMatchObject({
            title: `An mentioned you in #${channel.name}`,
            body: '@Bình mai bạn mang laptop giúp nhóm nhé'
        })

    // A call: kept until An hangs up, then closed.
    const ringing = await ok<{ id: string }>('POST', `dms/${dm.id}/calls`, people.an.token, { video: false })
    await expect
        .poll(async () => (await notices(page))[2], { timeout: 15_000 })
        .toEqual({
            title: 'An is calling you',
            body: 'Voice call',
            tag: `call-${ringing.id}`,
            stays: true,
            closed: false
        })
    await ok('POST', `calls/${ringing.id}/end`, people.an.token, {})
    await expect.poll(async () => (await notices(page))[2]?.closed, { timeout: 15_000 }).toBe(true)

    // A click on the mention's: the message, lit up, and its inbox item read.
    await clickNotice(page, 1)
    await page.waitForURL(`**/channels/${serverId}/${channel.id}/${mention.id}`)
    await expect
        .poll(async () => {
            const inbox = await ok<{ items: { type: string; read_at: string | null }[] }>(
                'GET',
                'me/notifications',
                people.binh.token
            )
            // An's hanging up left a missed call after it.
            return inbox.items.find((item) => item.type === 'mention')?.read_at ?? null
        })
        .not.toBeNull()
    // The DM's: the DM.
    await clickNotice(page, 0)
    await page.waitForURL(`**/dm/${dm.id}`)

    // Bình's Solo, 5 minutes of focus and 1 of break (seconds here): its break, then its wait.
    const solo = await ok<{ phase_started_at: string; phase_ends_at: string }>(
        'POST',
        'me/solo-session',
        people.binh.token,
        { focus_minutes: 5, short_break_minutes: 1 }
    )
    const length = Date.parse(solo.phase_ends_at) - Date.parse(solo.phase_started_at)
    expect(length, 'Start the API with STUDY_MINUTE_MS=1000 (docs/e2e-testing.md)').toBeLessThanOrEqual(5500)
    await expect
        .poll(async () => (await notices(page)).slice(3), { timeout: 20_000 })
        .toMatchObject([
            { title: 'Focus time is up — short break, 1 minute', body: 'Studying solo · Round 1' },
            { title: 'Break is over — click to keep studying' }
        ])

    // With the tab in sight: none.
    await hide(page, false)
    const before = (await notices(page)).length
    await ok('POST', `channels/${dm.id}/messages`, people.an.token, { content: 'Ok', nonce: crypto.randomUUID() })
    await expect(page.getByRole('log', { name: 'Messages with An' })).toContainText('Ok')
    expect(await notices(page)).toHaveLength(before)
    expect(problems).toEqual([])
})
