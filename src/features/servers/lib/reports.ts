import '@/i18n/servers'
import axios from 'axios'
import type { TFunction } from 'i18next'
import { getApiErrorType } from '@/lib/api-error'
import type { ReportAction, ReportReason, ReportResolution, ReportTarget, Server } from '../types'

/** What can be done to a member: the moderation dialogs' kinds. */
type Moderation = 'timeout' | 'kick' | 'ban'

/*
 * The rules of a report the dialog keeps before sending (REQ-SAFE-01,
 * 11 S-MOD-05); the backend decides again.
 */

/** A message's reasons, in the dialog's order (R16: "Gian lận học tập" second). */
export const MESSAGE_REASONS = ['spam', 'cheating', 'harassment', 'sensitive', 'scam', 'other'] as const

/** A profile's reasons, for its name, picture and bio only (R15). */
export const PROFILE_REASONS = ['offensive_profile', 'impersonation', 'spam', 'other'] as const

/** The longest description (SAFE-01). */
export const DESCRIPTION_MAX_LENGTH = 500

/** What stops a report before it goes: no reason; "Khác" with nothing said. */
export type ReportFieldProblem = 'reason' | 'description' | null

export function reportFieldProblem(reason: ReportReason | null, description: string): ReportFieldProblem {
    if (!reason) return 'reason'
    if (reason === 'other' && !description.trim()) return 'description'
    return null
}

/**
 * Why a report did not go (11 S-MOD-05 › Lỗi, REPORT-EDGE): no one would see
 * it (`no-recipient`), the message or the person gone, the day's 20 used,
 * or anything else, which may be tried again.
 */
export type ReportSendProblem = 'noRecipient' | 'gone' | 'limited' | 'failed'

export function reportSendProblem(error: unknown): ReportSendProblem {
    switch (getApiErrorType(error)) {
        case 'REPORT_NO_RECIPIENT':
            return 'noRecipient'
        case 'NOT_FOUND_ERROR':
            return 'gone'
        case 'RATE_LIMIT_EXCEEDED':
            return reasonOf(error) === 'reports' ? 'limited' : 'failed'
        default:
            return 'failed'
    }
}

/** The error's `data.reason` (camelCased by src/lib/api.ts): which limit was reached. */
function reasonOf(error: unknown): unknown {
    if (!axios.isAxiosError(error)) return undefined
    return (error.response?.data as { data?: { reason?: unknown } } | undefined)?.data?.reason
}

/*
 * The Reports page (04 S-SET-08, C-51): what a card says about where a
 * target stands, and how a handling is put in words.
 */

/** One thing done to a target, as a handling's record or a refusal gives it back. */
export type DoneAction = { type: ReportAction['type']; seconds?: number; deleteMessageDays?: number }

/** Who handled a target first, when, from where and how (`REPORT_ALREADY_RESOLVED`'s data). */
export interface ResolvedFirst {
    byId: string | null
    at: string
    via: string
    actions: DoneAction[]
}

/** The `data` of a `REPORT_ALREADY_RESOLVED` refusal (camelCased by src/lib/api.ts); null for any other error. */
export function resolvedFirstOf(error: unknown): ResolvedFirst | null {
    if (getApiErrorType(error) !== 'REPORT_ALREADY_RESOLVED' || !axios.isAxiosError(error)) return null
    const data = (error.response?.data as { data?: Record<string, unknown> } | undefined)?.data
    if (!data || typeof data.resolvedAt !== 'string') return null
    return {
        byId: typeof data.resolvedById === 'string' ? data.resolvedById : null,
        at: data.resolvedAt,
        via: typeof data.via === 'string' ? data.via : 'report',
        actions: Array.isArray(data.actions) ? (data.actions as DoneAction[]) : []
    }
}

/** One part of what was done ("xóa tin", "tạm khóa 1 giờ"), as words of `reports.page.did`. */
export type DidPart =
    | { key: 'ignore' | 'delete' | 'deleteInChannel' | 'deleteOnBan' | 'kick' | 'ban' }
    | { key: 'timeout'; seconds: number }

/**
 * What a handling did, in order (a deletion first, then the person): from
 * the page, a deletion in the channel's menu (D-114), or a ban that deleted
 * recent messages.
 */
export function didParts(actions: readonly DoneAction[], via: string): DidPart[] {
    return actions.map((action): DidPart => {
        switch (action.type) {
            case 'delete_message':
                return { key: via === 'channel' ? 'deleteInChannel' : via === 'ban' ? 'deleteOnBan' : 'delete' }
            case 'timeout':
                return { key: 'timeout', seconds: action.seconds ?? 0 }
            case 'kick':
            case 'ban':
            case 'ignore':
                return { key: action.type }
        }
    })
}

/** The Toast after one's own handling (S-SET-08 › Nội dung chữ › Toast). */
export type DoneToast =
    | { key: 'ignored' | 'deleted' | 'kicked' | 'banned' | 'deletedKicked' | 'deletedBanned' }
    | { key: 'timedOut' | 'deletedTimedOut'; seconds: number }

export function doneToast(actions: readonly DoneAction[]): DoneToast {
    const deleted = actions.some((action) => action.type === 'delete_message')
    const person = actions.find((action) => action.type !== 'delete_message')
    switch (person?.type) {
        case 'timeout':
            return { key: deleted ? 'deletedTimedOut' : 'timedOut', seconds: person.seconds ?? 0 }
        case 'kick':
            return { key: deleted ? 'deletedKicked' : 'kicked' }
        case 'ban':
            return { key: deleted ? 'deletedBanned' : 'banned' }
        case 'ignore':
            return { key: 'ignored' }
        default:
            return { key: 'deleted' }
    }
}

/** A line above a card's copy (C-51): how the message or the person stands now. */
export type CardNote =
    | { key: 'messageDeleted' | 'messageEdited' | 'memberLeft' | 'memberDeleted' | 'profileChanged' }
    | { key: 'timedOut'; until: string }
    | { key: 'profileChangedName'; name: string }

export function cardNotes(target: ReportTarget, now: Date): CardNote[] {
    const notes: CardNote[] = []
    if (target.now.message === 'deleted') notes.push({ key: 'messageDeleted' })
    if (target.now.message === 'edited') notes.push({ key: 'messageEdited' })
    if (target.kind === 'profile' && target.now.profileChanged) {
        const was = target.person.displayName ?? target.person.username
        const name = target.now.displayName
        notes.push(name && name !== was ? { key: 'profileChangedName', name } : { key: 'profileChanged' })
    }
    if (target.now.member === 'left') notes.push({ key: 'memberLeft' })
    if (target.now.member === 'deleted') notes.push({ key: 'memberDeleted' })
    const until = target.now.timeoutUntil
    if (target.now.member === 'timed_out' && until && new Date(until) > now) notes.push({ key: 'timedOut', until })
    return notes
}

/** What the viewer may do to a target's person from its card ("Xử lý {Tên}"), none when they are gone. */
export function personActions(target: ReportTarget): Moderation[] {
    if (target.now.member === 'left' || target.now.member === 'deleted') return []
    return (['timeout', 'kick', 'ban'] as const).filter((kind) => target.act[kind])
}

/** A target's reasons once each, in the order first given (a handled row's middle part). */
export const reasonsOf = (target: ReportTarget): ReportReason[] => [
    ...new Set(target.reports.map((report) => report.reason))
]

/** The name a target's person showed when reported; else the word for a deleted account. */
export function personName(target: ReportTarget, deleted: string): string {
    return target.person.displayName ?? target.person.username ?? deleted
}

/** "Tin nhắn của Khánh · #hoi-dap" (a room's chat by its name; a channel gone says so) / "Hồ sơ của Lan". */
export function targetWords(target: ReportTarget, server: Server, name: string, t: TFunction<'servers'>) {
    if (target.kind === 'profile') return t('reports.page.targetProfile', { name })
    const channel = server.channels.find((one) => one.id === target.channelId)
    if (!channel) return t('reports.page.targetNoChannel', { name })
    return t(channel.type === 'voice' ? 'reports.page.targetRoom' : 'reports.page.targetMessage', {
        name,
        channel: channel.name
    })
}

/** Who handled a target, when and how, however it is known: a handled row, or a refusal's data. */
export type Handled = { by: string | null; byId: string | null; at: string; via: string; actions: DoneAction[] }

export const fromResolution = (resolution: ReportResolution): Handled => ({
    by: resolution.by ? (resolution.by.displayName ?? resolution.by.username) : null,
    byId: resolution.by?.id ?? null,
    at: resolution.at,
    via: resolution.via,
    actions: resolution.actions
})

export const fromFirst = (first: ResolvedFirst): Handled => ({ by: null, ...first })

/** "xóa tin và tạm khóa 1 giờ": what was done, in words (S-SET-08 › Hàng Đã xử lý). */
export function didWords(handled: Handled, name: string, t: TFunction<'servers'>): string {
    const parts = didParts(handled.actions, handled.via).map((part) =>
        part.key === 'timeout'
            ? t('reports.page.did.timeout', { length: t(`members.lengths.${part.seconds}` as 'members.lengths.3600') })
            : t(`reports.page.did.${part.key}`, { name })
    )
    if (parts.length === 0) return t('reports.page.did.ignore')
    return parts.length === 1 ? parts[0]! : t('reports.page.did.both', { first: parts[0], second: parts[1] })
}
