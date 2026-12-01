import { describe, expect, it } from 'vitest'
import { AxiosError } from 'axios'
import { apiError } from '@/test/helpers'
import {
    cardNotes,
    didParts,
    doneToast,
    personActions,
    reasonsOf,
    reportFieldProblem,
    reportSendProblem,
    resolvedFirstOf
} from '../lib/reports'
import type { ReportTarget } from '../types'

const target = (extra: Partial<ReportTarget> = {}, now: Partial<ReportTarget['now']> = {}): ReportTarget => ({
    id: 't1',
    kind: 'message',
    status: 'open',
    channelId: 'hoi-dap',
    messageId: 'm1',
    person: { id: 'khanh', username: 'khanh', displayName: 'Khánh', avatarUrl: null },
    bio: null,
    message: { content: 'Bán đề', mentionUsers: [], files: [], editedAt: null, createdAt: '2026-10-18T13:05:00Z' },
    reports: [
        { id: 'r1', reason: 'cheating', description: null, createdAt: '2026-10-18T13:07:00Z' },
        { id: 'r2', reason: 'scam', description: 'Đòi chuyển khoản', createdAt: '2026-10-18T14:30:00Z' },
        { id: 'r3', reason: 'cheating', description: null, createdAt: '2026-10-18T14:31:00Z' }
    ],
    resolution: null,
    now: {
        message: 'present',
        member: 'present',
        timeoutUntil: null,
        profileChanged: false,
        displayName: 'Khánh',
        ...now
    },
    act: { timeout: true, kick: true, ban: false },
    createdAt: '2026-10-18T13:07:00Z',
    ...extra
})

describe('A report before it goes (11 S-MOD-05)', () => {
    it('needs a reason, and words with "Khác" (REQ-SAFE-01)', () => {
        expect(reportFieldProblem(null, 'anything')).toBe('reason')
        expect(reportFieldProblem('other', '   ')).toBe('description')
        expect(reportFieldProblem('other', 'Gửi link lạ')).toBeNull()
        expect(reportFieldProblem('scam', '')).toBeNull()
    })

    it('reads why it did not go: no one to receive it, gone, the day used up, anything else', () => {
        expect(reportSendProblem(apiError(409, 'REPORT_NO_RECIPIENT'))).toBe('noRecipient')
        expect(reportSendProblem(apiError(404, 'NOT_FOUND_ERROR'))).toBe('gone')
        expect(reportSendProblem(apiError(429, 'RATE_LIMIT_EXCEEDED', { data: { reason: 'reports' } }))).toBe('limited')
        // Another limit (the app's per-minute one) is not the day's 20: try again.
        expect(reportSendProblem(apiError(429, 'RATE_LIMIT_EXCEEDED', { data: { reason: 'global' } }))).toBe('failed')
        expect(reportSendProblem(new AxiosError('offline'))).toBe('failed')
    })
})

describe('The Reports page (04 S-SET-08, C-51)', () => {
    it('reads who handled it first from REPORT_ALREADY_RESOLVED, nothing from another error', () => {
        const first = resolvedFirstOf(
            apiError(409, 'REPORT_ALREADY_RESOLVED', {
                data: {
                    resolvedById: 'tuan',
                    resolvedAt: '2026-10-18T14:46:00Z',
                    via: 'report',
                    actions: [{ type: 'delete_message' }]
                }
            })
        )
        expect(first).toEqual({
            byId: 'tuan',
            at: '2026-10-18T14:46:00Z',
            via: 'report',
            actions: [{ type: 'delete_message' }]
        })
        expect(resolvedFirstOf(apiError(404, 'NOT_FOUND_ERROR'))).toBeNull()
    })

    it('says a deletion as where it was done: the page, the channel (D-114), a ban', () => {
        const actions = [{ type: 'delete_message' as const }, { type: 'timeout' as const, seconds: 3600 }]
        expect(didParts(actions, 'report')).toEqual([{ key: 'delete' }, { key: 'timeout', seconds: 3600 }])
        expect(didParts([{ type: 'delete_message' }], 'channel')).toEqual([{ key: 'deleteInChannel' }])
        expect(didParts([{ type: 'delete_message' }], 'ban')).toEqual([{ key: 'deleteOnBan' }])
        expect(didParts([{ type: 'ignore' }], 'report')).toEqual([{ key: 'ignore' }])
    })

    it('picks the Toast of what one did (S-SET-08 › Toast)', () => {
        expect(doneToast([{ type: 'ignore' }])).toEqual({ key: 'ignored' })
        expect(doneToast([{ type: 'delete_message' }])).toEqual({ key: 'deleted' })
        expect(doneToast([{ type: 'delete_message' }, { type: 'timeout', seconds: 3600 }])).toEqual({
            key: 'deletedTimedOut',
            seconds: 3600
        })
        expect(doneToast([{ type: 'kick' }])).toEqual({ key: 'kicked' })
        expect(doneToast([{ type: 'delete_message' }, { type: 'ban', deleteMessageDays: 0 }])).toEqual({
            key: 'deletedBanned'
        })
    })

    it('says how the message and the person stand now (REPORT-EDGE)', () => {
        const now = new Date('2026-10-18T14:40:00Z')
        expect(cardNotes(target({}, { message: 'deleted' }), now)).toEqual([{ key: 'messageDeleted' }])
        expect(cardNotes(target({}, { message: 'edited' }), now)).toEqual([{ key: 'messageEdited' }])
        expect(cardNotes(target({}, { member: 'left' }), now)).toEqual([{ key: 'memberLeft' }])
        expect(cardNotes(target({}, { member: 'deleted' }), now)).toEqual([{ key: 'memberDeleted' }])
        expect(cardNotes(target({}, { member: 'timed_out', timeoutUntil: '2026-10-18T15:47:00Z' }), now)).toEqual([
            { key: 'timedOut', until: '2026-10-18T15:47:00Z' }
        ])
        // A timeout over by now says nothing.
        expect(cardNotes(target({}, { member: 'timed_out', timeoutUntil: '2026-10-18T14:00:00Z' }), now)).toEqual([])
        const lan = target(
            {
                kind: 'profile',
                message: null,
                person: { id: 'lan', username: 'lan.vu', displayName: 'Lan', avatarUrl: null }
            },
            { message: null, profileChanged: true, displayName: 'Lan Vũ' }
        )
        expect(cardNotes(lan, now)).toEqual([{ key: 'profileChangedName', name: 'Lan Vũ' }])
        expect(cardNotes({ ...lan, now: { ...lan.now, displayName: 'Lan' } }, now)).toEqual([{ key: 'profileChanged' }])
    })

    it('offers the moves the backend allows on the person, none once they are gone (R12)', () => {
        expect(personActions(target())).toEqual(['timeout', 'kick'])
        expect(personActions(target({}, { member: 'left' }))).toEqual([])
        expect(personActions(target({}, { member: 'deleted' }))).toEqual([])
    })

    it('lists the reasons once each, in the order given', () => {
        expect(reasonsOf(target())).toEqual(['cheating', 'scam'])
    })
})
