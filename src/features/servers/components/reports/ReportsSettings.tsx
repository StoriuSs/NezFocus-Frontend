import '@/i18n/servers'
import '@/i18n/messaging'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, Loader2, MessageSquare, User } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, tabPanelProps } from '@/components/ui/tabs'
import { messageTime } from '@/features/messaging'
import { settingsCache } from '@/features/users'
import { useServerMember } from '../../api/useRoles'
import { useOpenReports, useReportCount, useResolvedReports, useResolveReport } from '../../api/useReports'
import { useServers } from '../../api/useServers'
import type { PageSize } from '../../api/roles.api'
import { useReportedText } from '../../hooks/useReportedText'
import { blockedOn } from '../../lib/moderation'
import { reportsPath } from '../../lib/paths'
import {
    didWords,
    doneToast,
    fromFirst,
    fromResolution,
    type Handled,
    personName,
    reasonsOf,
    resolvedFirstOf,
    type ResolvedFirst,
    targetWords
} from '../../lib/reports'
import type { ReportAction, ReportTarget, Server } from '../../types'
import { ModerationDialogFor, type Moderation } from '../settings/members/ModerationDialogs'
import { Pagination } from '../settings/Pagination'
import { type CardMove, ReportCard } from './ReportCard'

type Tab = 'open' | 'resolved'
const TABS_ID = 'reports'
const SIZES: PageSize[] = [10, 50, 100]

/**
 * The Reports page (04 S-SET-08), for those who receive the server's
 * reports: the description, then "Đang chờ" (cards open, oldest first,
 * loading 20 more near the end, R22) and "Đã xử lý" (rows by page, the last
 * handled first, each opening in place), `?tab=open|resolved`.
 */
export function ReportsSettings({ server }: { server: Server }) {
    const { t } = useTranslation('servers')
    const [params, setParams] = useSearchParams()
    const tab: Tab = params.get('tab') === 'resolved' ? 'resolved' : 'open'
    const waiting = useReportCount(server)
    const choose = (next: Tab) => setParams({ tab: next })

    return (
        <div className='box-content flex max-w-settings flex-1 flex-col gap-4 p-6 lg:p-8'>
            <p className='text-body-sm text-text-secondary'>{t('reports.page.intro')}</p>
            <Tabs
                id={TABS_ID}
                aria-label={t('reports.page.tabs')}
                value={tab}
                onValueChange={choose}
                tabs={[
                    {
                        value: 'open',
                        label: t('reports.page.tabOpen'),
                        badge: waiting,
                        badgeLabel: t('reports.page.waiting', { count: waiting })
                    },
                    { value: 'resolved', label: t('reports.page.tabResolved') }
                ]}
            />
            <div {...tabPanelProps(TABS_ID, tab)} className='flex flex-col gap-3'>
                {tab === 'open' ? <OpenTab key={server.id} server={server} /> : <ResolvedTab server={server} />}
            </div>
        </div>
    )
}

/** What is open on a card: the delete question, or a moderation dialog with the target (R14). */
type Asking = { target: ReportTarget; kind: 'delete' } | { target: ReportTarget; kind: Moderation }

/**
 * "Đang chờ": the cards in the order first shown. One handled here leaves at
 * once with a Toast ("Xem" → Đã xử lý); one handled by someone else (a
 * refusal, or gone on a read again after `report.changed`) stays where it
 * is, faded with who did what (R13), until the tab changes.
 */
function OpenTab({ server }: { server: Server }) {
    const { t } = useTranslation('servers')
    const navigate = useNavigate()
    const open = useOpenReports(server.id)
    const resolve = useResolveReport(server.id)
    const [mine, setMine] = useState<ReadonlySet<string>>(new Set())
    const [others, setOthers] = useState<ReadonlyMap<string, Handled | null>>(new Map())
    const [failed, setFailed] = useState<string | null>(null)
    const [asking, setAsking] = useState<Asking | null>(null)
    const items = useMemo(() => open.data?.pages.flatMap((page) => page.items) ?? [], [open.data])
    const live = useMemo(() => new Set(items.map((item) => item.id)), [items])
    // Every card shown since the tab opened, in its first order, as last read: the list never moves under the pointer.
    const [kept, setKept] = useState<{ items: ReportTarget[]; cards: ReportTarget[] }>({ items: [], cards: [] })
    let shown = kept.cards
    if (kept.items !== items) {
        const now = new Map(items.map((item) => [item.id, item]))
        const before = new Set(kept.cards.map((card) => card.id))
        shown = [...kept.cards.map((card) => now.get(card.id) ?? card), ...items.filter((item) => !before.has(item.id))]
        setKept({ items, cards: shown })
    }
    const cards = shown.filter((card) => !mine.has(card.id))
    const gone = cards.filter((card) => !live.has(card.id) && !others.has(card.id))
    // Gone on a read again: someone else handled it; their row says who, from Đã xử lý's first page.
    const handledRows = useResolvedReports(server.id, 1, 50, gone.length > 0 && open.data !== undefined)
    // Only once read now: the tab's page in the cache may be from before the card went (rà L6b 1).
    const fresh = !handledRows.isFetching && !handledRows.isPlaceholderData ? handledRows.data : undefined
    useEffect(() => {
        if (gone.length === 0 || !fresh) return
        setOthers((kept) => {
            const next = new Map(kept)
            for (const card of gone) {
                const row = fresh.items.find((item) => item.id === card.id)
                next.set(card.id, row?.resolution ? fromResolution(row.resolution) : null)
            }
            return next
        })
    }, [gone, fresh])

    function done(target: ReportTarget, actions: ReportAction[]) {
        setMine((kept) => new Set(kept).add(target.id))
        const said = doneToast(actions)
        const name = personName(target, t('profile.deleted'))
        const length = 'seconds' in said ? t(`members.lengths.${said.seconds}` as 'members.lengths.3600') : ''
        toast(t(`reports.page.toast.${said.key}`, { name, length }), {
            action: {
                label: t('reports.page.toast.view'),
                onClick: () => void navigate(reportsPath(server.id, 'resolved'))
            }
        })
    }
    const refusedBy = (target: ReportTarget) => (error: unknown) => {
        const first = resolvedFirstOf(error)
        if (!first) return false
        setOthers((kept) => new Map(kept).set(target.id, fromFirst(first)))
        return true
    }
    function run(target: ReportTarget, actions: ReportAction[]) {
        setFailed(null)
        resolve.mutate(
            { targetId: target.id, actions, reason: null },
            {
                onSuccess: () => done(target, actions),
                onError: (error) => {
                    if (!refusedBy(target)(error)) setFailed(target.id)
                }
            }
        )
    }
    function move(target: ReportTarget, next: CardMove) {
        if (next === 'ignore') return run(target, [{ type: 'ignore' }])
        setAsking({ target, kind: next })
    }

    // Near the end: the next 20 (R22).
    const end = useRef<HTMLDivElement>(null)
    const { hasNextPage, isFetchingNextPage, fetchNextPage } = open
    useEffect(() => {
        const element = end.current
        if (!element || !hasNextPage) return
        const watcher = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting) && !isFetchingNextPage) void fetchNextPage()
            },
            { rootMargin: '400px' }
        )
        watcher.observe(element)
        return () => watcher.disconnect()
    }, [hasNextPage, isFetchingNextPage, fetchNextPage])

    if (open.isPending)
        return (
            <div className='grid gap-3' aria-busy='true'>
                <Skeleton className='h-[200px] w-full rounded-button' />
                <Skeleton className='h-[200px] w-full rounded-button' />
            </div>
        )
    if (open.isError && cards.length === 0) return <LoadFailed onRetry={() => void open.refetch()} />
    if (cards.length === 0)
        return (
            <EmptyState className='mx-auto mt-6' title={t('reports.page.emptyOpenTitle')}>
                {t('reports.page.emptyOpenBody')}
            </EmptyState>
        )

    return (
        <>
            {cards.map((card) => {
                const handled = others.get(card.id)
                const isGone = handled !== undefined || !live.has(card.id)
                return (
                    <ReportCard
                        key={card.id}
                        target={card}
                        server={server}
                        faded={isGone}
                        busy={resolve.isPending && resolve.variables?.targetId === card.id}
                        failed={failed === card.id}
                        footer={
                            isGone ? (
                                <HandledLine handled={handled ?? null} target={card} serverId={server.id} />
                            ) : undefined
                        }
                        onMove={(next) => move(card, next)}
                    />
                )
            })}
            {isFetchingNextPage ? <Skeleton className='h-[200px] w-full rounded-button' /> : null}
            <div ref={end} aria-hidden='true' />
            {asking?.kind === 'delete' ? (
                <DeleteQuestion
                    target={asking.target}
                    server={server}
                    pending={resolve.isPending}
                    onConfirm={() => run(asking.target, [{ type: 'delete_message' }])}
                    onClose={() => setAsking(null)}
                />
            ) : asking ? (
                <ActDialog
                    server={server}
                    target={asking.target}
                    kind={asking.kind}
                    onResolved={(actions) => done(asking.target, actions)}
                    onUnread={() => {
                        setFailed(asking.target.id)
                        setAsking(null)
                        void open.refetch()
                    }}
                    resolvedFirst={(error) => {
                        const first = resolvedFirstOf(error)
                        if (!first) return null
                        setOthers((kept) => new Map(kept).set(asking.target.id, fromFirst(first)))
                        return first
                    }}
                    onClose={() => setAsking(null)}
                />
            ) : null}
        </>
    )
}

/** "Tuấn đã xóa tin · 21:46" (C-51 `resolved-by-other`); the name read from the member when only the id is known. */
function HandledLine({
    handled,
    target,
    serverId
}: {
    handled: Handled | null
    target: ReportTarget
    serverId: string
}) {
    const { t } = useTranslation('servers')
    return (
        <p className='text-label text-text-secondary'>
            {handled ? (
                <ResultWords handled={handled} target={target} serverId={serverId} />
            ) : (
                t('reports.page.someone')
            )}
        </p>
    )
}

/**
 * "Bình đã xóa tin và tạm khóa 1 giờ · 18/10/2026 16:30", or in a dialog
 * "Báo cáo này đã được Tuấn xử lý (xóa tin) lúc 21:46.": who, read from the
 * member when a refusal gave only the id.
 */
function ResultWords({
    handled,
    target,
    serverId,
    sentence = 'result'
}: {
    handled: Handled
    target: ReportTarget
    serverId: string
    sentence?: 'result' | 'resolvedFirst'
}) {
    const { t } = useTranslation('servers')
    const { t: tm } = useTranslation('messaging')
    const timeZone = useQuery(settingsCache).data?.timezone
    const member = useServerMember(handled.by || !handled.byId ? null : serverId, handled.byId ?? '')
    const by = handled.by ?? member.data?.displayName ?? member.data?.username ?? t('reports.page.someone')
    return (
        <>
            {t(`reports.page.${sentence}`, {
                name: by,
                what: didWords(handled, personName(target, t('profile.deleted')), t),
                time: messageTime(new Date(handled.at), new Date(), timeZone, tm)
            })}
        </>
    )
}

/** "Xóa tin nhắn?" (02 S-CHAT-03 `delete-confirm` + the reports' sentence): `simple`, the quote under it. */
function DeleteQuestion({
    target,
    server,
    pending,
    onConfirm,
    onClose
}: {
    target: ReportTarget
    server: Server
    pending: boolean
    onConfirm: () => void
    onClose: () => void
}) {
    const { t } = useTranslation('servers')
    const name = personName(target, t('profile.deleted'))
    const text = useReportedText(target, server)
    const cancel = useRef<HTMLButtonElement>(null)
    return (
        <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
            <DialogContent
                className='sm:max-w-dialog'
                onOpenAutoFocus={(event) => {
                    event.preventDefault()
                    cancel.current?.focus()
                }}
            >
                <DialogHeader>
                    <DialogTitle>{t('reports.page.deleteTitle')}</DialogTitle>
                    <DialogDescription>
                        {t('reports.page.deleteBody', { name, count: target.reports.length })}
                    </DialogDescription>
                </DialogHeader>
                {text ? (
                    <p className='line-clamp-3 whitespace-pre-line break-words rounded-input bg-surface-2 p-3 text-body-sm text-text-primary'>
                        {text}
                    </p>
                ) : null}
                <DialogFooter>
                    <Button ref={cancel} type='button' variant='text' disabled={pending} onClick={onClose}>
                        {t('reports.page.cancel')}
                    </Button>
                    <Button
                        type='button'
                        variant='destructive'
                        disabled={pending}
                        onClick={() => {
                            onConfirm()
                            onClose()
                        }}
                    >
                        {pending ? <Loader2 className='animate-spin' aria-hidden='true' /> : null}
                        {t('reports.page.deleteConfirm')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

/**
 * Tạm khóa / Mời ra / Cấm from a card (`act-dialog`): the Members page's
 * dialog on the member as now read, handling the target with it (R14).
 */
function ActDialog({
    server,
    target,
    kind,
    onResolved,
    onUnread,
    resolvedFirst,
    onClose
}: {
    server: Server
    target: ReportTarget
    kind: Moderation
    onResolved: (actions: ReportAction[]) => void
    /** The member could not be read (gone meanwhile): no dialog, the card says so. */
    onUnread: () => void
    resolvedFirst: (error: unknown) => ResolvedFirst | null
    onClose: () => void
}) {
    const read = useServerMember(server.id, target.person.id)
    const member = read.data
    const viewer = useServers().data?.find((one) => one.id === server.id) ?? server
    const unread = read.isError
    useEffect(() => {
        if (unread) onUnread()
    }, [unread, onUnread])
    if (!member) return null
    return (
        <ModerationDialogFor
            kind={kind}
            serverId={server.id}
            member={member}
            blocked={blockedOn(viewer, member, kind)}
            report={{
                targetId: target.id,
                message: target.kind === 'message' && target.now.message !== 'deleted',
                onResolved,
                resolvedFirst: (error) => {
                    const first = resolvedFirst(error)
                    if (!first) return null
                    return (
                        <ResultWords
                            handled={fromFirst(first)}
                            target={target}
                            serverId={server.id}
                            sentence='resolvedFirst'
                        />
                    )
                }
            }}
            onClose={onClose}
        />
    )
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
    const { t } = useTranslation('servers')
    return (
        <EmptyState
            size='inline'
            className='mx-auto mt-6'
            title={t('reports.page.loadFailed')}
            actions={
                <Button variant='outline' onClick={onRetry}>
                    {t('reports.page.retry')}
                </Button>
            }
        />
    )
}

/**
 * "Đã xử lý": rows 64 high (C-51 `resolved`), the last handled first, by
 * page (C-40, 50 at first); a row opens in place into its read-only card.
 */
function ResolvedTab({ server }: { server: Server }) {
    const { t } = useTranslation('servers')
    const [page, setPage] = useState(1)
    const [limit, setLimit] = useState<PageSize>(50)
    const rows = useResolvedReports(server.id, page, limit)
    const [opened, setOpened] = useState<string | null>(null)
    const total = rows.data?.total ?? 0

    if (rows.isPending)
        return (
            <div className='grid gap-2' aria-busy='true'>
                {[0, 1, 2].map((row) => (
                    <Skeleton key={row} className='h-16 w-full' />
                ))}
            </div>
        )
    if (rows.isError) return <LoadFailed onRetry={() => void rows.refetch()} />
    if (total === 0) return <EmptyState className='mx-auto mt-6' title={t('reports.page.emptyResolvedTitle')} />

    return (
        <>
            <ul className='flex flex-col'>
                {rows.data.items.map((target) => (
                    <ResolvedRow
                        key={target.id}
                        target={target}
                        server={server}
                        open={opened === target.id}
                        onToggle={() => setOpened(opened === target.id ? null : target.id)}
                    />
                ))}
            </ul>
            <div className='pt-4'>
                <Pagination
                    page={page}
                    limit={limit}
                    total={total}
                    of={t('pagination.ofReports', { count: total })}
                    perPage={t('pagination.reportsPerPage')}
                    onPage={setPage}
                    onLimit={(next) => {
                        if (!SIZES.includes(next)) return
                        setLimit(next)
                        setPage(1)
                    }}
                />
            </div>
        </>
    )
}

/** A handled row (C-51 `resolved`): what, the reasons, the result; Enter or a click opens its card in place. */
function ResolvedRow({
    target,
    server,
    open,
    onToggle
}: {
    target: ReportTarget
    server: Server
    open: boolean
    onToggle: () => void
}) {
    const { t } = useTranslation('servers')
    const name = personName(target, t('profile.deleted'))
    const handled = target.resolution ? fromResolution(target.resolution) : null
    const Chevron = open ? ChevronUp : ChevronDown
    return (
        <li className='border-b'>
            <button
                type='button'
                aria-expanded={open}
                onClick={onToggle}
                className='flex h-16 w-full items-center gap-3 px-1 text-left hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary'
            >
                {target.kind === 'message' ? (
                    <MessageSquare className='size-4 shrink-0 text-text-secondary' aria-hidden='true' />
                ) : (
                    <User className='size-4 shrink-0 text-text-secondary' aria-hidden='true' />
                )}
                <span className='grid min-w-0 flex-1 gap-0.5'>
                    <span className='flex min-w-0 items-baseline gap-2'>
                        <span className='truncate text-body-sm font-semibold text-text-primary'>
                            {targetWords(target, server, name, t)}
                        </span>
                        <span className='shrink-0 truncate text-label text-text-tertiary'>
                            {reasonsOf(target)
                                .map((reason) => t(`reports.reasons.${reason}`))
                                .join(' · ')}
                        </span>
                    </span>
                    <span className='truncate text-label text-text-secondary'>
                        {handled ? <ResultWords handled={handled} target={target} serverId={server.id} /> : null}
                    </span>
                </span>
                <Chevron className='size-4 shrink-0 text-text-tertiary' aria-hidden='true' />
            </button>
            {open ? (
                <div className='pb-3'>
                    <ReportCard target={target} server={server} footer={null} />
                </div>
            ) : null}
        </li>
    )
}
