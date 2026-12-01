import { memo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import { CircleAlert, Clock, CornerUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import '@/i18n/messaging'
import { Avatar, AvatarFallback, AvatarImage, AvatarInitial } from '@/components/ui/avatar'
import { PopoverAnchor } from '@/components/ui/popover'
import { WithTooltip } from '@/components/ui/tooltip'
import { useCountdown } from '@/hooks/useCountdown'
import { ProfileTrigger } from '@/features/users'
import { cn } from '@/lib/utils'
import { useMentionWords } from '../hooks/useMentionWords'
import { plainText, type MentionPart } from '../lib/markdown'
import { composerNames, isRelated, mentionName, type MentionWords } from '../lib/mentions'
import { messageTime, messageTimeInFull } from '../lib/message-time'
import {
    isOutgoing,
    type ChatMessage,
    type MentionSource,
    type MessageHandlers,
    type OutgoingMessage,
    type RepliedMessage
} from '../types'
import { EmojiPicker } from './EmojiPicker'
import { HoverToolbar } from './HoverToolbar'
import type { ContentMentions } from './MentionChip'
import { MessageAttachments, OutgoingAttachments } from './attachments/MessageAttachments'
import { allowedActions } from '../lib/message-permissions'
import { MessageContent } from './MessageContent'
import { MessageEmbeds } from './MessageEmbeds'
import { MessageEditor } from './MessageEditor'
import { MessageMenu, type MenuAnchor } from './MessageMenu'
import { ReactionBar } from './ReactionBar'

/** The open editor of the message being edited (C-10 `editing`). */
export interface EditorState {
    saving: boolean
    save: (text: string) => void
    cancel: () => void
}

interface MessageRowProps {
    /** The row's key in the list: which message ↑ / ↓ and Tab come back to. */
    rowKey: string
    message: ChatMessage
    /** Under the one before, from the same person: no avatar, no name (C-10 `grouped`). */
    grouped: boolean
    now: Date
    timeZone?: string
    /** The browser online: a queued message shows as sending, else as waiting for the network. */
    online: boolean
    onRetry: (nonce: string) => unknown
    onDiscard: (nonce: string) => void
    handlers: MessageHandlers
    /** Set on the message being edited only. */
    editor?: EditorState
    /** The one message of the list reached with Tab; ↑ / ↓ move from there (C-10 › Accessibility). */
    tabbable: boolean
    /** Opened by a link or from a reply: lit up for a moment (C-10 `highlight`, D-48). */
    highlighted?: boolean
    onHighlightEnd?: () => void
    /** Heading a run of a blocked person's messages shown again: its messages' keys, and the way to fold it back ("Ẩn"). */
    hides?: readonly string[]
    onFold?: (keys: readonly string[], show: boolean) => void
}

/**
 * One message (C-10 MessageRow): a flat row, avatar 40, name and time, the
 * line of the message it answers (a click goes to it), the text with its
 * formatting (line breaks kept), "(edited)" and its reactions. A saved
 * message has its toolbar on hover or focus (C-11), and its menu there, on
 * a right-click or on Shift+F10 (S-CHAT-03); the emoji picker opens under
 * the toolbar (☺+, "Add reaction") or under the ☺+ after the reactions. A message not
 * saved yet is faded while it is sent, and says what went wrong under it
 * otherwise. Read out as "who, when: what", the formatting's markers left
 * out, then how many reactions. Opened by a link, its background fades to
 * `surface-2` twice and back (`highlight`). System messages are the
 * list's `SystemMessageRow`.
 *
 * Mentions are drawn with the names the message carries (D-171), its reply
 * line's too. One about the reader (C-10 `related`, D-39: it mentions them,
 * a role they hold, @everyone, or answers them; never their own) sits on
 * `surface-1` with a 2-wide `primary` rule at its left, and reads "mentions
 * you".
 *
 * The first of a blocked person's messages shown again ("Hiện", 02 S-CHAT-01
 * `blocked`, D-250) has a `text` button "Ẩn" on its time line, folding them
 * back.
 */
export const MessageRow = memo(function MessageRow({
    rowKey,
    message,
    grouped,
    now,
    timeZone,
    online,
    onRetry,
    onDiscard,
    handlers,
    editor,
    tabbable,
    highlighted = false,
    onHighlightEnd,
    hides,
    onFold
}: MessageRowProps) {
    const { t } = useTranslation('messaging')
    const { t: tc } = useTranslation()
    const words = useMentionWords()
    const [menu, setMenu] = useState<{ anchor: MenuAnchor } | null>(null)
    const [picker, setPicker] = useState<{ anchor: MenuAnchor } | null>(null)
    const openedFrom = useRef<HTMLElement | null>(null)
    const self = useRef<HTMLElement>(null)
    if (!isOutgoing(message) && message.type === 'system') return null

    const at = new Date(message.createdAt)
    const author = message.author
    const name = author?.displayName ?? author?.username ?? t('message.deletedAccount')
    const shownTime = grouped ? messageTime(at, at, timeZone, t) : messageTime(at, now, timeZone, t)
    const time = (
        <WithTooltip label={messageTimeInFull(at, timeZone, t)}>
            <time dateTime={message.createdAt} className='text-label text-text-tertiary'>
                {shownTime}
            </time>
        </WithTooltip>
    )
    // Their name and avatar open their profile (S-CHAT-05, D-253); the name is the keyboard's way in.
    const profile = author && { userId: author.id, serverId: handlers.serverId, name, avatarUrl: author.avatarUrl }
    // One's own on `primary` (C-03).
    const mine = author !== null && author !== undefined && author.id === handlers.me
    const avatar = (
        <Avatar className='size-10'>
            <AvatarImage src={author?.avatarUrl ?? undefined} alt='' className='object-cover' />
            <AvatarFallback
                className={cn(
                    'text-body-sm font-semibold',
                    mine ? 'bg-primary text-on-primary' : 'bg-surface-3 text-text-primary'
                )}
            >
                <AvatarInitial name={author?.displayName ?? author?.username} />
            </AvatarFallback>
        </Avatar>
    )
    const heading = (
        <h3 className='flex min-w-0 items-center gap-2'>
            {profile ? (
                <ProfileTrigger
                    {...profile}
                    className='min-w-0 truncate text-body font-semibold text-text-primary hover:underline'
                >
                    {name}
                </ProfileTrigger>
            ) : (
                <span className='truncate text-body font-semibold text-text-primary'>{name}</span>
            )}
            {time}
        </h3>
    )
    const outgoing = isOutgoing(message) ? message : undefined
    const saved = isOutgoing(message) ? undefined : message
    const source = handlers.mentions
    const mentions: ContentMentions = {
        names: { users: message.mentionUsers ?? [], roles: message.mentionRoles ?? [], channel: source.channel },
        everyone: message.mentionEveryone ?? false,
        here: saved?.mentionHereUserIds ?? [],
        me: handlers.me,
        roleIds: source.roleIds,
        serverId: handlers.serverId
    }
    const related = saved !== undefined && isRelated(saved, { id: handlers.me, roleIds: source.roleIds })
    // Read as "who, when[, answering whom][, mentions you]: what[ (edited)]" (C-10 › Accessibility).
    const replyName =
        message.replyTo?.author?.displayName ?? message.replyTo?.author?.username ?? t('message.deletedAccount')
    const say = (part: MentionPart) => mentionName(part, mentions.names, words)
    const read = { name, time: shownTime, content: plainText(message.content, say), replyTo: replyName }
    const label =
        (message.replyTo
            ? t(
                  message.replyTo.deleted
                      ? related
                          ? 'message.labelReplyDeletedRelated'
                          : 'message.labelReplyDeleted'
                      : related
                        ? 'message.labelReplyRelated'
                        : 'message.labelReply',
                  read
              )
            : t(related ? 'message.labelRelated' : 'message.label', read)) +
        (saved?.editedAt ? ` ${t('message.edited')}` : '') +
        (saved?.reactions.length ? `, ${t('reactions.inMessage', { count: saved.reactions.length })}` : '')
    // Queued behind another: shown as sending, or as waiting for the network while offline.
    const state = outgoing?.state === 'queued' ? (online ? 'sending' : 'waiting') : outgoing?.state
    // Waiting for the network looks on its way too: faded, as the frame S-SHELL-01 `offline` draws it.
    // Busy only while sending: a screen reader holds back the status line inside a busy row.
    const onItsWay = state === 'sending' || state === 'waiting'

    const openMenu = (anchor: MenuAnchor, from: HTMLElement) => {
        openedFrom.current = from
        setMenu({ anchor })
    }
    /** The picker under the toolbar (null), or under the ☺+ after the reactions. */
    const openPicker = (from: HTMLElement | null) => {
        const row = from?.closest('article')
        if (from && row) {
            const box = from.getBoundingClientRect()
            const rowBox = row.getBoundingClientRect()
            openedFrom.current = row as HTMLElement
            setPicker({ anchor: { x: box.left - rowBox.left, y: box.bottom - rowBox.top } })
        } else {
            setPicker({ anchor: null })
        }
    }
    const contextMenu = (event: MouseEvent<HTMLElement>) => {
        // From a portal drawn inside it (the profile popover, its dialogs): the browser's menu.
        if (!event.currentTarget.contains(event.target as Node)) return
        if (!saved || editor) return
        event.preventDefault()
        const box = event.currentTarget.getBoundingClientRect()
        openMenu({ x: event.clientX - box.left, y: event.clientY - box.top }, event.currentTarget)
    }
    // On the message itself, not on a button or the editor inside it.
    const keyDown = (event: KeyboardEvent<HTMLElement>) => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            const all = [...(event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('article') ?? [])]
            const next = all[all.indexOf(event.currentTarget) + (event.key === 'ArrowUp' ? -1 : 1)]
            if (!next) return
            event.preventDefault()
            next.focus()
        } else if (saved && (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))) {
            event.preventDefault()
            openMenu(null, event.currentTarget)
        }
    }

    return (
        <article
            ref={self}
            data-row-key={rowKey}
            tabIndex={tabbable ? 0 : -1}
            aria-label={label}
            aria-busy={state === 'sending' || undefined}
            data-highlight={highlighted || undefined}
            data-related={related || undefined}
            onContextMenu={contextMenu}
            onKeyDown={keyDown}
            onAnimationEnd={(event) => {
                if (highlighted && event.target === event.currentTarget) onHighlightEnd?.()
            }}
            className={cn(
                'group relative flex gap-3 px-4',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
                // One step up on hover and focus: `bg` to `surface-1`, `related` to `surface-2` (C-10 › Trạng thái).
                related
                    ? 'bg-surface-1 hover:bg-surface-2 focus-visible:bg-surface-2'
                    : 'hover:bg-surface-1 focus-visible:bg-surface-1',
                grouped ? 'py-0.5' : 'mt-2 py-1',
                (menu || picker || editor) && (related ? 'bg-surface-2' : 'bg-surface-1'),
                onItsWay && 'opacity-50',
                highlighted && 'animate-highlight'
            )}
        >
            {related ? <span aria-hidden='true' className='absolute inset-y-0 left-0 w-0.5 bg-primary' /> : null}
            <div className='flex w-10 shrink-0 justify-center'>
                {grouped ? (
                    // The grouped message's own time, shown on hover (C-10 › Luật).
                    <span className='pt-1 text-micro opacity-0 group-hover:opacity-100 group-has-[:focus-visible]:opacity-100'>
                        {time}
                    </span>
                ) : profile ? (
                    <ProfileTrigger
                        {...profile}
                        label={tc('shell.profileOf', { name })}
                        tabbable={false}
                        className='h-10 rounded-full'
                    >
                        {avatar}
                    </ProfileTrigger>
                ) : (
                    avatar
                )}
            </div>
            <div className='min-w-0 flex-1'>
                {message.replyTo ? (
                    <ReplyLine quoted={message.replyTo} onShow={handlers.show} source={source} words={words} />
                ) : null}
                {grouped ? null : hides && onFold ? (
                    // "Ẩn" beside the heading, not in it: the heading reads "who, when" as on any message.
                    <div className='flex items-center gap-2'>
                        {heading}
                        <button
                            type='button'
                            aria-label={t('blocked.hideLabel')}
                            onClick={(event) => {
                                const log = event.currentTarget.closest('[role=log]')
                                onFold(hides, false)
                                // Focus back to the folded row's "Hiện" (these messages go).
                                requestAnimationFrame(() =>
                                    log?.querySelector<HTMLElement>(`[data-fold="${hides[0]}"]`)?.focus()
                                )
                            }}
                            className='text-label text-primary hover:underline'
                        >
                            {t('blocked.hide')}
                        </button>
                    </div>
                ) : (
                    heading
                )}
                {saved && editor ? (
                    <MessageEditor
                        messageId={saved.id}
                        content={saved.content}
                        names={composerNames(saved.content, mentions.names, words)}
                        saving={editor.saving}
                        onSave={editor.save}
                        onCancel={editor.cancel}
                        source={source}
                        me={handlers.me}
                        mentionEveryone={handlers.permissions.mentionEveryone}
                    />
                ) : (
                    <MessageContent
                        content={message.content}
                        readLink={handlers.readLink}
                        mentions={mentions}
                        trailing={
                            saved?.editedAt ? (
                                <WithTooltip
                                    label={t('message.editedAt', {
                                        time: messageTimeInFull(new Date(saved.editedAt), timeZone, t)
                                    })}
                                >
                                    <span className='text-label text-text-tertiary'>{t('message.edited')}</span>
                                </WithTooltip>
                            ) : undefined
                        }
                    />
                )}
                {saved?.attachments.length ? (
                    <MessageAttachments
                        files={saved.attachments}
                        onOpen={(file, from) => handlers.openFile(saved, file, from)}
                    />
                ) : null}
                {outgoing?.files?.length ? <OutgoingAttachments ids={outgoing.files} /> : null}
                {saved && !editor ? (
                    <MessageEmbeds
                        message={saved}
                        readLink={handlers.readLink}
                        canRemove={allowedActions(handlers.me, handlers.permissions, saved).removeEmbed}
                    />
                ) : null}
                {saved && !editor ? (
                    <ReactionBar message={saved} handlers={handlers} onAdd={(button) => openPicker(button)} />
                ) : null}
                {state === 'sending' ? <span className='sr-only'>{t('message.sending')}</span> : null}
                {outgoing && state !== 'sending' ? (
                    <OutgoingLine
                        message={{ ...outgoing, state: state ?? outgoing.state }}
                        onRetry={onRetry}
                        onDiscard={onDiscard}
                    />
                ) : null}
            </div>
            {saved && !editor ? (
                <>
                    <HoverToolbar
                        message={saved}
                        handlers={handlers}
                        menuOpen={menu !== null || picker !== null}
                        onMore={(button) => openMenu(null, button)}
                        onReact={() => {
                            // Back to the message once it closes: the toolbar hides without hover.
                            openedFrom.current = self.current
                            openPicker(null)
                        }}
                    />
                    <MessageMenu
                        message={saved}
                        handlers={handlers}
                        open={menu !== null}
                        anchor={menu?.anchor ?? null}
                        onOpenChange={(open) => !open && setMenu(null)}
                        returnFocus={() => openedFrom.current?.focus()}
                        onReact={() => openPicker(null)}
                    />
                    <EmojiPicker
                        open={picker !== null}
                        onOpenChange={(open) => !open && setPicker(null)}
                        onPick={(emoji) => handlers.react(saved, emoji, 'add')}
                        userId={handlers.me}
                        align={picker?.anchor ? 'start' : 'end'}
                        returnFocus={() => openedFrom.current?.focus()}
                    >
                        <PopoverAnchor asChild>
                            <span
                                aria-hidden='true'
                                className='pointer-events-none absolute size-0'
                                style={hangAt(picker?.anchor ?? null)}
                            />
                        </PopoverAnchor>
                    </EmojiPicker>
                </>
            ) : null}
        </article>
    )
})

/** Where a picker hangs: under the ☺+ it was opened from, else under the toolbar (C-11). */
const hangAt = (anchor: MenuAnchor): CSSProperties =>
    anchor ? { left: anchor.x, top: anchor.y } : { right: 16, top: 14 }

/**
 * The message a reply answers (C-10 `reply`): who wrote it and its text
 * without formatting, its mentions named (D-171), on one line; a click goes
 * to it in the list, lit up (S-CHAT-01). "Original message was deleted" once
 * it is.
 */
function ReplyLine({
    quoted,
    onShow,
    source,
    words
}: {
    quoted: RepliedMessage
    onShow: (messageId: string) => void
    source: MentionSource
    words: MentionWords
}) {
    const { t } = useTranslation('messaging')
    const name = quoted.author?.displayName ?? quoted.author?.username ?? t('message.deletedAccount')
    const line = 'flex min-w-0 max-w-full items-center gap-1 text-label text-text-tertiary'
    if (quoted.deleted) {
        return (
            <p className={line}>
                <CornerUpRight className='size-3.5 shrink-0' aria-hidden='true' />
                <span>{t('message.replyDeleted')}</span>
            </p>
        )
    }
    return (
        <button type='button' onClick={() => onShow(quoted.id)} className={cn(line, 'hover:text-text-secondary')}>
            <CornerUpRight className='size-3.5 shrink-0' aria-hidden='true' />
            <span className='sr-only'>{t('message.replyTo', { name })}</span>
            <span className='shrink-0 font-semibold text-text-secondary' aria-hidden='true'>
                {name}
            </span>
            <span className='truncate'>
                {quoted.content
                    ? plainText(quoted.content, (part) =>
                          mentionName(
                              part,
                              { users: quoted.mentionUsers, roles: quoted.mentionRoles, channel: source.channel },
                              words
                          )
                      )
                    : // Files alone: what was sent, as the inbox says it (06 › nội dung).
                      sentLine(quoted.files, t)}
            </span>
        </button>
    )
}

/** A message of files alone, on a reply line: "Đã gửi một ảnh", "Đã gửi 3 tệp" (06 › nội dung). */
function sentLine({ count, images }: RepliedMessage['files'], t: TFunction<'messaging'>): string {
    const all = images === count
    if (count === 1) return t(all ? 'attach.sentImage' : 'attach.sentFile')
    return t(all ? 'attach.sentImages' : 'attach.sentFiles', { count })
}

/** What happened to a message not saved yet (C-10 `failed`, `rate-limited`; S-CHAT-01 "Sẽ gửi khi có mạng"). */
function OutgoingLine({
    message,
    onRetry,
    onDiscard
}: {
    message: OutgoingMessage
    onRetry: (nonce: string) => unknown
    onDiscard: (nonce: string) => void
}) {
    const { t } = useTranslation('messaging')
    const seconds = useCountdown(message.state === 'rate-limited' ? message.retryAt : null)

    if (message.state === 'failed' || message.state === 'refused') {
        // Text buttons, primary like the frame's (C-10 `failed`). Refused: no "Try again", it would fail again (D-250).
        const action = 'font-semibold text-primary hover:underline'
        return (
            <p role='alert' className='mt-1 flex items-center gap-1.5 text-label text-danger'>
                <CircleAlert className='size-4 shrink-0' aria-hidden='true' />
                {t('message.failed')} ·
                {message.state === 'failed' ? (
                    <>
                        <button type='button' className={action} onClick={() => void onRetry(message.nonce)}>
                            {t('message.retry')}
                        </button>
                        ·
                    </>
                ) : null}
                <button type='button' className={action} onClick={() => onDiscard(message.nonce)}>
                    {t('message.discard')}
                </button>
            </p>
        )
    }
    // The clock for both, as the frames (S-CHAT-01 `message-states`, S-SHELL-01 `offline`): it goes later, by itself.
    return (
        <p role='status' className='mt-1 flex items-center gap-1.5 text-label text-text-secondary'>
            <Clock className='size-4 shrink-0' aria-hidden='true' />
            {message.state === 'rate-limited' ? t('message.rateLimited', { count: seconds }) : t('message.waiting')}
        </p>
    )
}
