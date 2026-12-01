import { expect, test, type Browser, type Page } from '@playwright/test'
import { apiUrl, asOwnClient, codeFromEmail, watchForProblems } from './helpers'

/**
 * Reports against the real API (REQ-SAFE-01, 11 S-MOD-05, 04 S-SET-08,
 * D-264): Phong reports Khánh's message from its menu; An, the owner, sees
 * it on the Reports page, with the chip on the server's name and the inbox
 * item of the wave; a profile reported meanwhile joins the page at once
 * (`report.changed`); An times Khánh out from the card with the message
 * deleted too, and Phong is told the report was reviewed, nothing more.
 *
 * Needs the API and Mailpit, like moderation.spec.ts. With E2E_SHOTS set to a
 * folder, it also saves the screens compared with their frames.
 */
test.describe.configure({ mode: 'serial' })

const PASSWORD = 'Harbour-Lantern-42'
const stamp = Date.now().toString(36)
const ip = `198.51.100.${Math.floor(Math.random() * 254) + 1}`
const SERVER = 'Ôn thi Giải tích 2'
const SHOTS = process.env.E2E_SHOTS

const emails: Record<string, string> = {}
const tokens: Record<string, string> = {}
const ids: Record<string, string> = {}
let serverId: string
let hoiDap: string

async function call(method: string, path: string, body?: object, token?: string, key?: string) {
    return fetch(`${apiUrl}/${path}`, {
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
}

async function ok(method: string, path: string, body?: object, token?: string, key?: string) {
    const response = await call(method, path, body, token, key)
    expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true)
    return (await response.json()) as { data: never }
}

test.beforeAll(async ({ browserName }) => {
    for (const [who, name] of [
        ['an', 'An'],
        ['khanh', 'Khánh'],
        ['phong', 'Phong']
    ]) {
        const email = `e2e-rep-${who}-${browserName}${stamp}@example.test`
        const sentAt = new Date()
        await ok('POST', 'auth/email-code', { email })
        const verified: { access_token: string; user: { id: string } } = (
            await ok('POST', 'auth/email-code/verify', { email, code: await codeFromEmail(email, 'code', sentAt) })
        ).data
        await ok(
            'POST',
            'auth/complete-account',
            {
                display_name: name,
                username: `e2e_r${who.slice(0, 2)}${stamp}`,
                password: PASSWORD,
                timezone: 'Asia/Ho_Chi_Minh',
                language: 'en',
                terms_accepted: true
            },
            verified.access_token
        )
        emails[who] = email
        tokens[who] = verified.access_token
        ids[who] = ((await ok('GET', 'users/me', undefined, verified.access_token)) as { data: { id: string } }).data.id
    }
    const server: { id: string; channels: { id: string; name: string }[] } = (
        await ok('POST', 'servers', { name: SERVER, template: 'study' }, tokens.an, crypto.randomUUID())
    ).data
    serverId = server.id
    hoiDap = server.channels.find((channel) => channel.name === 'hoi-dap')!.id
    const invite: { code: string } = (
        await ok(
            'POST',
            `servers/${serverId}/invites`,
            { max_age_seconds: null, max_uses: null },
            tokens.an,
            crypto.randomUUID()
        )
    ).data
    for (const who of ['khanh', 'phong']) await ok('POST', `invites/${invite.code}/accept`, {}, tokens[who])
    await ok(
        'POST',
        `channels/${hoiDap}/messages`,
        { content: 'Bán đề thi giữa kỳ có đáp án 50k, ai cần inbox mình', nonce: crypto.randomUUID() },
        tokens.khanh,
        crypto.randomUUID()
    )
})

const shoot = async (page: Page, name: string) => {
    if (!SHOTS) return
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

async function open(browser: Browser, who: string): Promise<{ page: Page; problems: string[] }> {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
    const page = await context.newPage()
    const problems = await watchForProblems(page)
    await asOwnClient(context)
    await page.goto('/login?method=password')
    await page.getByLabel('Email').fill(emails[who]!)
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.waitForURL(/\/study$/)
    return { page, problems }
}

test('a report from the message menu reaches the owner, who handles it from the card', async ({ browser }) => {
    test.setTimeout(150_000)

    // Phong reports Khánh's message: Scam, with what happened.
    const phong = await open(browser, 'phong')
    await phong.page.goto(`/channels/${serverId}/${hoiDap}`)
    const message = phong.page.getByRole('article', { name: /^Khánh, .*Bán đề thi giữa kỳ/ })
    await message.hover({ timeout: 20_000 })
    await message.getByRole('button', { name: 'More' }).click()
    await phong.page.getByRole('menuitem', { name: 'Report message' }).click()
    const dialog = phong.page.getByRole('dialog', { name: 'Report message' })
    await expect(dialog.getByText('NezFocus does not tell Khánh who reported.')).toBeVisible()
    await dialog.getByRole('radio', { name: 'Scam' }).check()
    await dialog.getByLabel('More detail (optional)').fill('Đòi chuyển khoản trước, đề không phải đề thật.')
    await shoot(phong.page, 'mod05-choose-reason')
    await dialog.getByRole('button', { name: 'Send report' }).click()
    await expect(phong.page.getByText('Report sent')).toBeVisible()
    await shoot(phong.page, 'mod05-sent')
    await phong.page.getByRole('button', { name: 'Done' }).click()

    // An: the chip on the server's name, the item of the wave in the inbox, the card on the page.
    const an = await open(browser, 'an')
    await an.page.goto(`/channels/${serverId}/${hoiDap}`)
    await expect(an.page.getByRole('button', { name: `${SERVER}, 1 report waiting` })).toBeVisible({ timeout: 20_000 })
    await an.page.getByRole('button', { name: /^Notifications/ }).click()
    const item = an.page.getByRole('link', { name: new RegExp(`New reports to review in ${SERVER}`) })
    await expect(item).toBeVisible()
    await item.click()
    await an.page.waitForURL(/\/settings\/reports\?tab=open$/)
    const card = an.page.getByRole('article', { name: "Reports about Khánh's message, 1 report" })
    await expect(card.getByText('Scam')).toBeVisible()
    await expect(card.getByText('“Đòi chuyển khoản trước, đề không phải đề thật.”')).toBeVisible()
    await expect(card.getByText('Phong')).toHaveCount(0)

    // Phong reports Khánh's profile meanwhile: the card comes in without a reload.
    await ok(
        'POST',
        'reports',
        { server_id: serverId, user_id: ids.khanh, reason: 'impersonation' },
        tokens.phong,
        crypto.randomUUID()
    )
    await expect(an.page.getByRole('article', { name: "Reports about Khánh's profile, 1 report" })).toBeVisible({
        timeout: 20_000
    })

    await shoot(an.page, 'set08-pending')
    // Time Khánh out from the message's card, the message deleted with it.
    await card.getByRole('button', { name: 'Act on Khánh' }).click()
    await an.page.getByRole('menuitem', { name: 'Time out' }).click()
    const timeout = an.page.getByRole('dialog', { name: 'Time out Khánh' })
    await expect(timeout.getByRole('checkbox', { name: 'Also delete the reported message' })).toBeChecked()
    await shoot(an.page, 'set08-act-dialog')
    await timeout.getByRole('button', { name: 'Time out' }).click()
    await expect(an.page.getByText('Message deleted and Khánh timed out for 1 hour')).toBeVisible()
    await expect(card).toHaveCount(0)
    // Gone from the channel Phong still has open.
    await expect(message).toHaveCount(0, { timeout: 20_000 })

    // Handled: the row says who did what.
    await an.page.getByRole('tab', { name: 'Handled' }).click()
    await expect(
        an.page.getByRole('button', {
            name: /Khánh's message · #hoi-dap.*An deleted the message and timed them out for 1 hour/
        })
    ).toBeVisible()
    await shoot(an.page, 'set08-handled')

    // Phong is told it was reviewed, nothing of what or who.
    await phong.page.getByRole('button', { name: /^Notifications/ }).click()
    const reviewed = phong.page.getByRole('link', { name: /Your report about Khánh's message has been reviewed/ })
    await expect(reviewed).toBeVisible({ timeout: 20_000 })
    await expect(reviewed).not.toContainText('timed out')
    await shoot(phong.page, 'mod05-reviewed')

    expect(an.problems).toEqual([])
    expect(phong.problems).toEqual([])
})
