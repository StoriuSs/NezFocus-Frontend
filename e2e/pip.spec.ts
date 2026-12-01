import { expect, test, type Browser, type Page } from '@playwright/test'
import { apiUrl, asOwnClient, codeFromEmail, watchForProblems } from './helpers'

/**
 * The floating window (REQ-STUDY-11, C-33, S-ROOM-09, M7 L5), Chromium's
 * Document Picture-in-Picture: An and Bình in a study room, An starts its
 * session and opens the window from the room's Header: the phase, the
 * clock, Bình among those studying with An, Mic working from it; leaving
 * the room closes it. Then An's Solo: the window from the Solo page, its
 * break as it comes, closed as the Solo ends.
 *
 * Needs the API with LiveKit and Mailpit, and STUDY_MINUTE_MS=1000, like
 * study.spec.ts; Chromium only (Firefox has no Document Picture-in-Picture,
 * playwright.config.ts leaves it out).
 */
test.describe.configure({ mode: 'serial' })

const PASSWORD = 'Harbour-Lantern-42'
const stamp = Date.now().toString(36)
const ip = `198.51.100.${Math.floor(Math.random() * 254) + 1}`
const ROOM = 'Phòng học im lặng'

const people: Record<'an' | 'binh', { email: string; token: string }> = {} as never
let roomPath: string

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
    expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true)
    return ((await response.json()) as { data: unknown }).data
}

test.beforeAll(async ({ browserName }) => {
    const account = async (who: 'an' | 'binh', displayName: string) => {
        const email = `e2e-pip-${who}-${browserName}${stamp}@example.test`
        const sentAt = new Date()
        await call('POST', 'auth/email-code', undefined, { email })
        const { access_token: token } = (await call('POST', 'auth/email-code/verify', undefined, {
            email,
            code: await codeFromEmail(email, 'code', sentAt)
        })) as { access_token: string }
        await call('POST', 'auth/complete-account', token, {
            display_name: displayName,
            username: `e2e_p${who.slice(0, 2)}${stamp}`,
            password: PASSWORD,
            timezone: 'Asia/Ho_Chi_Minh',
            language: 'en',
            terms_accepted: true
        })
        people[who] = { email, token }
    }
    await account('an', 'An')
    await account('binh', 'Bình')
    const server = (await call('POST', 'servers', people.an.token, {
        name: 'Ôn thi Giải tích 2',
        template: 'study'
    })) as {
        id: string
        channels: { id: string; name: string; type: string }[]
    }
    const invite = (await call('POST', `servers/${server.id}/invites`, people.an.token, {
        max_age_seconds: null,
        max_uses: null
    })) as { code: string }
    await call('POST', `invites/${invite.code}/accept`, people.binh.token, {})
    const room = server.channels.find((channel) => channel.type === 'voice' && channel.name === ROOM)!
    roomPath = `/channels/${server.id}/${room.id}`
})

async function openAs(browser: Browser, who: 'an' | 'binh', path: string) {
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

/** Presses [⧉] and returns the floating window Chromium opens. */
async function openPip(page: Page, from: ReturnType<Page['getByRole']>): Promise<Page> {
    const opened = page.context().waitForEvent('page')
    await from.click()
    const pip = await opened
    await pip.setViewportSize({ width: 320, height: 180 })
    return pip
}

test("a room's floating window: its session and people, Mic from it, closed as one leaves", async ({ browser }) => {
    test.setTimeout(120_000)
    const an = await openAs(browser, 'an', roomPath)
    const binh = await openAs(browser, 'binh', roomPath)
    for (const one of [an, binh]) {
        await one.page.getByRole('button', { name: 'Join room' }).click()
        await expect(one.page.getByRole('button', { name: 'Leave room' })).toBeVisible({ timeout: 15_000 })
    }
    const header = an.page
    // No session yet: no [⧉] (07 study-room-idle).
    await expect(header.getByRole('button', { name: 'Open floating window' })).toHaveCount(0)
    await an.page.getByRole('button', { name: 'Start a 25 minute focus' }).click()

    const pip = await openPip(an.page, header.getByRole('button', { name: 'Open floating window' }))
    await expect(pip).toHaveTitle(`NezFocus · ${ROOM}`)
    await expect(pip.getByText('Focus', { exact: true })).toBeVisible()
    await expect(pip.getByRole('timer')).toHaveText(/^00:2\d$/)
    await expect(pip.getByText('1 studying with you')).toBeVisible()
    await expect(header.getByRole('button', { name: 'Close floating window' })).toHaveAttribute('aria-pressed', 'true')

    // Mic from the window: the room's own button follows.
    await pip.getByRole('button', { name: /^Unmute/ }).click()
    await expect(an.page.getByRole('button', { name: /^Mute/ }).first()).toBeVisible()

    // Leaving the room closes it (D-260).
    await an.page.getByRole('button', { name: 'Leave room' }).click()
    // An is the Host: asked first (D-44).
    await an.page.getByRole('dialog', { name: 'Leave the room?' }).getByRole('button', { name: 'Leave room' }).click()
    await expect.poll(() => pip.isClosed()).toBe(true)
    expect(an.problems).toEqual([])
    await binh.context.close()
    await an.context.close()
})

test("one's Solo in the floating window: its break as it comes, closed as it ends", async ({ browser }) => {
    test.setTimeout(60_000)
    const an = await openAs(browser, 'an', '/study/solo')
    const started = (await call('POST', 'me/solo-session', people.an.token, {
        focus_minutes: 5,
        short_break_minutes: 1
    })) as { phase_started_at: string; phase_ends_at: string }
    const length = Date.parse(started.phase_ends_at) - Date.parse(started.phase_started_at)
    expect(length, 'Start the API with STUDY_MINUTE_MS=1000 (docs/e2e-testing.md)').toBeLessThanOrEqual(5500)

    const pip = await openPip(an.page, an.page.getByRole('button', { name: 'Open floating window' }))
    await expect(pip).toHaveTitle('NezFocus · Study alone')
    await expect(pip.getByText('Study alone')).toBeVisible()
    await expect(pip.getByText('Short break', { exact: true })).toBeVisible({ timeout: 10_000 })
    await expect(pip.getByRole('button', { name: 'Keep going' })).toBeVisible({ timeout: 10_000 })

    // Its 10-minute wait (seconds here) runs out: the Solo is over, the window closes.
    await expect.poll(() => pip.isClosed(), { timeout: 20_000 }).toBe(true)
    expect(an.problems).toEqual([])
})
