import { expect, test, type Page } from '@playwright/test'
import { apiUrl, asOwnClient, codeFromEmail, watchForProblems } from './helpers'

/**
 * Ctrl+K and Ctrl+/ in a real browser, against the real API (S-CHAT-06,
 * S-CHAT-07, SRV-06): the keys reach the app even from the message box and
 * not the browser; the quick switcher finds a channel without its marks,
 * opens it, keeps the place just left on top of "Recent", opens a room's
 * page without joining it; the list of keys opens and closes with its key.
 *
 * Needs the API and Mailpit, like channels.spec.ts.
 */
test.describe.configure({ mode: 'serial' })

const PASSWORD = 'Harbour-Lantern-42'
const SERVER = 'Ôn thi Giải tích 2'

let email: string

/** A completed account owning one Study Server, made through the API. */
test.beforeAll(async ({ browserName }) => {
    email = `e2e-switch-${browserName}${Date.now().toString(36)}@example.test`
    const ip = `198.51.100.${Math.floor(Math.random() * 254) + 1}`
    const post = async (path: string, body: object, token?: string, key?: string) => {
        const response = await fetch(`${apiUrl}/${path}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Forwarded-For': ip,
                Origin: 'http://localhost:3001',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...(key ? { 'Idempotency-Key': key } : {})
            },
            body: JSON.stringify(body)
        })
        expect(response.ok, `POST ${path}: ${response.status}`).toBe(true)
        return (await response.json()) as { data: { access_token: string } | null }
    }
    const sentAt = new Date()
    await post('auth/email-code', { email })
    const verified = await post('auth/email-code/verify', { email, code: await codeFromEmail(email, 'code', sentAt) })
    const token = verified.data!.access_token
    await post(
        'auth/complete-account',
        {
            display_name: 'An',
            username: `e2e_k${Date.now().toString(36)}`,
            password: PASSWORD,
            timezone: 'Asia/Ho_Chi_Minh',
            language: 'en',
            terms_accepted: true
        },
        token
    )
    await post('servers', { name: SERVER, template: 'study' }, token, crypto.randomUUID())
})

async function openServer(page: Page) {
    await asOwnClient(page.context())
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/login?method=password')
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.waitForURL(/\/study$/)
    await page.getByRole('navigation', { name: 'Servers' }).getByRole('link', { name: SERVER }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'chao-mung' })).toBeVisible()
}

const switcher = (page: Page) => page.getByRole('dialog', { name: 'Quick switcher' })
const search = (page: Page) => switcher(page).getByRole('combobox', { name: 'Quick switcher' })

test('Ctrl+K finds a place by name and opens it; Recent starts with the place just left; a room is not joined', async ({
    page
}) => {
    const problems = await watchForProblems(page)
    await openServer(page)

    // From the message box, while typing: the box opens, not the browser's search.
    const composer = page.getByRole('combobox', { name: 'Message #chao-mung' })
    await composer.fill('xin chào')
    await page.keyboard.press('Control+k')
    await expect(search(page)).toBeFocused()
    // Nothing opened before in this browser but the place on screen (`no-recent`).
    await expect(switcher(page).getByText('Type a name to search.', { exact: false })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(switcher(page)).toBeHidden()
    // Focus back where it was, the words kept.
    await expect(composer).toBeFocused()
    await expect(composer).toHaveValue('xin chào')

    // The Header's box opens it too; "hoi" finds hoi-dap.
    await page.getByRole('button', { name: 'Quick switcher' }).first().click()
    await search(page).fill('hoi')
    await expect(switcher(page).getByRole('option')).toHaveCount(1)
    await expect(switcher(page).getByRole('option', { selected: true })).toHaveAccessibleName(
        `hoi-dap, channel, ${SERVER}`
    )
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1, name: 'hoi-dap' })).toBeVisible()
    await expect(switcher(page)).toBeHidden()

    // The place just left first, selected; Enter goes back.
    await page.keyboard.press('Control+k')
    await expect(switcher(page).getByText('RECENT')).toBeVisible()
    await expect(switcher(page).getByRole('option', { selected: true })).toHaveAccessibleName(
        `chao-mung, channel, ${SERVER}`
    )
    await page.keyboard.press('Control+k')
    await expect(switcher(page)).toBeHidden()

    // Without the marks: "phong hoc" finds the study room; Enter opens its page, not the room.
    await page.keyboard.press('Control+k')
    await search(page).fill('phong hoc')
    await expect(switcher(page).getByRole('option', { selected: true })).toHaveAccessibleName(
        /^Phòng học im lặng, room, /
    )
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Join room' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Leave room' })).toHaveCount(0)
    // A room's Header has no box (K9).
    await expect(page.getByRole('button', { name: 'Quick switcher' })).toHaveCount(0)
    expect(problems).toEqual([])
})

test('Ctrl+/ lists the keys, and closes with Ctrl+/; Ctrl+K does not open over it', async ({ page }) => {
    const problems = await watchForProblems(page)
    await openServer(page)
    await page.getByRole('combobox', { name: 'Message #chao-mung' }).click()
    await page.keyboard.press('Control+/')
    const keys = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
    await expect(keys).toBeVisible()
    await expect(keys.getByRole('listitem').first()).toHaveText('Quick switcher: Ctrl K')
    await page.keyboard.press('Control+k')
    await expect(switcher(page)).toHaveCount(0)
    await page.keyboard.press('Control+/')
    await expect(keys).toBeHidden()
    await expect(page.getByRole('combobox', { name: 'Message #chao-mung' })).toBeFocused()
    expect(problems).toEqual([])
})
