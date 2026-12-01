import type { ChatPermissions, Message } from '../types'

/** What this person may do to this saved message: the rows of its menu (C-11, S-CHAT-03; SRS 1.70, 1.71). */
export interface AllowedActions {
    own: boolean
    /** Their own message, while they may post. */
    edit: boolean
    /** Anyone who may post. */
    reply: boolean
    /** Anyone's with MANAGE_MESSAGES; their own unless timed out. */
    delete: boolean
    /** "Add reaction" (a new emoji): ADD_REACTIONS (C-11). */
    react: boolean
    /** MANAGE_MESSAGES where the chat has pins, while it is not pinned (REQ-MSG-07, D-213). */
    pin: boolean
    /** MANAGE_MESSAGES, once it is pinned. */
    unpin: boolean
    /**
     * "Báo cáo tin nhắn" (REQ-SAFE-01, C-11): someone else's message, not a
     * system one; where the chat offers reports at all (a server's channel or
     * room chat, not a DM), and even while timed out (R10).
     */
    report: boolean
    /**
     * Taking a link preview away (L6, D-116): as deleting, the author unless
     * timed out, MANAGE_MESSAGES whatever the hierarchy; in a DM no one
     * manages, so only the author.
     */
    removeEmbed: boolean
}

export function allowedActions(
    me: string | undefined,
    permissions: ChatPermissions,
    message: Message,
    reports = false
): AllowedActions {
    const own = !!me && message.type === 'regular' && message.author?.id === me
    return {
        own,
        edit: own && permissions.send,
        reply: permissions.send,
        delete: permissions.manage || (own && permissions.deleteOwn),
        react: permissions.addReactions,
        pin: permissions.pins && !message.pinned,
        unpin: permissions.pins && message.pinned,
        report: reports && !own && message.type === 'regular' && !!message.author,
        removeEmbed: permissions.manage || (own && permissions.deleteOwn)
    }
}
