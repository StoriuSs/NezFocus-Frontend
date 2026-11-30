import { expect, test, type Page } from '@playwright/test'
import { watchForProblems } from './helpers'

/**
 * The home page for visitors (S-PUB-01, 12 › Edge case), in a real browser:
 * what a link preview reads before any script, the layouts at 1440, 390 and
 * 320, and the screenshots. No API needed.
 */

/** No horizontal scroll (REQ-PUB-01, 12 › E11). */
const scrollsSideways = (page: Page) =>
    page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)

test('a link preview reads the title and the whole image address, without the app', async ({ request }) => {
    const html = await (await request.get('/')).text()
    const origin = new URL(test.info().project.use.baseURL!).origin
    expect(html).toContain(`<meta property="og:image" content="${origin}/og-image.png" />`)
    expect(html).toContain('<meta property="og:title" content="NezFocus — Học nhóm theo một nhịp chung" />')
    expect(html).toContain('<noscript>')
    expect(html).not.toContain('%SITE_URL%')
    const image = await request.get('/og-image.png')
    expect(image.ok()).toBe(true)
    expect(image.headers()['content-type']).toBe('image/png')
})

test.describe('at 1440', () => {
    test.use({ viewport: { width: 1440, height: 900 } })

    test('shows a visitor the page, its screenshots loading, with no page errors', async ({ page }) => {
        const problems = await watchForProblems(page)
        await page.goto('/')
        await expect(page.getByRole('heading', { level: 1, name: 'Never study alone' })).toBeVisible()
        await expect(page).toHaveTitle('NezFocus — Group study on one shared rhythm')

        // The hero's picture beside the text, from 1280 (12 › Bố cục 1440).
        const title = await page.getByRole('heading', { level: 1 }).boundingBox()
        const hero = page.getByRole('img', { name: /a study room in Focus/ })
        await expect(hero).toBeVisible()
        expect(await hero.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBe(1440)
        const shot = await hero.boundingBox()
        expect(shot!.x).toBeGreaterThan(title!.x + 400)
        expect(Math.round(shot!.width)).toBe(678)

        // Every screenshot arrives once scrolled to.
        for (const name of [/the hoi-dap channel/, /the Stats page/, /the to-do page/]) {
            const image = page.getByRole('img', { name })
            await image.scrollIntoViewIfNeeded()
            await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1440)
        }
        expect(await scrollsSideways(page)).toBe(false)
        expect(problems).toEqual([])
    })
})

test.describe('on a phone, 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('one column, buttons as wide as it, the crop of each screenshot, no sideways scroll', async ({ page }) => {
        await page.goto('/')
        const main = page.getByRole('main')
        const create = main.getByRole('link', { name: 'Create account' }).first()
        expect(Math.round((await create.boundingBox())!.width)).toBe(358)
        // The bar keeps Sign in, not Create account (the hero has it just below).
        const bar = page.getByRole('banner')
        await expect(bar.getByRole('link', { name: 'Sign in' })).toBeVisible()
        await expect(bar.getByRole('link', { name: 'Create account' })).toBeHidden()

        // The hero shows the ring's square (12 › Bố cục 390).
        const frame = (await page
            .getByRole('img', { name: /a study room in Focus/ })
            .locator('..')
            .boundingBox())!
        expect(Math.round(frame.width)).toBe(358)
        expect(Math.round(frame.height)).toBe(358)
        expect(await scrollsSideways(page)).toBe(false)

        await create.click()
        await page.waitForURL(/\/register$/)
    })
})

test.describe('on a small phone, 320', () => {
    test.use({ viewport: { width: 320, height: 640 } })

    test('the bar keeps the logo, language and theme only, and nothing scrolls sideways (E11)', async ({ page }) => {
        await page.goto('/')
        const bar = page.getByRole('banner')
        await expect(bar.getByRole('button', { name: 'Switch to Tiếng Việt' })).toBeVisible()
        await expect(bar.getByRole('link', { name: 'Sign in' })).toBeHidden()
        expect(await scrollsSideways(page)).toBe(false)
    })
})

test.describe('at 1440 zoomed to 200%, 720', () => {
    test.use({ viewport: { width: 720, height: 450 } })

    test('the phone layout, one column, and nothing scrolls sideways (E13)', async ({ page }) => {
        await page.goto('/')
        // The column is 720 less 16 each side: the buttons as wide as it, one under the other.
        const main = page.getByRole('main')
        const create = (await main.getByRole('link', { name: 'Create account' }).first().boundingBox())!
        const signIn = (await main.getByRole('link', { name: 'Sign in' }).first().boundingBox())!
        expect(Math.round(create.width)).toBe(688)
        expect(signIn.y).toBeGreaterThan(create.y + create.height)
        // The hero shows the ring's square.
        const frame = (await page
            .getByRole('img', { name: /a study room in Focus/ })
            .locator('..')
            .boundingBox())!
        expect(Math.round(frame.width)).toBe(688)
        expect(Math.round(frame.height)).toBe(688)
        expect(await scrollsSideways(page)).toBe(false)
    })
})

test.describe('a link to one section of the terms', () => {
    test.use({ viewport: { width: 1440, height: 900 } })

    test('opens at that section, clear of the sticky bar (12 › E14)', async ({ page }) => {
        await page.goto('/terms#4')
        const heading = page.getByRole('heading', { level: 2, name: '4. Conduct' })
        await expect(heading).toBeVisible()
        // Below the bar (64 and its rule), about 16 of air above it (`scroll-margin-top`), not lower down.
        const bar = (await page.getByRole('banner').boundingBox())!
        await expect.poll(async () => (await heading.boundingBox())!.y).toBeGreaterThanOrEqual(bar.y + bar.height + 12)
        expect((await heading.boundingBox())!.y).toBeLessThan(100)
    })
})
