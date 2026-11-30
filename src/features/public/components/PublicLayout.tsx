import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Languages, Moon, Sun } from 'lucide-react'
import { LogoLockup } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { useTheme, useThemeStore } from '@/hooks/useTheme'
import { cn } from '@/lib/utils'
import { AUTH_PATHS, useAuthStore } from '@/features/auth'
import '@/i18n/public'
import '../public.css'

const CONTACT = 'mailto:hieupt1003@gmail.com'

/**
 * The column every part of these pages lines up on: 1200 of content from
 * 1264 up, centred, so a wide window keeps it in the middle while the bar's
 * rule, the call band and the footer's rule run edge to edge (12 › E10);
 * padding 16, from 768 32.
 */
export const COLUMN = 'mx-auto w-full max-w-[1264px] px-4 md:px-8'

/**
 * The bar over the public pages (12 › Thanh trên), sticky: the logo, then
 * switching language and theme and the way in for a visitor; for someone
 * signed in, only "Open NezFocus", since language and theme follow the
 * account. Below 768 "Create account" goes (the hero has it just below),
 * below 360 "Sign in" too.
 */
function TopBar() {
    const { t, i18n } = useTranslation('public')
    const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
    const { setTheme } = useTheme()
    const resolvedTheme = useThemeStore((state) => state.resolvedTheme)
    const other = i18n.resolvedLanguage === 'vi' ? 'en' : 'vi'
    const themeLabel = resolvedTheme === 'dark' ? t('bar.lightTheme') : t('bar.darkTheme')

    return (
        <header className='sticky top-0 z-10 border-b bg-bg'>
            <div className={cn(COLUMN, 'flex h-14 items-center justify-between gap-2 md:h-16')}>
                <Link to='/' className='inline-flex rounded-input transition-opacity duration-micro hover:opacity-80'>
                    <LogoLockup />
                </Link>
                {isAuthenticated ? (
                    <Button asChild variant='outline' size='sm'>
                        <Link to='/study'>{t('bar.open')}</Link>
                    </Button>
                ) : (
                    <div className='flex items-center gap-1'>
                        <Button
                            variant='text'
                            size='sm'
                            className='text-text-secondary'
                            aria-label={t('bar.switchLanguage')}
                            title={t('bar.switchLanguage')}
                            onClick={() => void i18n.changeLanguage(other)}
                        >
                            <Languages aria-hidden='true' />
                            {other.toUpperCase()}
                        </Button>
                        <Button
                            variant='ghost'
                            size='icon'
                            aria-label={themeLabel}
                            title={themeLabel}
                            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                        >
                            {resolvedTheme === 'dark' ? <Sun aria-hidden='true' /> : <Moon aria-hidden='true' />}
                        </Button>
                        <Button asChild variant='text' className='hidden min-[360px]:inline-flex'>
                            <Link to={AUTH_PATHS.signIn}>{t('bar.signIn')}</Link>
                        </Button>
                        <Button asChild size='sm' className='hidden md:inline-flex'>
                            <Link to={AUTH_PATHS.register}>{t('bar.register')}</Link>
                        </Button>
                    </div>
                )}
            </div>
        </header>
    )
}

/** The footer (12 › Chân trang): who made it, the two texts and a way to write. */
function Footer() {
    const { t } = useTranslation('public')
    const link = (to: string, children: ReactNode) => (
        <Button asChild variant='text' size='sm'>
            {to.startsWith('mailto:') ? <a href={to}>{children}</a> : <Link to={to}>{children}</Link>}
        </Button>
    )
    return (
        <footer aria-label={t('footer.label')} className='border-t bg-bg'>
            <div
                className={cn(
                    COLUMN,
                    'flex flex-col gap-4 py-8 md:flex-row md:items-start md:justify-between md:py-12'
                )}
            >
                <div className='space-y-2'>
                    <LogoLockup />
                    <p className='text-body-sm text-text-secondary'>{t('footer.byline')}</p>
                </div>
                <nav className='-mx-3 flex flex-wrap'>
                    {link('/terms', t('footer.terms'))}
                    {link('/privacy', t('footer.privacy'))}
                    {link(CONTACT, t('footer.contact'))}
                </nav>
            </div>
        </footer>
    )
}

/**
 * A page outside the app (12): a link to skip to its content, shown when
 * focused, the bar, the page, the footer.
 */
export function PublicLayout({ children, className }: { children: ReactNode; className?: string }) {
    const { t } = useTranslation('public')
    return (
        <div className='flex min-h-dvh flex-col bg-bg'>
            <a
                href='#content'
                className='sr-only z-20 rounded-input bg-surface-2 px-3 py-2 text-body-sm text-text-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-2'
            >
                {t('skip')}
            </a>
            <TopBar />
            <main id='content' tabIndex={-1} className={cn('flex-1 outline-none', className)}>
                {children}
            </main>
            <Footer />
        </div>
    )
}
