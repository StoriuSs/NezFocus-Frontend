import { Suspense } from 'react'
import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import i18n from '@/i18n'
import { useAuthStore } from '@/features/auth'
import { useThemeStore } from '@/hooks/useTheme'
import { expectNoA11yViolations } from '@/test/a11y'
import { publicRoutes } from '@/features/public/routes'

function renderAt(at = '/') {
    const router = createMemoryRouter(
        [
            ...publicRoutes,
            { path: '/study', element: <h1>Study</h1> },
            { path: '/register', element: <h1>Register</h1> },
            { path: '/login', element: <h1>Sign in</h1> }
        ],
        { initialEntries: [at] }
    )
    render(
        <Suspense fallback={null}>
            <RouterProvider router={router} />
        </Suspense>
    )
    return router
}

describe('the home page (S-PUB-01)', () => {
    // The page is lazy: fetched once here, so no test waits on the first import.
    beforeAll(async () => {
        await import('@/features/public/pages/Landing')
    })

    beforeEach(async () => {
        await i18n.changeLanguage('vi')
        useAuthStore.setState({ isAuthenticated: false })
    })

    it('shows a visitor what NezFocus is, in the brand panel’s words (12 › Luật nhất quán 1)', async () => {
        renderAt()
        expect(await screen.findByRole('heading', { level: 1, name: 'Không học một mình' })).toBeInTheDocument()
        expect(document.title).toBe('NezFocus — Học nhóm theo một nhịp chung')
        const features = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
        expect(features).toEqual([
            i18n.t('authShell.brand.timer.title'),
            i18n.t('authShell.brand.counted.title'),
            i18n.t('authShell.brand.tasks.title'),
            'Còn có',
            'Rủ cả nhóm vào học'
        ])
        expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(6)
        expect(screen.getByText('Miễn phí. Chỉ cần email.')).toBeInTheDocument()
        expect(
            within(screen.getByRole('contentinfo')).getByText('Dự án học tập của Phạm Trung Hiếu.')
        ).toBeInTheDocument()
    })

    it('keeps each screenshot’s place before it loads, and describes it (E7)', async () => {
        renderAt()
        const shots = await screen.findAllByRole('img', { name: /^Ảnh chụp:/ })
        expect(shots).toHaveLength(4)
        for (const shot of shots) {
            expect(shot).toHaveAttribute('width', '1440')
            expect(shot).toHaveAttribute('height', '900')
        }
        expect(shots[0]).toHaveAttribute('loading', 'eager')
        expect(shots[1]).toHaveAttribute('loading', 'lazy')
    })

    it('leads to "Create account" from the hero and from the call band, and to "Sign in"', async () => {
        const router = renderAt()
        const main = await screen.findByRole('main')
        expect(within(main).getAllByRole('link', { name: 'Tạo tài khoản' })).toHaveLength(2)
        await userEvent.click(within(main).getByRole('link', { name: 'Đăng nhập' }))
        expect(router.state.location.pathname).toBe('/login')
    })

    it('lets a keyboard skip the bar, straight to the content (12 › Tương tác)', async () => {
        renderAt()
        const skip = await screen.findByRole('link', { name: 'Bỏ qua tới nội dung' })
        // The first stop of the page, before the bar's logo.
        await userEvent.tab()
        expect(skip).toHaveFocus()
        expect(skip).toHaveAttribute('href', '#content')
        // Where it leads can take the focus (a <main> cannot by itself).
        const main = screen.getByRole('main')
        expect(main).toHaveAttribute('id', 'content')
        main.focus()
        expect(main).toHaveFocus()
    })

    it('switches a visitor to the theme its button names, kept in this browser (12 › Thanh trên, D-123)', async () => {
        useThemeStore.getState().setTheme('dark')
        renderAt()
        await userEvent.click(await screen.findByRole('button', { name: 'Giao diện sáng' }))
        expect(useThemeStore.getState().resolvedTheme).toBe('light')
        expect(localStorage.getItem('theme')).toBe('light')
        expect(screen.getByRole('button', { name: 'Giao diện tối' })).toBeInTheDocument()
    })

    it('switches to English from the bar, title and tab too', async () => {
        renderAt()
        await userEvent.click(await screen.findByRole('button', { name: 'Chuyển sang English' }))
        expect(await screen.findByRole('heading', { level: 1, name: 'Never study alone' })).toBeInTheDocument()
        expect(document.title).toBe('NezFocus — Group study on one shared rhythm')
        expect(screen.getByText('Free. All you need is an email.')).toBeInTheDocument()
    })

    it('shows the screenshots of the app in the language on screen (12 › luật 4)', async () => {
        renderAt()
        const sources = () =>
            screen.getAllByRole('img', { name: /^(Ảnh chụp|Screenshot)/ }).map((image) => image.getAttribute('src'))
        expect(await screen.findAllByRole('img', { name: /^Ảnh chụp/ })).toHaveLength(4)
        expect(sources().every((src) => /-vi\.webp$/.test(src ?? ''))).toBe(true)
        await userEvent.click(screen.getByRole('button', { name: 'Chuyển sang English' }))
        await screen.findByRole('heading', { level: 1, name: 'Never study alone' })
        expect(sources().every((src) => /-en\.webp$/.test(src ?? ''))).toBe(true)
    })

    it('takes someone signed in into the app at the Study page, in place of / (K1, E16)', async () => {
        useAuthStore.setState({ isAuthenticated: true })
        const router = renderAt()
        expect(await screen.findByRole('heading', { name: 'Study' })).toBeInTheDocument()
        expect(router.state.historyAction).toBe('REPLACE')
        expect(screen.queryByRole('heading', { name: 'Không học một mình' })).toBeNull()
    })

    it('follows a sign-in in another tab into the app (E4)', async () => {
        renderAt()
        await screen.findByRole('heading', { level: 1, name: 'Không học một mình' })
        useAuthStore.setState({ isAuthenticated: true })
        expect(await screen.findByRole('heading', { name: 'Study' })).toBeInTheDocument()
    })

    it('has no critical or serious accessibility problem', async () => {
        renderAt()
        await screen.findByRole('heading', { level: 1, name: 'Không học một mình' })
        await expectNoA11yViolations()
    })
})
