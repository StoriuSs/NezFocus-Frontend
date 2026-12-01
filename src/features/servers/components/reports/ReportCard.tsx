import '@/i18n/servers'
import '@/i18n/messaging'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChevronDown, FileText, MessageSquare, User } from 'lucide-react'
import { FormMessage } from '@/components/form/FormMessage'
import { Avatar, AvatarFallback, AvatarImage, AvatarInitial } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { TooltipWhenCut, WithTooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { fileSize, messageTime, messageTimeInFull } from '@/features/messaging'
import { ProfileTrigger, settingsCache } from '@/features/users'
import { useReportedText } from '../../hooks/useReportedText'
import { messagePath } from '../../lib/paths'
import { can } from '../../lib/permissions'
import { cardNotes, type CardNote, personActions, personName, targetWords } from '../../lib/reports'
import type { Server, ReportTarget } from '../../types'

/** Longer names are cut in "Xử lý {Tên}" (C-51), whole in a Tooltip. */
const NAME_IN_BUTTON = 16
/** Reports shown before "Xem thêm N báo cáo" (C-51). */
const FIRST_REPORTS = 3

export type CardMove = 'ignore' | 'delete' | 'timeout' | 'kick' | 'ban'

/**
 * A target on the Reports page (C-51, 04 S-SET-08): the head ("Tin nhắn của
 * Khánh · #hoi-dap", "2 báo cáo · từ 20:07"), how it stands now, the copy as
 * reported (the message with its files, or the profile with its bio), each
 * report (never who), then the buttons, or `footer` in their place (handled
 * by someone else; a handled row opened). An `article` named for what it is.
 */
export function ReportCard({
    target,
    server,
    footer,
    busy = false,
    failed = false,
    faded = false,
    onMove
}: {
    target: ReportTarget
    server: Server
    /** In place of the buttons: "Tuấn đã xóa tin · 21:46"; null: no buttons, nothing (a handled row opened). */
    footer?: ReactNode
    busy?: boolean
    /** Ignoring or deleting did not go: "Chưa thực hiện được…" in the card. */
    failed?: boolean
    /** Handled by someone else while shown (R13): 50%, left in place. */
    faded?: boolean
    onMove?: (move: CardMove) => void
}) {
    const { t } = useTranslation('servers')
    const { t: tm } = useTranslation('messaging')
    const timeZone = useQuery(settingsCache).data?.timezone
    const now = new Date()
    const name = personName(target, t('profile.deleted'))
    const count = target.reports.length
    const first = new Date(target.createdAt)
    const head = targetWords(target, server, name, t)
    const notes = cardNotes(target, now)
    const message = target.kind === 'message' && target.now.message !== 'deleted'
    const moves = personActions(target)
    const label = t(target.kind === 'message' ? 'reports.page.cardMessage' : 'reports.page.cardProfile', {
        name,
        count
    })

    return (
        <article
            aria-label={label}
            className={cn(
                'flex flex-col gap-3 rounded-button border bg-surface-1 p-4 transition-opacity duration-medium',
                faded && 'opacity-50'
            )}
        >
            <div className='flex min-w-0 items-center gap-2'>
                {target.kind === 'message' ? (
                    <MessageSquare className='size-4 shrink-0 text-text-secondary' aria-hidden='true' />
                ) : (
                    <User className='size-4 shrink-0 text-text-secondary' aria-hidden='true' />
                )}
                <TooltipWhenCut label={head}>
                    <span className='min-w-0 flex-1 truncate text-body-sm font-semibold text-text-primary'>{head}</span>
                </TooltipWhenCut>
                <span className='shrink-0 text-label text-text-secondary'>
                    {t('reports.page.count', { count, time: messageTime(first, now, timeZone, tm) })}
                </span>
            </div>
            {notes.length > 0 ? (
                <div className='grid gap-0.5'>
                    {notes.map((note) => (
                        <p key={note.key} className='text-label text-text-tertiary'>
                            <NoteWords note={note} name={name} />
                        </p>
                    ))}
                </div>
            ) : null}
            <Copy target={target} server={server} name={name} />
            <Reports target={target} />
            {failed ? <FormMessage tone='danger'>{t('reports.page.failed')}</FormMessage> : null}
            {footer !== undefined ? (
                footer
            ) : (
                <Moves
                    target={target}
                    server={server}
                    name={name}
                    message={message}
                    moves={moves}
                    busy={busy}
                    onMove={onMove}
                />
            )}
        </article>
    )
}

function NoteWords({ note, name }: { note: CardNote; name: string }) {
    const { t } = useTranslation('servers')
    const { t: tm } = useTranslation('messaging')
    const timeZone = useQuery(settingsCache).data?.timezone
    switch (note.key) {
        case 'timedOut':
            return (
                <>
                    {t('reports.page.timedOut', {
                        name,
                        time: messageTime(new Date(note.until), new Date(), timeZone, tm)
                    })}
                </>
            )
        case 'profileChangedName':
            return <>{t('reports.page.profileChangedName', { name: note.name })}</>
        case 'memberLeft':
            return <>{t('reports.page.memberLeft', { name })}</>
        default:
            return <>{t(`reports.page.${note.key}`)}</>
    }
}

/**
 * The copy as reported (C-51 › bản lưu, `surface-2`): the message, its name
 * opening the person's profile as in the chat, 6 lines then "Xem đầy đủ",
 * its files (kept with the report, R5); or the profile: avatar 40, name,
 * username, bio.
 */
function Copy({ target, server, name }: { target: ReportTarget; server: Server; name: string }) {
    const { t: tm, i18n } = useTranslation('messaging')
    const timeZone = useQuery(settingsCache).data?.timezone
    const text = useReportedText(target, server)
    const avatar = (
        <Avatar className='size-10 shrink-0'>
            <AvatarImage src={target.person.avatarUrl ?? undefined} alt='' className='object-cover' />
            <AvatarFallback className='bg-surface-3 text-body font-semibold text-text-primary'>
                <AvatarInitial name={name} />
            </AvatarFallback>
        </Avatar>
    )
    const trigger = (children: ReactNode, className: string) => (
        <ProfileTrigger
            userId={target.person.id}
            serverId={server.id}
            name={name}
            avatarUrl={target.person.avatarUrl}
            className={className}
        >
            {children}
        </ProfileTrigger>
    )

    if (target.kind === 'profile' || !target.message)
        return (
            <div className='flex gap-3 rounded-input bg-surface-2 p-3'>
                {avatar}
                <div className='grid min-w-0 gap-0.5'>
                    <p className='flex min-w-0 items-baseline gap-2'>
                        <span className='truncate text-body-sm font-semibold text-text-primary'>{name}</span>
                        {target.person.username ? (
                            <span className='truncate text-label text-text-tertiary'>{target.person.username}</span>
                        ) : null}
                    </p>
                    {target.bio ? (
                        <p className='whitespace-pre-line break-words text-body-sm text-text-primary'>{target.bio}</p>
                    ) : null}
                </div>
            </div>
        )

    const sent = new Date(target.message.createdAt)
    const images = target.message.files.filter((file) => file.thumbnailUrl)
    const others = target.message.files.filter((file) => !file.thumbnailUrl)
    return (
        <div className='flex gap-3 rounded-input bg-surface-2 px-3 py-2'>
            {trigger(avatar, 'size-10 shrink-0 rounded-full')}
            <div className='grid min-w-0 flex-1 gap-1'>
                <p className='flex min-w-0 items-baseline gap-2'>
                    {trigger(
                        <span className='truncate text-body-sm font-semibold text-text-primary hover:underline'>
                            {name}
                        </span>,
                        'min-w-0 truncate rounded-sm'
                    )}
                    <time
                        dateTime={target.message.createdAt}
                        title={messageTimeInFull(sent, timeZone, tm)}
                        className='shrink-0 text-label text-text-tertiary'
                    >
                        {messageTime(sent, new Date(), timeZone, tm)}
                    </time>
                </p>
                {text ? <LongText text={text} lines={6} /> : null}
                {images.length > 0 ? (
                    <div className='flex flex-wrap gap-2'>
                        {images.map((file) => (
                            <a
                                key={file.id}
                                href={file.url}
                                target='_blank'
                                rel='noreferrer'
                                className='block overflow-hidden rounded-input border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
                            >
                                <img
                                    src={file.thumbnailUrl ?? file.url}
                                    alt={file.filename}
                                    className='h-32 w-auto max-w-[240px] object-cover'
                                />
                            </a>
                        ))}
                    </div>
                ) : null}
                {others.map((file) => (
                    <a
                        key={file.id}
                        href={file.downloadUrl}
                        className='flex max-w-[320px] items-center gap-2 rounded-input border bg-surface-1 px-3 py-2 text-body-sm text-text-primary hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
                    >
                        <FileText className='size-4 shrink-0 text-text-secondary' aria-hidden='true' />
                        <span className='min-w-0 truncate'>{file.filename}</span>
                        <span className='shrink-0 text-label text-text-tertiary'>
                            {fileSize(file.size, i18n.language)}
                        </span>
                    </a>
                ))}
            </div>
        </div>
    )
}

/** Words cut after `lines`, with "Xem đầy đủ" / "Thu gọn" only when they are cut (C-51). */
function LongText({ text, lines }: { text: string; lines: 2 | 6 }) {
    const { t } = useTranslation('servers')
    const box = useRef<HTMLParagraphElement>(null)
    const [open, setOpen] = useState(false)
    const [cut, setCut] = useState(false)
    useLayoutEffect(() => {
        const element = box.current
        if (element && !open) setCut(element.scrollHeight > element.clientHeight + 1)
    }, [text, open])
    return (
        <div className='grid justify-items-start gap-1'>
            <p
                ref={box}
                className={cn(
                    'whitespace-pre-line break-words text-body-sm text-text-primary',
                    !open && (lines === 6 ? 'line-clamp-6' : 'line-clamp-2')
                )}
            >
                {text}
            </p>
            {cut || open ? (
                <Button type='button' size='sm' variant='text' className='h-7 px-1' onClick={() => setOpen(!open)}>
                    {open ? t('reports.page.showLess') : t('reports.page.showAll')}
                </Button>
            ) : null}
        </div>
    )
}

/** Each report (R23): reason 600 · time `text-secondary`; its description (2 lines, a click opens it) or "Không có mô tả". */
function Reports({ target }: { target: ReportTarget }) {
    const { t } = useTranslation('servers')
    const { t: tm } = useTranslation('messaging')
    const timeZone = useQuery(settingsCache).data?.timezone
    const [all, setAll] = useState(false)
    const shown = all ? target.reports : target.reports.slice(0, FIRST_REPORTS)
    const more = target.reports.length - FIRST_REPORTS
    const now = new Date()
    return (
        <div className='grid justify-items-start gap-2'>
            <ul className='grid w-full gap-2'>
                {shown.map((report) => (
                    <li key={report.id} className='grid gap-0.5'>
                        <p className='flex items-baseline gap-1.5'>
                            <span className='text-body-sm font-semibold text-text-primary'>
                                {t(`reports.reasons.${report.reason}`)}
                            </span>
                            <span className='text-label text-text-secondary'>
                                · {messageTime(new Date(report.createdAt), now, timeZone, tm)}
                            </span>
                        </p>
                        {report.description ? (
                            <Description text={t('reports.page.quoted', { text: report.description })} />
                        ) : (
                            <p className='text-body-sm text-text-tertiary'>{t('reports.page.noDescription')}</p>
                        )}
                    </li>
                ))}
            </ul>
            {more > 0 ? (
                <Button type='button' size='sm' variant='text' className='h-7 px-1' onClick={() => setAll(!all)}>
                    {all ? t('reports.page.showLess') : t('reports.page.moreReports', { count: more })}
                </Button>
            ) : null}
        </div>
    )
}

/** A description: 2 lines then "…"; clicked, all of it (C-51). */
function Description({ text }: { text: string }) {
    const [open, setOpen] = useState(false)
    return (
        <button
            type='button'
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className={cn(
                'whitespace-pre-line break-words rounded-sm text-left text-body-sm text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                !open && 'line-clamp-2'
            )}
        >
            {text}
        </button>
    )
}

/**
 * The buttons (C-51): "Mở trong kênh" on the left while the message is
 * there; "Bỏ qua", "Xóa tin nhắn" (a message still there) and "Xử lý {Tên}"
 * with the moves the viewer has on the person (computed by the backend,
 * L6-i), or why there is none (ranked level or above).
 */
function Moves({
    target,
    server,
    name,
    message,
    moves,
    busy,
    onMove
}: {
    target: ReportTarget
    server: Server
    name: string
    message: boolean
    moves: ('timeout' | 'kick' | 'ban')[]
    busy: boolean
    onMove?: (move: CardMove) => void
}) {
    const { t } = useTranslation('servers')
    const short = name.length > NAME_IN_BUTTON ? `${name.slice(0, NAME_IN_BUTTON).trimEnd()}…` : name
    const present = target.now.member === 'present' || target.now.member === 'timed_out'
    // A viewer with a moderation bit who has no move on them: ranked level or above (S-SET-08 › Ai thấy gì).
    const moderates = (['MODERATE_MEMBERS', 'KICK_MEMBERS', 'BAN_MEMBERS'] as const).some((bit) =>
        can(server.permissions, bit)
    )
    const act = (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button type='button' size='sm' variant='outline' disabled={busy} className='h-8 px-3'>
                    {t('reports.page.act', { name: short })}
                    <ChevronDown aria-hidden='true' />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end'>
                {moves.map((move) => (
                    <DropdownMenuItem
                        key={move}
                        className={move === 'timeout' ? undefined : 'text-danger'}
                        onSelect={() => onMove?.(move)}
                    >
                        {t(`reports.page.${move}`)}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    )
    return (
        <div className='grid gap-2'>
            {present && moves.length === 0 && moderates ? (
                <p className='text-label text-text-tertiary'>{t('reports.page.outranked', { name })}</p>
            ) : null}
            <div className='flex flex-wrap items-center gap-2'>
                {message && target.messageId && target.channelId ? (
                    <Button asChild size='sm' variant='text' className='h-8 px-2'>
                        <Link to={messagePath(server.id, target.channelId, target.messageId)}>
                            <ArrowUpRight aria-hidden='true' />
                            {t('reports.page.openInChannel')}
                        </Link>
                    </Button>
                ) : null}
                <span className='flex-1' />
                <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    disabled={busy}
                    className='h-8 px-3'
                    onClick={() => onMove?.('ignore')}
                >
                    {t('reports.page.ignore')}
                </Button>
                {message ? (
                    <Button
                        type='button'
                        size='sm'
                        variant='destructive'
                        disabled={busy}
                        className='h-8 px-3'
                        onClick={() => onMove?.('delete')}
                    >
                        {t('reports.page.deleteMessage')}
                    </Button>
                ) : null}
                {moves.length > 0 ? (
                    short === name ? (
                        act
                    ) : (
                        <WithTooltip label={name}>
                            <span>{act}</span>
                        </WithTooltip>
                    )
                ) : null}
            </div>
        </div>
    )
}
