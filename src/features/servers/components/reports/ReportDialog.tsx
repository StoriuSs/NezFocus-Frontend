import '@/i18n/servers'
import '@/i18n/messaging'
import { type KeyboardEvent, useId, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { CircleCheck, Loader2, Paperclip, ShieldCheck } from 'lucide-react'
import { FormMessage } from '@/components/form/FormMessage'
import { Avatar, AvatarFallback, AvatarImage, AvatarInitial } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { messageTime, messageTimeInFull } from '@/features/messaging'
import { ConfirmRelationshipDialog, useBlockedIds } from '@/features/social'
import { settingsCache } from '@/features/users'
import { useCreateReport, useReportRecipients } from '../../api/useReports'
import {
    DESCRIPTION_MAX_LENGTH,
    MESSAGE_REASONS,
    PROFILE_REASONS,
    reportFieldProblem,
    type ReportSendProblem,
    reportSendProblem
} from '../../lib/reports'
import { type ReportSubject, useReportDialog } from '../../report-dialog.store'
import { RadioChoices } from '../dialogs/RadioChoices'
import type { ReportAbout, ReportReason } from '../../types'

/**
 * The report dialog (11 S-MOD-05), drawn by the AppShell while the store
 * holds a subject: a message (`choose-reason`) or a profile
 * (`target-member`). A new subject is a new dialog.
 */
export default function ReportDialog() {
    const subject = useReportDialog((state) => state.open)
    const hide = useReportDialog((state) => state.hide)
    if (!subject) return null
    const key = subject.kind === 'message' ? subject.messageId : `${subject.serverId}:${subject.person.userId}`
    return <ReportDialogFor key={key} subject={subject} onClose={hide} />
}

const aboutOf = (subject: ReportSubject): ReportAbout =>
    subject.kind === 'message'
        ? { messageId: subject.messageId }
        : { serverId: subject.serverId, userId: subject.person.userId }

/**
 * The form, then what follows it: `sent` (with "Chặn {Tên}" when not blocked
 * yet, R11), `no-recipient` when no one would see it (R20: asked as it opens,
 * and again by sending), and the block question in its place.
 */
function ReportDialogFor({ subject, onClose }: { subject: ReportSubject; onClose: () => void }) {
    const about = aboutOf(subject)
    const recipients = useReportRecipients(about)
    const [step, setStep] = useState<'form' | 'sent' | 'noRecipient' | 'block'>('form')
    const blocked = useBlockedIds().has(subject.person.userId)
    const name = subject.person.name

    if (step === 'block')
        return <ConfirmRelationshipDialog kind='block' userId={subject.person.userId} name={name} onClose={onClose} />
    if (step === 'noRecipient' || recipients.data === false)
        return (
            <After
                kind='noRecipient'
                subject={subject}
                canBlock={!blocked}
                onBlock={() => setStep('block')}
                onClose={onClose}
            />
        )
    if (step === 'sent')
        return (
            <After
                kind='sent'
                subject={subject}
                canBlock={!blocked}
                onBlock={() => setStep('block')}
                onClose={onClose}
            />
        )
    return (
        <ReportForm
            subject={subject}
            about={about}
            onSent={() => setStep('sent')}
            onNoRecipient={() => setStep('noRecipient')}
            onClose={onClose}
        />
    )
}

/** What the form holds: a reason (none at first) and a description (≤ 500, needed with "Khác"). */
const reportSchema = z
    .object({ reason: z.custom<ReportReason>().nullable(), description: z.string() })
    .superRefine(({ reason, description }, context) => {
        const problem = reportFieldProblem(reason, description)
        if (problem) context.addIssue({ code: 'custom', path: [problem], message: problem })
    })

type ReportValues = z.infer<typeof reportSchema>

/**
 * The form (`choose-reason`, `target-member`): what is reported, the
 * reasons, a description, privacy. Checked as "Gửi báo cáo" is pressed (the
 * button always on): no reason says so above the buttons; "Khác" with
 * nothing said marks the field and puts the focus in it.
 */
function ReportForm({
    subject,
    about,
    onSent,
    onNoRecipient,
    onClose
}: {
    subject: ReportSubject
    about: ReportAbout
    onSent: () => void
    onNoRecipient: () => void
    onClose: () => void
}) {
    const { t } = useTranslation('servers')
    const create = useCreateReport()
    const { control, handleSubmit, formState, clearErrors } = useForm<ReportValues>({
        resolver: zodResolver(reportSchema),
        defaultValues: { reason: null, description: '' }
    })
    const [reason, description] = useWatch({ control, name: ['reason', 'description'] })
    const [failure, setFailure] = useState<Exclude<ReportSendProblem, 'noRecipient'> | null>(null)
    const descriptionId = useId()
    const name = subject.person.name
    const reasons = subject.kind === 'message' ? MESSAGE_REASONS : PROFILE_REASONS
    const missing = formState.errors.reason ? 'reason' : formState.errors.description ? 'description' : null
    const pending = create.isPending
    const gone = failure === 'gone'
    const limited = failure === 'limited'

    const send = handleSubmit((values) => {
        if (!values.reason) return
        setFailure(null)
        const said = values.description.trim()
        create.mutate(
            { ...about, reason: values.reason, ...(said ? { description: said } : {}) },
            {
                onSuccess: onSent,
                onError: (error) => {
                    const why = reportSendProblem(error)
                    if (why === 'noRecipient') onNoRecipient()
                    else setFailure(why)
                }
            }
        )
    })
    // Ctrl + Enter in the description sends too: not while one is out, nor once nothing may go.
    const submit = () => {
        if (!pending && !gone && !limited) void send()
    }
    const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            submit()
        }
    }
    const count = description.trim().length

    return (
        <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
            <DialogContent
                className='gap-4 sm:max-w-[520px]'
                // As the frame (R4lHk): no corner ✕, "Hủy" closes; the privacy line under the field says the rest.
                hideCloseButton
                aria-describedby={undefined}
                // Chosen or typed: not closed by a click outside (C-14 › form đã sửa); never while sending.
                onInteractOutside={(event) => {
                    if (formState.isDirty || pending) event.preventDefault()
                }}
                onEscapeKeyDown={(event) => {
                    if (pending) event.preventDefault()
                }}
            >
                <DialogHeader>
                    <DialogTitle>
                        {subject.kind === 'message'
                            ? t('reports.dialog.titleMessage')
                            : t('reports.dialog.titleProfile', { name })}
                    </DialogTitle>
                </DialogHeader>
                <Quote subject={subject} />
                <Controller
                    control={control}
                    name='reason'
                    render={({ field }) => (
                        <RadioChoices
                            legend={t('reports.dialog.reason')}
                            name='report-reason'
                            value={field.value}
                            disabled={pending}
                            hint={subject.kind === 'profile' ? t('reports.dialog.profileHint', { name }) : undefined}
                            choices={reasons.map((one) => ({ value: one, label: t(`reports.reasons.${one}`) }))}
                            onChange={(next) => {
                                field.onChange(next)
                                // "Khác" left: back to optional, its error gone (S-MOD-05 › Tương tác).
                                clearErrors(next === 'other' ? 'reason' : ['reason', 'description'])
                            }}
                        />
                    )}
                />
                <div className='grid gap-1'>
                    <div className='flex items-center justify-between gap-2'>
                        <Label htmlFor={descriptionId} className='text-label font-medium text-text-secondary'>
                            {reason === 'other'
                                ? t('reports.dialog.descriptionRequired')
                                : t('reports.dialog.description')}
                        </Label>
                        <span
                            className={cn(
                                'tabular-nums text-label font-semibold',
                                count >= DESCRIPTION_MAX_LENGTH ? 'text-text-secondary' : 'text-text-tertiary'
                            )}
                        >
                            {count}/{DESCRIPTION_MAX_LENGTH}
                        </span>
                    </div>
                    <Controller
                        control={control}
                        name='description'
                        render={({ field }) => (
                            <Textarea
                                {...field}
                                id={descriptionId}
                                maxLength={DESCRIPTION_MAX_LENGTH}
                                placeholder={t('reports.dialog.placeholder')}
                                disabled={pending}
                                aria-invalid={missing === 'description' || undefined}
                                aria-describedby={
                                    missing === 'description' ? `${descriptionId}-error` : `${descriptionId}-hint`
                                }
                                className='min-h-[72px]'
                                onKeyDown={onKeyDown}
                            />
                        )}
                    />
                    {missing === 'description' ? (
                        <p id={`${descriptionId}-error`} className='text-label font-semibold text-danger'>
                            {t('reports.dialog.needDescription')}
                        </p>
                    ) : null}
                    <p id={`${descriptionId}-hint`} className='flex items-center gap-1.5 text-label text-text-tertiary'>
                        <ShieldCheck className='size-3.5 shrink-0' aria-hidden='true' />
                        {t('reports.dialog.privacy', { name })}
                    </p>
                </div>
                {missing === 'reason' ? (
                    <FormMessage tone='danger'>{t('reports.dialog.needReason')}</FormMessage>
                ) : null}
                {limited ? (
                    <FormMessage tone='neutral' icon='clock'>
                        {t('reports.dialog.limited')}
                    </FormMessage>
                ) : null}
                {gone ? (
                    <FormMessage tone='danger'>
                        {subject.kind === 'message'
                            ? t('reports.dialog.goneMessage')
                            : t('reports.dialog.goneProfile', { name })}
                    </FormMessage>
                ) : null}
                {failure === 'failed' ? <FormMessage tone='danger'>{t('reports.dialog.failed')}</FormMessage> : null}
                <DialogFooter>
                    {gone ? (
                        <Button type='button' onClick={onClose}>
                            {t('reports.dialog.close')}
                        </Button>
                    ) : (
                        <>
                            <Button type='button' variant='text' disabled={pending} onClick={onClose}>
                                {t('reports.dialog.cancel')}
                            </Button>
                            <Button type='button' disabled={pending || limited} onClick={submit}>
                                {pending ? <Loader2 className='animate-spin' aria-hidden='true' /> : null}
                                {t('reports.dialog.send')}
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

/** What is reported (S-MOD-05 › Khối trích): the message's head and 3 lines, or the profile with its bio. */
function Quote({ subject }: { subject: ReportSubject }) {
    const { t } = useTranslation('servers')
    const { t: tm } = useTranslation('messaging')
    const timeZone = useQuery(settingsCache).data?.timezone
    const { person } = subject
    if (subject.kind === 'profile')
        return (
            <div className='flex gap-3 rounded-input bg-surface-2 p-3'>
                <PersonPicture person={person} className='size-10' initialClassName='text-body' />
                <div className='grid min-w-0 gap-0.5'>
                    <p className='flex min-w-0 items-baseline gap-2'>
                        <span className='truncate text-body-sm font-semibold text-text-primary'>{person.name}</span>
                        {subject.username ? (
                            <span className='truncate text-label text-text-tertiary'>{subject.username}</span>
                        ) : null}
                    </p>
                    {subject.bio ? (
                        <p className='line-clamp-2 whitespace-pre-line break-words text-body-sm text-text-primary'>
                            {subject.bio}
                        </p>
                    ) : null}
                </div>
            </div>
        )
    const at = new Date(subject.createdAt)
    return (
        <div className='grid gap-1.5 rounded-input bg-surface-2 p-3'>
            <p className='flex min-w-0 items-center gap-2'>
                <PersonPicture person={person} className='size-5' initialClassName='text-micro' />
                <span className='truncate text-body-sm font-semibold text-text-primary'>{person.name}</span>
                <time
                    dateTime={subject.createdAt}
                    title={messageTimeInFull(at, timeZone, tm)}
                    className='shrink-0 text-label text-text-tertiary'
                >
                    {messageTime(at, new Date(), timeZone, tm)}
                </time>
            </p>
            {subject.text ? (
                <p className='line-clamp-3 whitespace-pre-line break-words text-body-sm text-text-primary'>
                    {subject.text}
                </p>
            ) : null}
            {subject.files > 0 ? (
                <p className='flex items-center gap-1.5 text-label text-text-secondary'>
                    <Paperclip className='size-3.5' aria-hidden='true' />
                    {t('reports.dialog.files', { count: subject.files })}
                </p>
            ) : null}
        </div>
    )
}

function PersonPicture({
    person,
    className,
    initialClassName
}: {
    person: ReportSubject['person']
    className: string
    initialClassName: string
}) {
    return (
        <Avatar className={cn('shrink-0', className)}>
            <AvatarImage src={person.avatarUrl ?? undefined} alt='' className='object-cover' />
            <AvatarFallback className={cn('bg-surface-3 font-semibold text-text-primary', initialClassName)}>
                <AvatarInitial name={person.name} />
            </AvatarFallback>
        </Avatar>
    )
}

/**
 * After the form: `sent` (centred, no title row, "Chặn {Tên}" + "Xong") or
 * `no-recipient` (`simple` 440: no one would see it; block, or close).
 */
function After({
    kind,
    subject,
    canBlock,
    onBlock,
    onClose
}: {
    kind: 'sent' | 'noRecipient'
    subject: ReportSubject
    canBlock: boolean
    onBlock: () => void
    onClose: () => void
}) {
    const { t } = useTranslation('servers')
    const name = subject.person.name
    const done = useRef<HTMLButtonElement>(null)
    const buttons = (
        <DialogFooter>
            {canBlock ? (
                <Button type='button' variant='outline' onClick={onBlock}>
                    {t('reports.dialog.block', { name })}
                </Button>
            ) : null}
            <Button ref={done} type='button' onClick={onClose}>
                {kind === 'sent' ? t('reports.dialog.done') : t('reports.dialog.close')}
            </Button>
        </DialogFooter>
    )
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className={kind === 'sent' ? 'gap-6 sm:max-w-[520px]' : 'sm:max-w-dialog'}
                hideCloseButton
                onOpenAutoFocus={(event) => {
                    event.preventDefault()
                    done.current?.focus()
                }}
            >
                {kind === 'sent' ? (
                    <div className='flex flex-col items-center gap-3 pt-2 text-center'>
                        <CircleCheck className='size-12 text-success' aria-hidden='true' />
                        <DialogTitle>{t('reports.dialog.sentTitle')}</DialogTitle>
                        <DialogDescription className='text-body text-text-secondary'>
                            {t('reports.dialog.sentBody', { server: subject.serverName })}
                        </DialogDescription>
                    </div>
                ) : (
                    <DialogHeader>
                        <DialogTitle>{t('reports.dialog.noRecipientTitle')}</DialogTitle>
                        <DialogDescription>
                            {t('reports.dialog.noRecipientBody', { server: subject.serverName, name })}
                        </DialogDescription>
                    </DialogHeader>
                )}
                {buttons}
            </DialogContent>
        </Dialog>
    )
}
