import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { apiUrl, asOwnClient } from './helpers'

/**
 * The landing page's screenshots (S-PUB-01, D-262), taken from the real app:
 * four screens of An's evening, in Vietnamese then in English, dark, 1440 ×
 * 900, written to src/assets/landing/<screen>-<vi|en>.webp. Not a test: the
 * suite leaves it out unless LANDING_SHOTS is set (playwright.config.ts).
 *
 * 1. In the API repository: `DEMO_PASSWORD=... pnpm demo:world`. It builds
 *    the story's world (README › Bộ dữ liệu mẫu) so that the room's clock
 *    shows 18:42 of round 2 two and a half minutes later.
 * 2. At once, with the API (real minutes: no STUDY_MINUTE_MS) and Vite up:
 *    `LANDING_SHOTS=1 DEMO_PASSWORD=... pnpm test:e2e landing-shots --project=chromium`.
 *
 * Nine people sign in and join the room over LiveKit (the ring's seats are
 * LiveKit's), Tuấn opens the app (online, not in the room). When An's clock
 * shows 18:42 this page's clock stops (`page.clock.setFixedTime`, the
 * connections running on), and the clock, the dock and today's minutes stay
 * as they are while An goes from screen to screen, in the app, never
 * reloading: a reload would leave the room.
 */

const PASSWORD = process.env.DEMO_PASSWORD ?? ''

const DOMAIN = 'demo.example.test'
const SERVER = 'Ôn thi Giải tích 2'
const ROOM = 'Phòng học im lặng'
const OUT = path.join(process.cwd(), 'src', 'assets', 'landing')
/** The nine in the room, An first (the API's demo-world.ts), and Tuấn, online. */
const IN_ROOM = [
    'an.nguyen',
    'binh.tran',
    'chi.le',
    'dung.pham',
    'giang.vo',
    'ha.nguyen',
    'khanh.le',
    'lan.vu',
    'mai.tran'
]
const ONLINE = 'tuan.hoang'

const emailOf = (username: string) => `${username}@${DOMAIN}`

async function call<T>(method: string, route: string, token?: string, body?: object): Promise<T> {
    const response = await fetch(`${apiUrl}/${route}`, {
        method,
        headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': `198.51.100.${Math.floor(Math.random() * 254) + 1}`,
            Origin: 'http://localhost:3001',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: body ? JSON.stringify(body) : undefined
    })
    expect(response.ok, `${method} ${route}: ${response.status}`).toBe(true)
    return ((await response.json()) as { data: T }).data
}

/** Someone's own browser, signed in with the password, at `to`. */
async function openAs(browser: Browser, username: string, to: string, size = { width: 1440, height: 900 }) {
    const context = await browser.newContext({ viewport: size, locale: 'en-US', colorScheme: 'dark' })
    await asOwnClient(context)
    const page = await context.newPage()
    await page.goto('/login?method=password')
    await page.getByLabel('Email').fill(emailOf(username))
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.waitForURL(/\/study$/)
    await page.goto(to)
    return page
}

/** Into the room: "Vào lại ở đây" when the demo world has them in it already (D-236). */
async function join(page: Page) {
    await page.getByRole('button', { name: /^(Vào phòng|Vào lại ở đây)$/ }).click()
    await expect(page.getByRole('button', { name: 'Rời phòng' })).toBeVisible({ timeout: 20_000 })
}

/** Another page of the app, the way a link goes there: the router's, no reload. */
async function goInApp(page: Page, to: string) {
    await page.evaluate((target) => {
        const idx = ((window.history.state as { idx?: number } | null)?.idx ?? 0) + 1
        window.history.pushState({ usr: null, key: Math.random().toString(36).slice(2, 10), idx }, '', target)
        window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }))
    }, to)
    await page.waitForURL((url) => url.pathname === to)
}

/** The screen as a WebP, encoded by the browser (no image tool in the repository). */
async function shoot(page: Page, encoder: Page, name: string) {
    // No pointer over anything, no box with a focus ring: the page as one reads it.
    await page.mouse.move(30, 450)
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 15_000 })
    await page.waitForTimeout(800)
    const png = await page.screenshot()
    const dataUrl = await encoder.evaluate(async (base64) => {
        const image = new Image()
        image.src = `data:image/png;base64,${base64}`
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        canvas.getContext('2d')!.drawImage(image, 0, 0)
        return canvas.toDataURL('image/webp', 0.82)
    }, png.toString('base64'))
    fs.writeFileSync(path.join(OUT, `${name}.webp`), Buffer.from(dataUrl.split(',')[1], 'base64'))
}

test('the four screens of the landing page, in both languages', async ({ browser }) => {
    test.setTimeout(480_000)
    expect(PASSWORD, 'Set DEMO_PASSWORD, the one pnpm demo:world was given').not.toBe('')
    const { access_token: token } = await call<{ access_token: string }>('POST', 'auth/login', undefined, {
        email: emailOf('an.nguyen'),
        password: PASSWORD
    })
    const { servers } = await call<{ servers: { id: string; name: string }[] }>('GET', 'servers', token)
    const serverId = servers.find((server) => server.name === SERVER)!.id
    const { channels } = await call<{
        channels: { id: string; name: string; focus_session?: { phase_ends_at: string | null } | null }[]
    }>('GET', `servers/${serverId}`, token)
    const pathOf = (name: string) => `/channels/${serverId}/${channels.find((channel) => channel.name === name)!.id}`
    const roomPath = pathOf(ROOM)
    // When the clock shows 18:42 (the story's 21:47): half a second into that second, as it rounds up.
    const endsAt = channels.find((channel) => channel.name === ROOM)?.focus_session?.phase_ends_at
    expect(endsAt, 'No session in the room: run pnpm demo:world first').toBeTruthy()
    const storyMoment = Date.parse(endsAt!) - (18 * 60 + 42) * 1000 + 500

    // Everyone else first, so that An's ring is full; small windows, nobody looks at them.
    const small = { width: 800, height: 600 }
    const others: Record<string, Page> = {}
    for (const username of IN_ROOM.slice(1)) {
        others[username] = await openAs(browser, username, roomPath, small)
        await join(others[username])
    }
    await others['binh.tran'].getByRole('button', { name: /^Bật mic/ }).click()
    await others['chi.le'].getByRole('button', { name: 'Bật camera' }).click()
    await openAs(browser, ONLINE, pathOf('hoi-dap'), small)

    const an = await openAs(browser, 'an.nguyen', roomPath)
    await join(an)
    const encoderContext = await browser.newContext()
    const encoder = await encoderContext.newPage()

    // Stop An's clock at that moment (this machine runs the API too: one clock).
    expect(Date.now(), 'The room is past 18:42: run pnpm demo:world again, then this at once').toBeLessThan(storyMoment)
    await an.waitForTimeout(storyMoment - Date.now())
    await an.clock.setFixedTime(new Date(storyMoment))
    await expect(an.getByRole('timer').locator('span.font-numeric')).toHaveText('18:42')
    await expect(an.getByText('8 người đang Tập trung cùng bạn')).toBeVisible({ timeout: 20_000 })

    /** An's language, as a settings page in another tab sets it (settings-sync.ts): saved, then told. */
    const speak = async (language: 'vi' | 'en') => {
        const settings = await call<object>('PATCH', 'users/me/settings', token, { language })
        await an.evaluate((saved) => new BroadcastChannel('settings').postMessage(saved), settings)
        await expect(an.locator('html')).toHaveAttribute('lang', language)
    }

    // Each screen in Vietnamese, then at once in English, as first opened: an unread channel keeps its "New" line.
    const screens: [name: string, to: string, ready: RegExp][] = [
        ['room-focus', roomPath, /^(8 người đang Tập trung cùng bạn|8 people are focusing with you)$/],
        ['chat-dock', pathOf('hoi-dap'), /^Câu 4 đổi cận/],
        ['stats', '/study/stats', /^(Dài nhất|Longest) 14 (ngày|days)$/],
        ['tasks', '/tasks', /^Sửa lỗi đăng nhập$/]
    ]
    for (const [name, to, ready] of screens) {
        if (name === 'chat-dock') {
            // The chat's English words, loaded once in a channel already read: loading them in
            // hoi-dap would draw it anew, its "New" line gone with the read it had just made.
            await goInApp(an, pathOf('tai-lieu'))
            await speak('en')
            await expect(an.getByPlaceholder('Message #tai-lieu')).toBeVisible({ timeout: 15_000 })
            await speak('vi')
        }
        if (name !== 'room-focus') await goInApp(an, to)
        for (const language of ['vi', 'en'] as const) {
            if (language === 'en') await speak('en')
            await expect(an.getByText(ready).first()).toBeVisible({ timeout: 15_000 })
            await expect(an.getByText('18:42').first()).toBeVisible()
            await shoot(an, encoder, `${name}-${language}`)
        }
        // Vietnamese again: for the next screen, and for the next run or a demo.
        await speak('vi')
    }
})
