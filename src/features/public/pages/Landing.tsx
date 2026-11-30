import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
    Flame,
    Hash,
    LampDesk,
    Languages,
    ListChecks,
    MessageCircle,
    ScreenShare,
    Timer,
    Video,
    type LucideIcon
} from 'lucide-react'
import mascotHappy from '@/assets/mascot/runtime-happy-320.webp'
import roomFocusVi from '@/assets/landing/room-focus-vi.webp'
import roomFocusEn from '@/assets/landing/room-focus-en.webp'
import chatDockVi from '@/assets/landing/chat-dock-vi.webp'
import chatDockEn from '@/assets/landing/chat-dock-en.webp'
import statsVi from '@/assets/landing/stats-vi.webp'
import statsEn from '@/assets/landing/stats-en.webp'
import tasksVi from '@/assets/landing/tasks-vi.webp'
import tasksEn from '@/assets/landing/tasks-en.webp'
import { Mascot } from '@/components/brand/mascot/Mascot'
import { Button } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import '@/i18n/public'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'
import { AUTH_PATHS } from '@/features/auth'
import { COLUMN, PublicLayout } from '../components/PublicLayout'
import { ProductShot, type ShotCrop } from '../components/ProductShot'

/**
 * The screenshots of the real app in the language on screen (12 › Ảnh chụp
 * sản phẩm, luật 4; e2e/landing-shots.spec.ts takes them, D-262), each with
 * what a phone sees of it, as frame `fg2DN` of the .pen does: the ring and
 * its seats; the bar of the room one is in and the last messages; the streak
 * and today's progress; the tasks overdue and of today. In the screenshot's
 * own pixels.
 */
const SHOTS = {
    room: { src: { vi: roomFocusVi, en: roomFocusEn }, crop: { x: 616, y: 112, width: 520, height: 520 } },
    chat: { src: { vi: chatDockVi, en: chatDockEn }, crop: { x: 72, y: 520, width: 560, height: 380 } },
    stats: { src: { vi: statsVi, en: statsEn }, crop: { x: 952, y: 68, width: 368, height: 316 } },
    tasks: { src: { vi: tasksVi, en: tasksEn }, crop: { x: 336, y: 136, width: 520, height: 250 } }
} satisfies Record<string, { src: Record<'vi' | 'en', string>; crop: ShotCrop }>

/**
 * The three things NezFocus does differently, in the words of the sign-in
 * page's brand panel (12 › Luật nhất quán 1), the picture on alternate sides
 * from 1280.
 */
const FEATURES = [
    { key: 'timer', icon: LampDesk, shot: 'chat', pictureFirst: true },
    { key: 'counted', icon: Flame, shot: 'stats', pictureFirst: false },
    { key: 'tasks', icon: ListChecks, shot: 'tasks', pictureFirst: true }
] as const

const ALSO: { key: 'channels' | 'voice' | 'screen' | 'dm' | 'solo' | 'languages'; icon: LucideIcon }[] = [
    { key: 'channels', icon: Hash },
    { key: 'voice', icon: Video },
    { key: 'screen', icon: ScreenShare },
    { key: 'dm', icon: MessageCircle },
    { key: 'solo', icon: Timer },
    { key: 'languages', icon: Languages }
]

const WIDE = '(min-width: 1280px)'
const MEDIUM = '(min-width: 768px)'

/**
 * Runtime over the hero picture's lower left corner (12 › K5): 200 from 1280,
 * 160 from 768, 120 below, waving once as the page loads (not when less
 * movement is asked for: Mascot keeps the still picture then).
 */
function HeroMascot() {
    const wide = useMediaQuery(WIDE)
    const medium = useMediaQuery(MEDIUM)
    const { size, left, bottom } = wide
        ? { size: 200, left: -80, bottom: -56 }
        : medium
          ? { size: 160, left: -16, bottom: -45 }
          : { size: 120, left: -8, bottom: -34 }
    return (
        <Mascot
            mood='happy'
            wave
            size={size}
            still={mascotHappy}
            loadWhen='all'
            className='absolute'
            style={{ left, bottom }}
        />
    )
}

/**
 * The home page for visitors (S-PUB-01, REQ-PUB-01, D-123), answering in one
 * scroll what NezFocus is, for whom, how it differs, how to start and who
 * made it: hero, three features, "Also included", a call to sign up, the
 * footer. One column below 1280 (12 › Bố cục 768, 390); two from 1280.
 * Someone signed in never sees it: `/` takes them into the app (routes.tsx).
 */
export default function Landing() {
    const { t, i18n } = useTranslation('public')
    const { t: tc } = useTranslation()
    const language = i18n.resolvedLanguage === 'vi' ? 'vi' : 'en'
    useDocumentTitle(t('landing.tab'), { whole: true })

    return (
        <PublicLayout>
            <section
                className={cn(
                    COLUMN,
                    'flex flex-col gap-8 pb-14 pt-10 md:gap-10 md:pb-20 md:pt-16 xl:flex-row xl:items-center xl:pb-[120px] xl:pt-24'
                )}
            >
                <div className='flex flex-col gap-6 xl:w-[480px] xl:shrink-0'>
                    <h1 className='text-balance text-display text-text-primary md:max-w-[480px] md:text-hero'>
                        {tc('authShell.brand.title')}
                    </h1>
                    <p className='max-w-[480px] text-body text-text-secondary'>{t('landing.description')}</p>
                    <div className='flex flex-col gap-3 md:flex-row'>
                        <Button asChild>
                            <Link to={AUTH_PATHS.register}>{t('bar.register')}</Link>
                        </Button>
                        <Button asChild variant='outline'>
                            <Link to={AUTH_PATHS.signIn}>{t('bar.signIn')}</Link>
                        </Button>
                    </div>
                    <p className='text-label text-text-tertiary'>{t('landing.free')}</p>
                </div>
                <div className='relative xl:w-[680px] xl:shrink-0'>
                    <ProductShot
                        src={SHOTS.room.src[language]}
                        crop={SHOTS.room.crop}
                        alt={t('landing.shot.room')}
                        eager
                    />
                    <HeroMascot />
                </div>
            </section>

            <div className={cn(COLUMN, 'flex flex-col gap-14 pb-20 md:gap-20 xl:gap-[120px] xl:pb-[120px]')}>
                {FEATURES.map(({ key, icon: Icon, shot, pictureFirst }) => (
                    <section key={key} className='flex flex-col gap-6 xl:flex-row xl:items-center xl:gap-20'>
                        <div className='flex flex-col gap-3 xl:w-[440px] xl:shrink-0'>
                            <Icon className='size-6 text-primary' aria-hidden='true' />
                            <h2 className='text-title-1 text-text-primary'>{tc(`authShell.brand.${key}.title`)}</h2>
                            <p className='text-body text-text-secondary'>{t(`landing.${key}`)}</p>
                        </div>
                        <ProductShot
                            src={SHOTS[shot].src[language]}
                            crop={SHOTS[shot].crop}
                            alt={t(`landing.shot.${shot}`)}
                            className={cn('xl:w-[680px] xl:shrink-0', pictureFirst && 'xl:order-first')}
                        />
                    </section>
                ))}
            </div>

            <section className={cn(COLUMN, 'flex flex-col gap-8 pb-20 xl:pb-[120px]')}>
                <h2 className='text-title-2 text-text-primary'>{t('landing.also.title')}</h2>
                <ul className='grid gap-x-10 gap-y-8 md:grid-cols-2 xl:grid-cols-3'>
                    {ALSO.map(({ key, icon: Icon }) => (
                        <li key={key} className='flex flex-col gap-2'>
                            <Icon className='size-5 text-text-secondary' aria-hidden='true' />
                            <h3 className='text-headline text-text-primary'>{t(`landing.also.${key}.title`)}</h3>
                            <p className='text-body-sm text-text-secondary'>{t(`landing.also.${key}.detail`)}</p>
                        </li>
                    ))}
                </ul>
            </section>

            <section className='bg-surface-1'>
                <div
                    className={cn(
                        COLUMN,
                        'flex flex-col gap-6 py-14 xl:flex-row xl:items-center xl:justify-between xl:py-20'
                    )}
                >
                    <div className='flex max-w-[720px] flex-col gap-2'>
                        <h2 className='text-title-1 text-text-primary'>{t('landing.cta.title')}</h2>
                        <p className='text-body text-text-secondary'>{t('landing.cta.detail')}</p>
                    </div>
                    <Button asChild className='md:self-start xl:self-auto'>
                        <Link to={AUTH_PATHS.register}>{t('bar.register')}</Link>
                    </Button>
                </div>
            </section>
        </PublicLayout>
    )
}
