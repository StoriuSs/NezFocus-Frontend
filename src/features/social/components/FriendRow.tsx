import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EllipsisVertical, MessageCircle, Phone, Video } from 'lucide-react'
import '@/i18n/social'
import { Avatar, AvatarFallback, AvatarImage, AvatarInitial } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { IconButton } from '@/components/ui/icon-button'
import { PresenceDot } from '@/components/ui/presence-dot'
import { Tooltip, TooltipContent, TooltipTrigger, WithTooltip } from '@/components/ui/tooltip'
import { moveFocusInList } from '@/lib/arrow-focus'
import { ProfileTrigger } from '@/features/users'
import { activityShown } from '../lib/activity-line'
import { nameOf } from '../lib/friends-list'
import type { Relationship } from '../types'
import { ActivityLine } from './ActivityLine'
import { Gated } from './Gated'

export interface FriendRowActions {
    /** To the DM with a friend (09 S-DM-02 › Đi tới): the row, or its 💬. */
    onMessage: (entry: Relationship) => void
    /** ⋯ › Gọi thoại / Gọi video (09 S-DM-02 › Đi tới): their DM and its call page `calling`. */
    onCall: (entry: Relationship, video: boolean) => void
    onAccept: (entry: Relationship) => void
    onDecline: (entry: Relationship) => void
    onCancel: (entry: Relationship) => void
    onUnblock: (entry: Relationship) => void
    onUnfriend: (entry: Relationship) => void
    onBlock: (entry: Relationship) => void
}

/**
 * FriendRow (C-30): avatar 40 with a friend's dot, the name (`body` 600)
 * and the username, the second line, and the actions, always shown (09 Q7):
 * a friend's 💬 "Message" and ⋯ (Remove friend · Block); a request to me
 * Accept / Decline; mine Cancel request with its time column; someone
 * blocked Unblock. ⋯ of a friend: Gọi thoại · Gọi video · a rule · Remove
 * friend · Block (C-30); the calls off while a call of mine goes on (`inCall`,
 * 09 › Một cuộc gọi một lúc). Offline, the actions are off with "You need a
 * connection" (S-DM-02), but Message still opens the DM. Rows are 60 high, a `border` line between them, gone around
 * the row hovered.
 *
 * A friend's whole row opens the DM (C-30): its name part is a button
 * stretched over the row, under the actions, out of the Tab order (the 💬
 * is the keyboard's way, and the arrow keys move between rows' 💬). The
 * avatar, above it, opens their profile outside a server (09 S-DM-02 › Đi
 * tới, D-111): a Tab stop of its own, the keyboard's one way to it here
 * (L8b2-c).
 */
export function FriendRow({
    entry,
    time,
    offline,
    inCall = false,
    actions
}: {
    entry: Relationship
    /** The time column of a request (FriendRow/pending, D-110): "19:48", "Hôm qua"… */
    time?: string
    offline: boolean
    /** A call of mine goes on: ⋯'s calls are off. */
    inCall?: boolean
    actions: FriendRowActions
}) {
    const { t } = useTranslation('social')
    const { t: tc } = useTranslation()
    const name = nameOf(entry.user)
    const shownName = name ?? t('friends.deleted')

    return (
        <li className='relative flex h-[60px] items-center gap-3 rounded-input border-t px-3 first:border-t-0 hover:border-transparent hover:bg-surface-2 [&:hover+li]:border-transparent'>
            {entry.type === 'friend' ? (
                <button
                    type='button'
                    tabIndex={-1}
                    aria-hidden='true'
                    onClick={() => actions.onMessage(entry)}
                    className='absolute inset-0 rounded-input'
                />
            ) : null}
            <ProfileTrigger
                userId={entry.user.id}
                serverId={null}
                name={shownName}
                avatarUrl={entry.user.avatarUrl}
                label={tc('shell.profileOf', { name: shownName })}
                className='relative shrink-0 rounded-full'
            >
                <Avatar className='size-10'>
                    <AvatarImage src={entry.user.avatarUrl ?? undefined} alt='' className='object-cover' />
                    <AvatarFallback className='bg-surface-3 text-body font-semibold text-text-primary'>
                        <AvatarInitial name={name} />
                    </AvatarFallback>
                </Avatar>
                {entry.type === 'friend' && entry.presence ? (
                    <PresenceDot
                        presence={entry.presence}
                        cutout='ring-bg'
                        className='absolute -bottom-0.5 -right-0.5'
                    />
                ) : null}
            </ProfileTrigger>
            <span className='flex min-w-0 flex-1 flex-col gap-0.5'>
                {/* Short of room, the username goes first (D-108): it shrinks 999 times faster than the name. */}
                <span className='flex min-w-0 items-center gap-2'>
                    <span className='min-w-0 truncate text-body font-semibold text-text-primary'>{shownName}</span>
                    {entry.user.username && entry.user.displayName ? (
                        <span style={{ flexShrink: 999 }} className='min-w-0 truncate text-label text-text-tertiary'>
                            {entry.user.username}
                        </span>
                    ) : null}
                </span>
                <SecondLine entry={entry} />
            </span>
            {time === undefined ? null : (
                <span className='w-[84px] shrink-0 text-right text-label text-text-tertiary'>{time}</span>
            )}
            <span className='relative flex shrink-0 items-center gap-2'>
                <Actions entry={entry} name={shownName} offline={offline} inCall={inCall} actions={actions} />
            </span>
        </li>
    )
}

/** The second line (C-30): a friend's study activity or else their presence in words, the note of a request, or "Blocked". */
function SecondLine({ entry }: { entry: Relationship }) {
    const { t } = useTranslation('social')
    if (entry.type === 'incoming' || entry.type === 'outgoing') {
        return entry.note ? (
            <NoteLine note={entry.note} />
        ) : (
            <span className='truncate text-label text-text-tertiary'>{t('friends.noNote')}</span>
        )
    }
    const line =
        entry.type === 'blocked' ? t('friends.blockedLine') : t(`friends.presence.${entry.presence ?? 'offline'}`)
    const words = <span className='truncate text-label text-text-secondary'>{line}</span>
    if (entry.type !== 'friend') return words
    // A friend studying: the full activity line instead of the presence (C-30, D-252); none while offline.
    return (
        <ActivityLine
            userId={entry.user.id}
            activity={entry.activity}
            form='full'
            shown={activityShown(entry.presence, true)}
            fallback={words}
        />
    )
}

/** Inline, used once (Social CSS budget). */
const NOTE_TIP = { maxWidth: 380 } as const

/**
 * A request's note on one line (DM-EDGE long-pending): cut, it shows whole in a
 * Tooltip 380 wide on hover of the line or while the row has the focus (its
 * buttons), as the activity line does; a note that fits shows none.
 */
function NoteLine({ note }: { note: string }) {
    const { t } = useTranslation('social')
    const line = useRef<HTMLSpanElement>(null)
    const [open, setOpen] = useState(false)
    const cut = () => Boolean(line.current && line.current.scrollWidth > line.current.clientWidth)

    useEffect(() => {
        const row = line.current?.closest('li')
        if (!row) return
        const show = () => setOpen(cut())
        const hide = () => setOpen(false)
        row.addEventListener('focusin', show)
        row.addEventListener('focusout', hide)
        return () => {
            row.removeEventListener('focusin', show)
            row.removeEventListener('focusout', hide)
        }
    }, [])

    return (
        <Tooltip open={open} onOpenChange={(next) => setOpen(next && cut())}>
            <TooltipTrigger asChild>
                <span ref={line} className='truncate text-label text-text-secondary'>
                    {t('friends.note', { note })}
                </span>
            </TooltipTrigger>
            <TooltipContent style={NOTE_TIP}>{t('friends.note', { note })}</TooltipContent>
        </Tooltip>
    )
}

/** One action, off with its Tooltip while offline (the Tooltip needs a live element around it, as the inbox's ✓). */
function Actions({
    entry,
    name,
    offline,
    inCall,
    actions
}: {
    entry: Relationship
    name: string
    offline: boolean
    inCall: boolean
    actions: FriendRowActions
}) {
    const { t } = useTranslation('social')
    switch (entry.type) {
        case 'incoming':
            return (
                <>
                    <Gated offline={offline}>
                        <Button size='sm' disabled={offline} onClick={() => actions.onAccept(entry)}>
                            {t('friends.accept')}
                        </Button>
                    </Gated>
                    <Gated offline={offline}>
                        <Button size='sm' variant='outline' disabled={offline} onClick={() => actions.onDecline(entry)}>
                            {t('friends.decline')}
                        </Button>
                    </Gated>
                </>
            )
        case 'outgoing':
            return (
                <Gated offline={offline}>
                    <Button size='sm' variant='text' disabled={offline} onClick={() => actions.onCancel(entry)}>
                        {t('friends.cancel')}
                    </Button>
                </Gated>
            )
        case 'blocked':
            return (
                <Gated offline={offline}>
                    <Button size='sm' variant='outline' disabled={offline} onClick={() => actions.onUnblock(entry)}>
                        {t('friends.unblock')}
                    </Button>
                </Gated>
            )
        case 'friend':
            return (
                <>
                    <WithTooltip label={t('friends.message')}>
                        <IconButton
                            label={`${t('friends.message')}: ${name}`}
                            data-row-key
                            onClick={() => actions.onMessage(entry)}
                            // Up and down: the 💬 of the friend above or below, across the groups (Online, Offline).
                            onKeyDown={(event) =>
                                moveFocusInList(
                                    event,
                                    event.currentTarget.closest('[data-friend-list]'),
                                    '[data-row-key]'
                                )
                            }
                            className='size-9 rounded-full bg-surface-2 hover:bg-surface-3'
                        >
                            <MessageCircle />
                        </IconButton>
                    </WithTooltip>
                    <DropdownMenu>
                        <WithTooltip label={t('friends.more')}>
                            <DropdownMenuTrigger asChild>
                                <IconButton
                                    label={`${t('friends.more')}: ${name}`}
                                    className='size-9 rounded-full bg-surface-2 hover:bg-surface-3'
                                >
                                    <EllipsisVertical />
                                </IconButton>
                            </DropdownMenuTrigger>
                        </WithTooltip>
                        <DropdownMenuContent align='end'>
                            <DropdownMenuItem
                                disabled={offline || inCall}
                                onSelect={() => actions.onCall(entry, false)}
                            >
                                <Phone aria-hidden='true' />
                                {t('call.voiceCall')}
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={offline || inCall} onSelect={() => actions.onCall(entry, true)}>
                                <Video aria-hidden='true' />
                                {t('call.videoCall')}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem disabled={offline} onSelect={() => actions.onUnfriend(entry)}>
                                {t('friends.unfriend')}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                disabled={offline}
                                onSelect={() => actions.onBlock(entry)}
                                className='text-danger focus:text-danger'
                            >
                                {t('friends.block')}
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </>
            )
        default:
            return null
    }
}
