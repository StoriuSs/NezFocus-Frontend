import { createElement, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '@/i18n/servers'
import { CountBadge } from '@/components/ui/count-badge'
import { TooltipWhenCut } from '@/components/ui/tooltip'
import { useChannelReadState, useServerReadState } from '@/features/messaging'
import { PersonAvatar } from '@/features/social'
import { sessionLineText, useListClock } from '@/features/study'
import { cn } from '@/lib/utils'
import { ServerIcon } from '../ServerIcon'
import { channelIcon } from '../../lib/channel-list'
import type { QuickMatch } from '../../lib/quick-places'
import type { SwitchPlace } from '../../hooks/useQuickPlaces'

const NO_CHANNELS: string[] = []

/**
 * A row of the quick switcher (QuickRow, C-32): its kind's icon, a DM's
 * avatar or a server's icon; the name, the typed words in it in 600 (on the
 * marked letters a mark-free match found), in 600 `text-primary` when
 * unread; a DM's username after it; the context on the right (the server,
 * a room's phase line, "Tin nhắn riêng", "Server", "· Đang xem"), cut
 * before the name is; the mentions Badge. A link to the place, so Ctrl +
 * click opens it in a new tab; never in the Tab order, the box's input
 * keeping the focus (K8).
 */
export function QuickRow({
    id,
    match,
    here,
    selected,
    onPick,
    onPoint
}: {
    id: string
    match: Pick<QuickMatch<SwitchPlace>, 'place' | 'lit'>
    here: boolean
    selected: boolean
    /** A plain click: the box closes and the place opens. */
    onPick: () => void
    /** The pointer moved over the row: it becomes the selected one if the pointer itself moved. */
    onPoint: (event: MouseEvent) => void
}) {
    const { t } = useTranslation('servers')
    const { place, lit } = match
    const read = useChannelReadState(place.kind === 'server' ? '' : place.id)
    const serverRead = useServerReadState(
        place.kind === 'server' ? place.id : '',
        place.kind === 'server' ? (place.server?.channels.map((channel) => channel.id) ?? NO_CHANNELS) : NO_CHANNELS
    )
    const count =
        place.kind === 'server'
            ? serverRead.mentions
            : place.kind === 'dm'
              ? (read?.unreadCount ?? 0)
              : (read?.mentionCount ?? 0)
    const unread =
        place.kind === 'server' ? serverRead.unread : (read?.mentionCount ?? 0) > 0 || (read?.unreadCount ?? 0) > 0
    const context = useRowContext(place, here)
    const label = [
        place.name,
        t(`quickSwitch.kind.${place.kind}`),
        place.username,
        context,
        count > 0
            ? place.kind === 'dm'
                ? t('quickSwitch.unreadMessages', { count })
                : t('quickSwitch.mentions', { count })
            : null
    ]
        .filter(Boolean)
        .join(', ')

    const click = (event: MouseEvent) => {
        // Ctrl, ⌘, Shift, the middle button: the browser's new tab or window, the box stays.
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        onPick()
    }

    return (
        <Link
            id={id}
            to={place.to}
            role='option'
            aria-selected={selected}
            aria-label={label}
            tabIndex={-1}
            onClick={click}
            onMouseMove={selected ? undefined : onPoint}
            className={cn(
                'flex h-10 items-center gap-2.5 rounded-input pl-2.5 pr-3 text-body-sm',
                selected && 'bg-surface-2'
            )}
        >
            {/* Always there, so the words do not move when the row is selected. */}
            <span aria-hidden='true' className={cn('h-5 w-0.5 shrink-0 rounded-full', selected && 'bg-primary')} />
            <Lead place={place} />
            <TooltipWhenCut label={place.name}>
                <span
                    className={cn(
                        'min-w-0 truncate',
                        unread ? 'font-semibold text-text-primary' : 'font-medium text-text-secondary'
                    )}
                >
                    {lit ? (
                        <>
                            {Array.from(place.name).slice(0, lit[0]).join('')}
                            <span className='font-semibold text-text-primary'>
                                {Array.from(place.name).slice(lit[0], lit[1]).join('')}
                            </span>
                            {Array.from(place.name).slice(lit[1]).join('')}
                        </>
                    ) : (
                        place.name
                    )}
                </span>
            </TooltipWhenCut>
            {place.username ? (
                <span className='min-w-0 truncate text-label text-text-tertiary'>{place.username}</span>
            ) : null}
            {/* Cut first, to 120, before the name is (02 `switcher-long-names`). */}
            <span className='ml-auto flex min-w-[120px] shrink-[100] justify-end'>
                <span className='truncate text-label text-text-tertiary'>{context}</span>
            </span>
            <CountBadge count={count} />
        </Link>
    )
}

/** The row's first 24: the kind's icon 16, a DM's avatar with its presence, a server's icon. */
function Lead({ place }: { place: SwitchPlace }) {
    if (place.dm)
        return (
            <PersonAvatar
                person={place.dm.user}
                presence={place.dm.presence}
                dot={8}
                cutout='ring-surface-1'
                className='size-6 shrink-0'
                initialClassName='text-micro'
                iconClassName='size-3.5'
            />
        )
    if (place.kind === 'server' && place.server)
        return (
            <ServerIcon
                name={place.server.name}
                iconUrl={place.server.iconUrl}
                className='size-6 shrink-0 rounded-input text-micro'
            />
        )
    const icon =
        place.channel && place.kind === 'channel' && place.channel.isPrivate ? Lock : channelIcon(place.channel!)
    return (
        <span className='flex size-6 shrink-0 items-center justify-center text-text-tertiary'>
            {createElement(icon, { className: 'size-4', 'aria-hidden': true })}
        </span>
    )
}

/**
 * What the right of the row says: the server; a room in session, its phase
 * line first (C-19 `list`), again each minute: "Tập trung · còn 18 phút · Ôn
 * thi Giải tích 2"; a DM "Tin nhắn riêng", a server "Server"; " · Đang xem"
 * after the place on screen.
 */
function useRowContext(place: SwitchPlace, here: boolean): string {
    const { t } = useTranslation()
    const session = place.channel?.focusSession ?? null
    const now = useListClock(session)
    const tail = here ? ` · ${t('quickSwitch.here', { ns: 'servers' })}` : ''
    if (place.kind === 'server') return t('quickSwitch.server', { ns: 'servers' }) + tail
    if (place.kind === 'dm') return t('quickSwitch.dm', { ns: 'servers' }) + tail
    const server = place.serverName ?? ''
    return session ? `${sessionLineText(t, session, now)} · ${server}${tail}` : server + tail
}
