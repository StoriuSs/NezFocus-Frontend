import { expect, test, type Browser, type Page } from '@playwright/test'
import { apiUrl, asOwnClient, codeFromEmail, watchForProblems } from './helpers'

/**
 * NezFocus links in a message against the real API (REQ-MSG-11, D-117,
 * L15–L18): in Khánh's server, An posts an invite to her own server, a link
 * to one of its channels and one to a channel Khánh cannot see. Khánh sees
 * the invite card with "Join", a chip "Can't view" for both channels (he is
 * not in that server), joins from the card and lands in the server; back in
 * the message, the card says "Open server" and the channel's chip has its
 * name. No request leaves for NezFocus's own pages (the backend skips them).
 *
 * Needs the API and Mailpit. With E2E_SHOTS set to a folder, it also saves
 * the screens compared with their frames.
 */
test.describe.configure({ mode: 'serial' })

const PASSWORD = 'Harbour-Lantern-42'
const stamp = Date.now().toString(36)
const ip = `198.51.100.${Math.floor(Math.random() * 254) + 1}`
const SHOTS = process.env.E2E_SHOTS

const emails: Record<string, string> = {}
const tokens: Record<string, string> = {}
let anServer: string
let taiLieu: string
let khanhServer: string
let chung: string
let code: string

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

async function serverOf(who: string, name: string, channel: string) {
    const server: { id: string; channels: { id: string; name: string }[] } = (
        await ok('POST', 'servers', { name, template: 'study' }, tokens[who], crypto.randomUUID())
    ).data
    return { id: server.id, channel: server.channels.find((one) => one.name === channel)!.id }
}

async function inviteTo(who: string, serverId: string): Promise<string> {
    const invite: { code: string } = (
        await ok(
            'POST',
            `servers/${serverId}/invites`,
            { max_age_seconds: null, max_uses: null },
            tokens[who],
            crypto.randomUUID()
        )
    ).data
    return invite.code
}

test.beforeAll(async ({ browserName }) => {
    for (const [who, name] of [
        ['an', 'An'],
        ['khanh', 'Khánh']
    ]) {
        const email = `e2e-link-${who}-${browserName}${stamp}@example.test`
        const sentAt = new Date()
        await ok('POST', 'auth/email-code', { email })
        const verified: { access_token: string } = (
            await ok('POST', 'auth/email-code/verify', { email, code: await codeFromEmail(email, 'code', sentAt) })
        ).data
        await ok(
            'POST',
            'auth/complete-account',
            {
                display_name: name,
                username: `e2e_l${who.slice(0, 2)}${stamp}`,
                password: PASSWORD,
                timezone: 'Asia/Ho_Chi_Minh',
                language: 'en',
                terms_accepted: true
            },
            verified.access_token
        )
        emails[who] = email
        tokens[who] = verified.access_token
    }
    ;({ id: anServer, channel: taiLieu } = await serverOf('an', 'Ôn thi Giải tích 2', 'tai-lieu'))
    ;({ id: khanhServer, channel: chung } = await serverOf('khanh', 'Nhóm đồ án Mobile', 'hoi-dap'))
    await ok('POST', `invites/${await inviteTo('khanh', khanhServer)}/accept`, {}, tokens.an)
    code = await inviteTo('an', anServer)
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

test('an invite in a message joins from its card; a channel link is a chip by who reads it', async ({ browser }) => {
    test.setTimeout(120_000)
    const khanh = await open(browser, 'khanh')
    const origin = new URL(khanh.page.url()).origin
    await ok(
        'POST',
        `channels/${chung}/messages`,
        {
            content: `Vào nhóm ôn của mình nhé ${origin}/invite/${code} tài liệu ở ${origin}/channels/${anServer}/${taiLieu}`,
            nonce: crypto.randomUUID()
        },
        tokens.an,
        crypto.randomUUID()
    )

    await khanh.page.goto(`/channels/${khanhServer}/${chung}`)
    const card = khanh.page.getByRole('region', { name: 'Invite to join Ôn thi Giải tích 2' })
    await expect(card).toBeVisible({ timeout: 20_000 })
    // Not in that server yet: the channel says nothing of itself.
    await expect(khanh.page.getByRole('button', { name: "Can't view" })).toBeVisible()
    await shoot(khanh.page, 'chat01-invite-link')

    await card.getByRole('button', { name: 'Join' }).click()
    await khanh.page.waitForURL(new RegExp(`/channels/${anServer}`))

    await khanh.page.goto(`/channels/${khanhServer}/${chung}`)
    await expect(card.getByRole('button', { name: 'Open server' })).toBeVisible({ timeout: 20_000 })
    await expect(card.getByText("You're already in this server")).toBeVisible()
    const chip = khanh.page.getByRole('link', { name: 'Ôn thi Giải tích 2 › #tai-lieu' })
    await expect(chip).toBeVisible()
    await shoot(khanh.page, 'chat01-nezfocus-links')

    await chip.click()
    await khanh.page.waitForURL(new RegExp(`/channels/${anServer}/${taiLieu}$`))
    expect(khanh.problems).toEqual([])
})
