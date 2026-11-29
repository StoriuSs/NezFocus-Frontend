import { expect, test, type Browser, type Page } from '@playwright/test'
import { apiUrl, asOwnClient, codeFromEmail, watchForProblems } from './helpers'

/**
 * Friends, DMs and 1-1 calls (M6): the milestone's "done when", two people in
 * their own browsers. An adds Bình by username with a note, Bình accepts on
 * the Friends page; An opens their DM from the friend's row and they write to
 * each other; An makes a video call, Bình answers with video, each sees the
 * other's camera, and the call's message lands in the DM. Then An calls while
 * Bình closes the tab: An is told Bình did not answer once 45 seconds are up
 * (D-245), and Bình, back, finds the missed call in the inbox and in the DM.
 * Last, An blocks Bình: Bình's composer turns into the one line said for
 * every reason (D-23), and the API refuses Bình exactly as it refuses Chi,
 * who shares nothing with An (CANNOT_MESSAGE_USER, SOCIAL-03, SOCIAL-04).
 *
 * Needs the API with LiveKit and Mailpit, like voice-rooms.spec.ts; Chromium
 * only (Firefox's fake devices do not reach LiveKit in Docker, M4 A3), so the
 * Firefox project leaves it out (playwright.config.ts).
 */
test.describe.configure({ mode: 'serial' })

const PASSWORD = 'Harbour-Lantern-42'
const stamp = Date.now().toString(36)
const ip = `198.51.100.${Math.floor(Math.random() * 254) + 1}`
const ZONE = 'Asia/Ho_Chi_Minh'
const NOTE = 'Ôn thi Giải tích cùng nhé'

type Who = 'an' | 'binh' | 'chi'
const people: Record<Who, { email: string; token: string; id: string; username: string }> = {} as never
let dmId: string

interface ApiError {
    meta: { type: string; code: string; message: string }
    data: Record<string, unknown>
}

async function call(method: string, path: string, token?: string, body?: object, key?: string) {
    const response = await fetch(`${apiUrl}/${path}`, {
        method,
        headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': ip,
            Origin: 'http://localhost:3001',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(key ? { 'Idempotency-Key': key } : {})
        },
        body: body ? JSON.stringify(body) : undefined
    })
    return { status: response.status, body: (await response.json().catch(() => null)) as unknown }
}

async function ok(method: string, path: string, token?: string, body?: object, key?: string) {
    const { status, body: answer } = await call(method, path, token, body, key)
    expect(status < 300, `${method} ${path}: ${status}`).toBe(true)
    return (answer as { data: unknown } | null)?.data
}

test.beforeAll(async ({ browserName }) => {
    const account = async (who: Who, displayName: string) => {
        const email = `e2e-social-${who}-${browserName}${stamp}@example.test`
        const username = `e2e_f${who.slice(0, 2)}${stamp}`
        const sentAt = new Date()
        await ok('POST', 'auth/email-code', undefined, { email })
        const { access_token: token } = (await ok('POST', 'auth/email-code/verify', undefined, {
            email,
            code: await codeFromEmail(email, 'code', sentAt)
        })) as { access_token: string }
        await ok('POST', 'auth/complete-account', token, {
            display_name: displayName,
            username,
            password: PASSWORD,
            timezone: ZONE,
            language: 'en',
            terms_accepted: true
        })
        const { id } = (await ok('GET', 'users/me', token)) as { id: string }
        people[who] = { email, token, id, username }
    }
    await account('an', 'An')
    await account('binh', 'Bình')
    await account('chi', 'Chi')
})

/** Someone's own browser, signed in, at `path`. */
async function openAs(browser: Browser, who: Who, path: string) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
    await asOwnClient(context)
    const page = await context.newPage()
    const problems = await watchForProblems(page)
    await page.goto('/login?method=password')
    await page.getByLabel('Email').fill(people[who].email)
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.waitForURL(/\/study$/)
    if (path !== '/study') await page.goto(path)
    return { context, page, problems }
}

const rail = (page: Page) => page.getByRole('navigation', { name: 'Servers' })
const pages = (page: Page) => page.getByRole('navigation', { name: 'Pages' })
const inbox = (page: Page) => page.getByRole('dialog', { name: 'Notifications' })
const composer = (page: Page, name: string) => page.getByRole('combobox', { name: `Message ${name}` })
const log = (page: Page, name: string) => page.getByRole('log', { name: `Messages with ${name}` })
const stage = (page: Page, name: string) => page.getByRole('region', { name: `Call with ${name}` })
const incoming = (page: Page) => page.getByRole('region', { name: 'Incoming call' })

/** How many of the <video>s in `area` play a picture (videoWidth is 0 until frames arrive). */
const picturesPlaying = (area: ReturnType<Page['locator']>) =>
    area
        .locator('video')
        .evaluateAll((videos) => videos.filter((video) => (video as HTMLVideoElement).videoWidth > 0).length)

test('An and Bình become friends, write in their DM, and talk on a video call', async ({ browser }) => {
    test.setTimeout(150_000)
    const an = await openAs(browser, 'an', '/friends')
    const binh = await openAs(browser, 'binh', '/study')

    // An adds Bình by username, with a note (SOCIAL-01). The header's button: the empty page has one too.
    await an.page.getByRole('button', { name: 'Add friend' }).first().click()
    const add = an.page.getByRole('dialog', { name: 'Add friend' })
    await add.getByLabel('Username').fill(people.binh.username)
    await add.getByRole('button', { name: 'Find' }).click()
    await expect(add.getByRole('region', { name: 'Bình' })).toContainText('No servers in common')
    await add.getByLabel('Note (optional)').fill(NOTE)
    await add.getByRole('button', { name: 'Send request' }).click()
    await expect(an.page.getByText('Friend request sent to Bình')).toBeVisible()

    // Bình hears of it at once, and accepts on the Friends page with the note shown.
    await expect(pages(binh.page).getByRole('button', { name: 'Notifications, 1 unread' })).toBeVisible({
        timeout: 15_000
    })
    await binh.page.goto('/friends?tab=pending')
    const request = binh.page.getByRole('listitem').filter({ has: binh.page.getByText('An', { exact: true }) })
    await expect(request).toContainText(`“${NOTE}”`)
    await request.getByRole('button', { name: 'Accept' }).click()
    await expect(binh.page.getByText('You and An are now friends')).toBeVisible()

    // An's list has Bình at once, with no reload; the row's 💬 opens their DM.
    await an.page.getByRole('tab', { name: 'All' }).click()
    await an.page.getByRole('button', { name: 'Message: Bình' }).click()
    await an.page.waitForURL(/\/dm\/[^/]+$/)
    dmId = new URL(an.page.url()).pathname.split('/')[2]
    await composer(an.page, 'Bình').fill('Chào Bình, tối nay ôn chương 3 nhé')
    await composer(an.page, 'Bình').press('Enter')
    await expect(log(an.page, 'Bình').getByText('Chào Bình, tối nay ôn chương 3 nhé')).toBeVisible()

    // Bình's messages column shows the DM with its unread message; opening it reads it.
    await binh.page.getByRole('link', { name: /^An, 1 unread message/ }).click()
    await binh.page.waitForURL(new RegExp(`/dm/${dmId}$`))
    await expect(log(binh.page, 'An').getByText('Chào Bình, tối nay ôn chương 3 nhé')).toBeVisible()
    await composer(binh.page, 'An').fill('Ok, 8 giờ nhé')
    await composer(binh.page, 'An').press('Enter')
    await expect(log(an.page, 'Bình').getByText('Ok, 8 giờ nhé')).toBeVisible({ timeout: 15_000 })

    // A video call (SOCIAL-05): Bình's card rings, Bình answers with video.
    await an.page.getByRole('button', { name: 'Video call' }).click()
    await expect(stage(an.page, 'Bình')).toContainText('Video calling…')
    const card = incoming(binh.page)
    await expect(card.getByText('An', { exact: true })).toBeVisible({ timeout: 15_000 })
    await expect(card).toContainText('Incoming video call')
    await card.getByRole('button', { name: 'Answer with video' }).click()

    // Each sees two pictures playing: their own camera and the other's.
    for (const [side, other] of [
        [an.page, 'Bình'],
        [binh.page, 'An']
    ] as const) {
        await expect.poll(() => picturesPlaying(stage(side, other)), { timeout: 20_000 }).toBe(2)
    }

    // An ends it: both are told, and the call's message is in the DM on both sides.
    await stage(an.page, 'Bình').getByRole('button', { name: 'End' }).click()
    await expect(stage(binh.page, 'An')).toContainText('Call ended', { timeout: 15_000 })
    await expect(
        log(an.page, 'Bình').getByRole('article', { name: /^You made a video call · under a minute/ })
    ).toBeVisible({
        timeout: 15_000
    })
    await expect(
        log(binh.page, 'An').getByRole('article', { name: /^An made a video call · under a minute/ })
    ).toBeVisible({
        timeout: 15_000
    })

    expect(an.problems).toEqual([])
    expect(binh.problems).toEqual([])
    await an.context.close()
    await binh.context.close()
})

test("Bình closes the tab while An's call rings: no answer for An, a missed call for Bình", async ({ browser }) => {
    test.setTimeout(150_000)
    const an = await openAs(browser, 'an', `/dm/${dmId}`)
    const binh = await openAs(browser, 'binh', '/study')

    await an.page.getByRole('button', { name: 'Voice call' }).click()
    await expect(incoming(binh.page).getByText('An', { exact: true })).toBeVisible({ timeout: 15_000 })
    const rangAt = Date.now()
    expect(binh.problems).toEqual([])
    await binh.context.close()

    // Nobody answers: 45 seconds after it started ringing (D-245). Timed from the card showing, a
    // moment after the API started the ring: 40 seconds at least, leaving room for that moment.
    await expect(stage(an.page, 'Bình')).toContainText('Bình did not answer', { timeout: 60_000 })
    expect(Date.now() - rangAt).toBeGreaterThan(40_000)

    // Bình comes back: the inbox has the missed call, and so has the DM, with Call back.
    const back = await openAs(browser, 'binh', '/study')
    const bell = pages(back.page).getByRole('button', { name: 'Notifications, 1 unread' })
    await expect(bell).toBeVisible({ timeout: 15_000 })
    await bell.click()
    const row = inbox(back.page).getByRole('link', { name: /Missed call from An/ })
    await expect(row).toBeVisible()
    await back.page.keyboard.press('Escape')
    await expect(inbox(back.page)).toBeHidden()
    // Opened through 💬 and the messages column, not from the inbox's row (which marks the item read itself).
    await rail(back.page)
        .getByRole('link', { name: /^Direct messages/ })
        .click()
    await back.page
        .getByRole('navigation', { name: 'Messages' })
        .getByRole('link', { name: /\bAn\b/ })
        .click()
    await back.page.waitForURL(new RegExp(`/dm/${dmId}$`))
    const missed = log(back.page, 'An').getByRole('article', { name: /^An called · Missed call/ })
    await expect(missed).toBeVisible()
    await expect(missed.getByRole('button', { name: 'Call back' })).toBeVisible()
    // Read in the DM: no count left.
    await expect(pages(back.page).getByRole('button', { name: 'Notifications', exact: true })).toBeVisible({
        timeout: 15_000
    })

    expect(an.problems).toEqual([])
    expect(back.problems).toEqual([])
    await an.context.close()
    await back.context.close()
})

test('An blocks Bình: Bình can no longer write, and is told the one line said for every reason', async ({
    browser
}) => {
    test.setTimeout(120_000)
    const an = await openAs(browser, 'an', '/friends?tab=all')
    const binh = await openAs(browser, 'binh', `/dm/${dmId}`)
    await expect(composer(binh.page, 'An')).toBeVisible()
    await expect(binh.page.getByRole('button', { name: 'Voice call' })).toBeVisible()
    await expect(binh.page.getByRole('button', { name: 'Video call' })).toBeVisible()

    // From the friend's ⋯ on the Friends page, asked first (SOCIAL-03).
    await an.page.getByRole('button', { name: 'More: Bình' }).click()
    await an.page.getByRole('menuitem', { name: 'Block' }).click()
    const ask = an.page.getByRole('dialog', { name: 'Block Bình?' })
    await ask.getByRole('button', { name: 'Block' }).click()
    await expect(ask).toBeHidden()
    await an.page.goto(`/dm/${dmId}`)
    await expect(an.page.getByText('You blocked Bình')).toBeVisible()
    await expect(composer(an.page, 'Bình')).toBeHidden()

    // Bình is not told who blocked whom: the composer turns into the line said for every reason.
    await expect(binh.page.getByRole('status').filter({ hasText: "You can't send messages to this user" })).toBeVisible(
        { timeout: 15_000 }
    )
    await expect(composer(binh.page, 'An')).toBeHidden()
    await expect(binh.page.getByRole('button', { name: 'Voice call' })).toBeHidden()
    await expect(binh.page.getByRole('button', { name: 'Video call' })).toBeHidden()

    // The API refuses Bình exactly as it refuses Chi, a stranger to An: same type, code and words.
    const fromBinh = await call(
        'POST',
        `channels/${dmId}/messages`,
        people.binh.token,
        { content: 'Sao vậy?', nonce: crypto.randomUUID() },
        crypto.randomUUID()
    )
    const callFromBinh = await call(
        'POST',
        `dms/${dmId}/calls`,
        people.binh.token,
        { video: false },
        crypto.randomUUID()
    )
    const fromChi = await call('POST', 'me/dms', people.chi.token, { user_id: people.an.id }, crypto.randomUUID())
    // Each answer also carries its own request id, time, duration and path: those are left out. The
    // words name the person refused ("Cannot reach user <id>"), An in all three.
    const said = ({ body }: { body: unknown }) => {
        const { meta, data } = body as ApiError
        const { path: _path, method: _method, ...rest } = data
        return { type: meta.type, code: meta.code, message: meta.message, data: rest }
    }
    expect(fromChi.status).toBe(403)
    expect(said(fromChi).type).toBe('CANNOT_MESSAGE_USER')
    for (const refused of [fromBinh, callFromBinh]) {
        expect(refused.status).toBe(403)
        expect(said(refused)).toEqual(said(fromChi))
    }

    expect(an.problems).toEqual([])
    expect(binh.problems).toEqual([])
    await an.context.close()
    await binh.context.close()
})
