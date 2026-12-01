import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Pause, Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '@/i18n/study'
import '../../study.css'
import { DOCK_BUTTON } from '@/components/shell/DockFrame'
import { Avatar, AvatarFallback, AvatarImage, AvatarInitial } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { dressPip, usePipWindow } from '@/hooks/usePipWindow'
import { PHASE_ROOM } from '@/lib/phase-colors'
import { accountTimeZone, timeIn } from '@/lib/time-zones'
import { cn } from '@/lib/utils'
import { useSoloCommand } from '../../api/useSolo'
import { useCycleLine } from '../../hooks/useCycleLine'
import { useSessionClock } from '../../hooks/useSessionClock'
import { clockText, phaseGone, remainingMs } from '../../lib/phases'
import { soloLine } from '../../lib/solo-words'
import { waitLeftMs } from '../../lib/solo'
import type { AnySession, FocusSession, SessionPhase } from '../../types'
import { MiniRing } from '../MiniRing'
import { PhaseBadge } from '../PhaseBadge'

/** Someone in the room, as the floating window shows them: their avatar. */
export interface PipPerson {
    id: string
    displayName: string | null
    username: string | null
    avatarUrl: string | null
}

/** The room the floating window shows (servers hands it): its name, the others in their seats' order, Mic and Camera. */
export interface PipRoom {
    channelId: string
    name: string
    me: string
    others: readonly PipPerson[]
    /** Mic and Camera (voice's). */
    controls: ReactNode
}

/** The ground's colour under the avatars' rings (C-33: ringed in the window's ground). */
const GROUND: Record<SessionPhase, string> = {
    focus: 'rgb(var(--phase-focus-room))',
    short_break: 'rgb(var(--phase-short-room))',
    long_break: 'rgb(var(--phase-long-room))'
}
/** The window's body: no margin, the app's ground and type under the face. */
const BODY = 'm-0 overflow-hidden bg-bg font-text text-text-primary'
/** C-33's avatars: 22, each 14 to the right of the one before. */
const AVATAR = { width: 22, height: 22 }

/**
 * The floating window (C-33, S-ROOM-09, D-58), drawn into the window open
 * (`usePipWindow`) with a portal: the mini ring, the phase (PhaseBadge `M`),
 * what is left counting each second on the window's own timers, the cycle's
 * line; under them, in a room, three of the others and how many study with
 * one, with Mic and Camera; in one's Solo "Học một mình" with Tạm dừng /
 * Tiếp tục, and once its break is over its wait with Học tiếp. The ground is
 * the phase's (`phase-*-room`; a Solo waiting `bg`). No Leave, no mascot.
 * Its title names the room ("NezFocus · Phòng học im lặng").
 */
export default function PipFace({ session, room }: { session: AnySession; room?: PipRoom }) {
    const { t } = useTranslation('study')
    const pip = usePipWindow((state) => state.window)
    const title = t('pip.title', { place: room?.name ?? t('solo.title') })
    useEffect(() => dressPip(title, BODY), [pip, title])
    if (!pip) return null
    return createPortal(<Face session={session} room={room} on={pip} />, pip.document.body)
}

function Face({ session, room, on }: { session: AnySession; room?: PipRoom; on: Window }) {
    const { t } = useTranslation('study')
    const now = useSessionClock(session, on)
    const waiting = session.status === 'waiting'
    const paused = session.status === 'paused'
    const left = waiting ? waitLeftMs(session as FocusSession, now) : remainingMs(session, now)
    return (
        <main
            className={cn('flex h-screen flex-col justify-center gap-3', waiting ? 'bg-bg' : PHASE_ROOM[session.phase])}
            style={{ padding: '14px 16px' }}
        >
            <div className='flex items-center' style={{ gap: 14 }}>
                <MiniRing phase={waiting ? undefined : session.phase} gone={waiting ? 0 : phaseGone(session, now)} />
                <div className='flex min-w-0 flex-1 flex-col'>
                    <PhaseBadge phase={session.phase} paused={paused} waiting={waiting} className='whitespace-nowrap' />
                    <span
                        role='timer'
                        aria-label={t('pip.left', { clock: clockText(left) })}
                        className={cn(
                            'font-numeric text-stat tabular-nums',
                            paused ? 'text-text-secondary' : 'text-text-primary'
                        )}
                    >
                        {clockText(left)}
                    </span>
                    {room ? (
                        <RoomLine session={session} room={room} />
                    ) : (
                        <span className='truncate text-label text-text-secondary'>
                            {waiting && 'waitingUntil' in session && session.waitingUntil
                                ? t('pip.continueBefore', {
                                      time: timeIn(accountTimeZone(), new Date(session.waitingUntil))
                                  })
                                : soloLine(t, session as FocusSession)}
                        </span>
                    )}
                </div>
            </div>
            <div className='flex h-8 items-center gap-2'>
                {room ? <People session={session} room={room} /> : <SoloRow session={session as FocusSession} />}
            </div>
        </main>
    )
}

/** The room's cycle line, as the ring's (C-18 › Dòng chu kỳ). */
function RoomLine({ session, room }: { session: AnySession; room: PipRoom }) {
    const nameOf = (userId: string) => {
        const person = room.others.find((one) => one.id === userId)
        return person?.displayName ?? person?.username ?? ''
    }
    const { text } = useCycleLine(session, {
        channelId: room.channelId,
        me: room.me,
        nameOf,
        canResume: false,
        syncing: false
    })
    return <span className='truncate text-label text-text-secondary'>{text}</span>
}

/**
 * Three of the others, in their seats' order, and how many study with one
 * (C-33): paused "{N} người đang chờ cùng bạn", a break "{N} người đang
 * nghỉ"; alone, neither. Mic and Camera at the end.
 */
function People({ session, room }: { session: AnySession; room: PipRoom }) {
    const { t } = useTranslation('study')
    const count = room.others.length
    const words =
        session.status === 'paused'
            ? t('pip.waitingWith', { count })
            : session.phase === 'focus'
              ? t('pip.studyingWith', { count })
              : t('pip.resting', { count })
    return (
        <>
            {count > 0 ? (
                <>
                    <span aria-hidden='true' className='flex shrink-0 items-center'>
                        {room.others.slice(0, 3).map((person, index) => (
                            <Avatar
                                key={person.id}
                                className='shrink-0'
                                style={{
                                    ...AVATAR,
                                    marginLeft: index > 0 ? -8 : 0,
                                    boxShadow: `0 0 0 2px ${GROUND[session.phase]}`
                                }}
                            >
                                <AvatarImage src={person.avatarUrl ?? undefined} alt='' className='object-cover' />
                                <AvatarFallback className='bg-surface-3 text-micro font-semibold text-text-primary'>
                                    <AvatarInitial name={person.displayName ?? person.username} />
                                </AvatarFallback>
                            </Avatar>
                        ))}
                    </span>
                    <span className='min-w-0 truncate text-label text-text-secondary'>{words}</span>
                </>
            ) : null}
            <span className='flex-1' />
            {room.controls}
        </>
    )
}

/** One's Solo (C-33, 08 Q12): "Học một mình" and Tạm dừng / Tiếp tục; its wait, Học tiếp. */
function SoloRow({ session }: { session: FocusSession }) {
    const { t } = useTranslation('study')
    const command = useSoloCommand(session)
    const send = (next: 'pause' | 'resume' | 'continue') => {
        if (!command.isPending) command.mutate(next)
    }
    if (session.status === 'waiting')
        return (
            <Button type='button' size='sm' onClick={() => send('continue')}>
                {t('dock.continue')}
            </Button>
        )
    const paused = session.status === 'paused'
    const label = paused ? t('dock.resume') : t('dock.pause')
    return (
        <>
            <span className='min-w-0 flex-1 truncate text-label text-text-secondary'>{t('solo.title')}</span>
            <IconButton
                label={label}
                title={label}
                className={cn(DOCK_BUTTON, 'rounded-full')}
                onClick={() => send(paused ? 'resume' : 'pause')}
            >
                {paused ? <Play /> : <Pause />}
            </IconButton>
        </>
    )
}
