import '@/i18n/servers'
import { type ReactNode, useId, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { FormMessage } from '@/components/form/FormMessage'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Textarea } from '@/components/ui/textarea'
import { useMinuteClock } from '@/hooks/useMinuteClock'
import { getApiErrorType } from '@/lib/api-error'
import { endsAt } from '@/lib/time-zones'
import { cn } from '@/lib/utils'
import { settingsCache } from '@/features/users'
import { useBanMember, useKickMember, useTimeoutMember } from '../../../api/useModeration'
import { useResolveReport } from '../../../api/useReports'
import { refusedRule } from '../../../lib/layout-error'
import {
    type Blocked,
    DEFAULT_TIMEOUT,
    DELETE_MESSAGE_DAYS,
    type DeleteMessageDays,
    isTimedOut,
    REASON_MAX_LENGTH,
    TIMEOUT_SECONDS,
    type TimeoutSeconds
} from '../../../lib/moderation'
import type { ReportAction, ServerMember } from '../../../types'
import { useMemberName } from '../../../hooks/useMemberName'

export type Moderation = 'timeout' | 'kick' | 'ban'

/**
 * A moderation dialog opened from a report's card (04 S-SET-08 `act-dialog`,
 * R14): it handles the target (`POST /report-targets/{id}/resolve`) instead
 * of acting on the member alone, with "Xóa cả tin bị báo cáo" (ticked) while
 * the message is there. `resolvedFirst` reads who handled it first from a
 * refusal (REPORT-EDGE `resolved-during-dialog`): said in the dialog, the
 * action off, the box gone; null for any other failure.
 */
export interface ReportResolve {
    targetId: string
    message: boolean
    onResolved: (actions: ReportAction[]) => void
    resolvedFirst: (error: unknown) => ReactNode | null
}

/** Why a dialog's action failed (04 › Lỗi gửi hộp thoại); all but `failed` leave nothing to retry. */
type Failure = 'failed' | 'outranked' | 'gone' | 'admin'

function failureOf(error: unknown): Failure {
    const type = getApiErrorType(error)
    if (type === 'ROLE_HIERARCHY_VIOLATION') return 'outranked'
    if (type === 'NOT_FOUND_ERROR') return 'gone'
    if (refusedRule(error) === 'target_admin') return 'admin'
    return 'failed'
}

/** Only `failed` leaves something to retry: the button stays off, and Ctrl + Enter with it. */
const stopsSending = (failure: Failure | null) => failure !== null && failure !== 'failed'

/** "Lý do (không bắt buộc)" with 0/512, and "Khánh sẽ thấy lý do này." under it; Ctrl + Enter sends. */
function ReasonField({
    name,
    value,
    onChange,
    onSubmit
}: {
    name: string
    value: string
    onChange: (value: string) => void
    onSubmit: () => void
}) {
    const { t } = useTranslation('servers')
    const id = useId()
    const count = value.trim().length
    return (
        <div className='grid gap-2'>
            <div className='flex items-center justify-between'>
                <Label htmlFor={id}>{t('members.dialog.reason')}</Label>
                <span
                    className={cn(
                        'tabular-nums text-label',
                        count >= REASON_MAX_LENGTH ? 'text-text-secondary' : 'text-text-tertiary'
                    )}
                >
                    {count}/{REASON_MAX_LENGTH}
                </span>
            </div>
            <Textarea
                id={id}
                value={value}
                maxLength={REASON_MAX_LENGTH}
                aria-describedby={`${id}-hint`}
                onChange={(event) => onChange(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                        event.preventDefault()
                        onSubmit()
                    }
                }}
            />
            <p id={`${id}-hint`} className='text-label text-text-tertiary'>
                {t('members.dialog.reasonHint', { name })}
            </p>
        </div>
    )
}

/**
 * The frame every moderation dialog shares (C-14): title, what will happen,
 * the fields, the failure line above the buttons, Hủy and the action.
 */
function ModerationDialog({
    title,
    body,
    children,
    failure,
    name,
    submit,
    danger,
    pending,
    notice,
    onSubmit,
    onClose
}: {
    title: string
    body: string
    children: ReactNode
    failure: Failure | null
    /** Handled by someone else first (a report's dialog): said neutrally, nothing to send. */
    notice?: ReactNode
    name: string
    submit: string
    danger: boolean
    pending: boolean
    onSubmit: () => void
    onClose: () => void
}) {
    const { t } = useTranslation('servers')
    const blocked = stopsSending(failure) || !!notice
    const content = useRef<HTMLDivElement>(null)
    const cancel = useRef<HTMLButtonElement>(null)
    return (
        <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
            {/* Tạm khóa is a `form` dialog, 520, for its six lengths; Mời ra and Cấm are `simple`, 440 (04 › Hộp thoại). */}
            <DialogContent
                ref={content}
                className={danger ? 'sm:max-w-dialog' : 'sm:max-w-[520px]'}
                onOpenAutoFocus={(event) => {
                    // Not the first field (the reason): Tạm khóa opens on the length chosen,
                    // Mời ra and Cấm, `danger`, on Hủy (04 › Bàn phím, C-14).
                    event.preventDefault()
                    const chosen = content.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
                    ;(danger ? cancel.current : chosen)?.focus()
                }}
            >
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{body}</DialogDescription>
                </DialogHeader>
                {children}
                {notice ? <FormMessage tone='neutral'>{notice}</FormMessage> : null}
                {failure && !notice ? (
                    <FormMessage tone='danger'>{t(`members.dialog.${failure}`, { name })}</FormMessage>
                ) : null}
                <DialogFooter>
                    <Button ref={cancel} type='button' variant='text' disabled={pending} onClick={onClose}>
                        {t('members.dialog.cancel')}
                    </Button>
                    <Button
                        type='button'
                        variant={danger ? 'destructive' : 'default'}
                        disabled={pending || blocked}
                        onClick={onSubmit}
                    >
                        {pending ? <Loader2 className='animate-spin' aria-hidden='true' /> : null}
                        {submit}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

/** "Xóa cả tin bị báo cáo" (R14): ticked first, right above the reason. */
function DeleteToo({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
    const { t } = useTranslation('servers')
    const id = useId()
    return (
        <div className='flex items-center gap-2'>
            <Checkbox id={id} checked={checked} onChange={(event) => onChange(event.target.checked)} />
            <label htmlFor={id} className='cursor-pointer text-body-sm text-text-primary'>
                {t('reports.page.deleteAlso')}
            </label>
        </div>
    )
}

/**
 * What a report's dialog adds (R14): the box while the message is there and
 * no one handled it first, and the send through the target; null outside a
 * report.
 */
function useReportSend(serverId: string, report: ReportResolve | undefined) {
    const resolve = useResolveReport(serverId)
    const [deleteToo, setDeleteToo] = useState(true)
    const [first, setFirst] = useState<ReactNode>(null)
    if (!report) return null
    const withDelete = report.message && deleteToo && !first
    return {
        pending: resolve.isPending,
        first,
        box: report.message && !first ? <DeleteToo checked={deleteToo} onChange={setDeleteToo} /> : null,
        send(action: ReportAction, reason: string | null, onClose: () => void, onFailure: (failure: Failure) => void) {
            const actions: ReportAction[] = [...(withDelete ? [{ type: 'delete_message' as const }] : []), action]
            resolve.mutate(
                { targetId: report.targetId, actions, reason },
                {
                    onSuccess: () => {
                        report.onResolved(actions)
                        onClose()
                    },
                    onError: (error) => {
                        const said = report.resolvedFirst(error)
                        if (said) setFirst(said)
                        else onFailure(failureOf(error))
                    }
                }
            )
        }
    }
}

/** A length from the list and a reason the field already stops at 512: nothing to refuse. */
const timeoutSchema = z.object({ seconds: z.custom<TimeoutSeconds>(), reason: z.string() })

type TimeoutValues = z.infer<typeof timeoutSchema>

/**
 * Tạm khóa (S-SET-03 `timeout-dialog`, Q8): six lengths, 1 hour first, "Hết
 * lúc …" for the one chosen, an optional reason. On someone timed out it
 * gives a new length, counted again from now.
 */
function TimeoutDialog({
    serverId,
    member,
    blocked,
    report,
    onClose
}: {
    serverId: string
    member: ServerMember
    blocked: Blocked
    report?: ReportResolve
    onClose: () => void
}) {
    const { t, i18n } = useTranslation('servers')
    const now = useMinuteClock()
    // Read only: the AppShell loads the account's settings as the app opens.
    const timeZone = useQuery(settingsCache).data?.timezone
    const timeout = useTimeoutMember(serverId)
    const viaReport = useReportSend(serverId, report)
    const pending = viaReport ? viaReport.pending : timeout.isPending
    const { control, handleSubmit } = useForm<TimeoutValues>({
        resolver: zodResolver(timeoutSchema),
        defaultValues: { seconds: DEFAULT_TIMEOUT, reason: '' }
    })
    const seconds = useWatch({ control, name: 'seconds' })
    const [refused, setRefused] = useState<Failure | null>(null)
    const failure = blocked ?? refused
    const name = useMemberName()(member)
    const lengthId = useId()
    const ends = endsAt(new Date(now.getTime() + seconds * 1000), now, i18n.language, timeZone)

    // The callbacks of mutate(), as Mời ra and Cấm: a dialog gone meanwhile says nothing.
    const send = handleSubmit((values) => {
        setRefused(null)
        if (viaReport) {
            const reason = values.reason.trim() || null
            return viaReport.send({ type: 'timeout', seconds: values.seconds }, reason, onClose, setRefused)
        }
        timeout.mutate(
            { userId: member.userId, seconds: values.seconds, reason: values.reason.trim() || null },
            {
                onSuccess: () => {
                    toast(t('members.toast.timedOut', { name, length: t(`members.lengths.${values.seconds}`) }))
                    onClose()
                },
                onError: (error) => setRefused(failureOf(error))
            }
        )
    })
    // Ctrl + Enter in the reason sends too: not while one is out, nor what the button keeps off.
    const submit = () => {
        if (!pending && !stopsSending(failure) && !viaReport?.first) void send()
    }

    return (
        <ModerationDialog
            title={t(isTimedOut(member, now) ? 'members.dialog.changeTitle' : 'members.dialog.timeoutTitle', { name })}
            body={t('members.dialog.timeoutBody', { name })}
            failure={failure}
            name={name}
            submit={t('members.dialog.timeoutSubmit')}
            danger={false}
            pending={pending}
            notice={viaReport?.first}
            onSubmit={submit}
            onClose={onClose}
        >
            <div className='grid gap-2'>
                <Label id={lengthId}>{t('members.dialog.length')}</Label>
                <Controller
                    control={control}
                    name='seconds'
                    render={({ field }) => (
                        <SegmentedControl
                            aria-labelledby={lengthId}
                            value={String(field.value)}
                            onValueChange={(value) => field.onChange(Number(value) as TimeoutSeconds)}
                            segments={TIMEOUT_SECONDS.map((length) => ({
                                value: String(length),
                                label: t(`members.lengths.${length}`)
                            }))}
                        />
                    )}
                />
                <p className='text-label text-text-secondary'>
                    {ends.date
                        ? t('members.dialog.endsOn', { time: ends.time, date: ends.date })
                        : t('members.dialog.endsToday', { time: ends.time })}
                </p>
            </div>
            {viaReport?.box}
            <Controller
                control={control}
                name='reason'
                render={({ field }) => (
                    <ReasonField name={name} value={field.value} onChange={field.onChange} onSubmit={submit} />
                )}
            />
        </ModerationDialog>
    )
}

/**
 * Mời ra (S-SET-03 `kick-confirm`) and Cấm (`ban-confirm`): both `danger`,
 * with a reason; Cấm also with how many days of their messages go (D-181).
 */
function RemoveDialog({
    kind,
    serverId,
    member,
    blocked,
    report,
    onClose
}: {
    kind: 'kick' | 'ban'
    serverId: string
    member: ServerMember
    blocked: Blocked
    report?: ReportResolve
    onClose: () => void
}) {
    const { t } = useTranslation('servers')
    const kick = useKickMember(serverId)
    const ban = useBanMember(serverId)
    const action = kind === 'kick' ? kick : ban
    const viaReport = useReportSend(serverId, report)
    const pending = viaReport ? viaReport.pending : action.isPending
    const [reason, setReason] = useState('')
    const [days, setDays] = useState<DeleteMessageDays>(0)
    const [refused, setRefused] = useState<Failure | null>(null)
    const failure = blocked ?? refused
    const name = useMemberName()(member)
    const daysId = useId()

    function submit() {
        if (pending || stopsSending(failure) || viaReport?.first) return
        setRefused(null)
        if (viaReport) {
            const reportAction: ReportAction =
                kind === 'kick' ? { type: 'kick' } : { type: 'ban', deleteMessageDays: days }
            return viaReport.send(reportAction, reason.trim() || null, onClose, setRefused)
        }
        const removal = { userId: member.userId, reason: reason.trim() || null }
        const after = {
            onSuccess: () => {
                toast(t(kind === 'kick' ? 'members.toast.kicked' : 'members.toast.banned', { name }))
                onClose()
            },
            onError: (error: unknown) => setRefused(failureOf(error))
        }
        if (kind === 'kick') kick.mutate(removal, after)
        else ban.mutate({ ...removal, deleteMessageDays: days }, after)
    }

    return (
        <ModerationDialog
            title={t(`members.dialog.${kind}Title`, { name })}
            body={t(`members.dialog.${kind}Body`, { name })}
            failure={failure}
            name={name}
            submit={t(`members.dialog.${kind}Submit`)}
            danger
            pending={pending}
            notice={viaReport?.first}
            onSubmit={submit}
            onClose={onClose}
        >
            {kind === 'ban' ? (
                // Three choices: the track hugs them (04 `ban-confirm`), not the dialog's width.
                <div className='flex flex-col items-start gap-2'>
                    <Label id={daysId}>{t('members.dialog.deleteMessages')}</Label>
                    <SegmentedControl
                        aria-labelledby={daysId}
                        value={String(days)}
                        onValueChange={(value) => setDays(Number(value) as DeleteMessageDays)}
                        segments={DELETE_MESSAGE_DAYS.map((count) => ({
                            value: String(count),
                            label: t(`members.deleteDays.${count}`)
                        }))}
                    />
                </div>
            ) : null}
            {viaReport?.box}
            <ReasonField name={name} value={reason} onChange={setReason} onSubmit={submit} />
        </ModerationDialog>
    )
}

/**
 * The dialog of one row's ⋯ choice, on the person as last read: `blocked`
 * when they came to outrank them meanwhile (04 SET-EDGE `target-outranked`),
 * said at once, the action off. From a report's card, `report` handles the
 * target with it (R14).
 */
export function ModerationDialogFor({
    kind,
    serverId,
    member,
    blocked,
    report,
    onClose
}: {
    kind: Moderation
    serverId: string
    member: ServerMember
    blocked: Blocked
    report?: ReportResolve
    onClose: () => void
}) {
    if (kind === 'timeout')
        return <TimeoutDialog serverId={serverId} member={member} blocked={blocked} report={report} onClose={onClose} />
    return (
        <RemoveDialog
            kind={kind}
            serverId={serverId}
            member={member}
            blocked={blocked}
            report={report}
            onClose={onClose}
        />
    )
}
