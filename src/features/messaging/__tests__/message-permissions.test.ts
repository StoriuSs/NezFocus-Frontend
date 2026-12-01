import { describe, expect, it } from 'vitest'
import { allowedActions } from '../lib/message-permissions'
import type { ChatPermissions, Message } from '../types'

const message = (authorId: string): Message => ({
    attachments: [],
    embeds: [],
    id: 'm1',
    channelId: 'hoi-dap',
    type: 'regular',
    author: { id: authorId, username: authorId, displayName: authorId, avatarUrl: null },
    content: 'Câu 3?',
    mentionUsers: [],
    mentionRoles: [],
    mentionEveryone: false,
    mentionHereUserIds: [],
    systemEvent: null,
    systemData: null,
    systemUser: null,
    systemUsers: [],
    pinned: false,
    reactions: [],
    replyTo: null,
    editedAt: null,
    createdAt: '2026-10-18T13:02:00.000Z'
})

const MEMBER: ChatPermissions = {
    attachFiles: true,
    send: true,
    sendBlocked: null,
    manage: false,
    pins: false,
    deleteOwn: true,
    react: true,
    addReactions: true,
    mentionEveryone: false
}
const MANAGERS_ONLY: ChatPermissions = {
    attachFiles: true,
    send: false,
    sendBlocked: { reason: 'managers-only' },
    manage: false,
    pins: false,
    deleteOwn: true,
    react: true,
    addReactions: true,
    mentionEveryone: false
}
const TIMED_OUT: ChatPermissions = {
    attachFiles: true,
    send: false,
    sendBlocked: { reason: 'timed-out', until: '2026-10-18T15:30:00Z' },
    manage: false,
    pins: false,
    deleteOwn: false,
    react: false,
    addReactions: false,
    mentionEveryone: false
}
const MODERATOR: ChatPermissions = {
    attachFiles: true,
    send: true,
    sendBlocked: null,
    manage: true,
    pins: true,
    deleteOwn: true,
    react: true,
    addReactions: true,
    mentionEveryone: false
}

describe('What one may do to a message (REQ-MSG-05, SRS 1.70)', () => {
    it("lets a member edit, reply to and delete their own message, only reply to someone else's", () => {
        expect(allowedActions('an', MEMBER, message('an'))).toEqual({
            own: true,
            edit: true,
            reply: true,
            delete: true,
            react: true,
            pin: false,
            unpin: false,
            report: false,
            removeEmbed: true
        })
        expect(allowedActions('an', MEMBER, message('tuan'))).toEqual({
            own: false,
            edit: false,
            reply: true,
            delete: false,
            react: true,
            pin: false,
            unpin: false,
            report: false,
            removeEmbed: false
        })
    })

    it("offers a report on someone else's message where the chat has reports, even timed out (REQ-SAFE-01, R10)", () => {
        expect(allowedActions('an', MEMBER, message('tuan'), true).report).toBe(true)
        expect(allowedActions('an', TIMED_OUT, message('tuan'), true).report).toBe(true)
        // Not one's own, not where the chat has none (a DM, D-30).
        expect(allowedActions('an', MEMBER, message('an'), true).report).toBe(false)
        expect(allowedActions('an', MEMBER, message('tuan'), false).report).toBe(false)
        // Nor a system message: no one wrote it.
        expect(allowedActions('an', MEMBER, { ...message('tuan'), type: 'system' }, true).report).toBe(false)
    })

    it('lets the author delete but not edit in a channel only managers may post in', () => {
        expect(allowedActions('an', MANAGERS_ONLY, message('an'))).toMatchObject({
            edit: false,
            reply: false,
            delete: true
        })
    })

    it('leaves a timed-out author neither edit nor delete', () => {
        expect(allowedActions('an', TIMED_OUT, message('an'))).toMatchObject({
            edit: false,
            reply: false,
            delete: false
        })
    })

    it("lets MANAGE_MESSAGES delete anyone's message, never edit it", () => {
        expect(allowedActions('an', MODERATOR, message('tuan'))).toMatchObject({ edit: false, delete: true })
    })

    it('gives nothing of "own" before the profile is known', () => {
        expect(allowedActions(undefined, MEMBER, message('an')).own).toBe(false)
    })

    it('offers "Add reaction" only with ADD_REACTIONS (C-11)', () => {
        expect(allowedActions('an', { ...MEMBER, addReactions: false }, message('tuan')).react).toBe(false)
        expect(allowedActions('an', TIMED_OUT, message('tuan')).react).toBe(false)
    })

    it('offers MANAGE_MESSAGES "Pin", or "Unpin" once pinned (REQ-MSG-07)', () => {
        expect(allowedActions('an', MODERATOR, message('tuan'))).toMatchObject({ pin: true, unpin: false })
        expect(allowedActions('an', MODERATOR, { ...message('tuan'), pinned: true })).toMatchObject({
            pin: false,
            unpin: true
        })
        expect(allowedActions('an', MEMBER, { ...message('tuan'), pinned: true }).unpin).toBe(false)
    })

    it('offers neither "Pin" nor "Unpin" where the chat has no pins, MANAGE_MESSAGES or not (D-213)', () => {
        const roomModerator = { ...MODERATOR, pins: false }
        expect(allowedActions('an', roomModerator, message('tuan'))).toMatchObject({ pin: false, unpin: false })
        expect(allowedActions('an', roomModerator, { ...message('tuan'), pinned: true }).unpin).toBe(false)
        expect(allowedActions('an', roomModerator, message('tuan')).delete).toBe(true)
    })
})

describe('Who may take a link preview away (L6, REQ-MSG-11, D-116)', () => {
    it('lets the author unless timed out, and MANAGE_MESSAGES on anyone, as deleting', () => {
        expect(allowedActions('an', MEMBER, message('an')).removeEmbed).toBe(true)
        expect(allowedActions('an', MEMBER, message('tuan')).removeEmbed).toBe(false)
        expect(allowedActions('an', TIMED_OUT, message('an')).removeEmbed).toBe(false)
        expect(allowedActions('an', { ...MEMBER, manage: true }, message('tuan')).removeEmbed).toBe(true)
    })
})
