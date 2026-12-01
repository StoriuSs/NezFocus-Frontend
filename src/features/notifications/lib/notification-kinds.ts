import type { Notification } from '../types'

/*
 * What kind an item is, with nothing else loaded: the badge's cache code
 * (`inbox-cache.ts`, not lazy) reads these, and the inbox's words stay in
 * its own chunk (D-193).
 */

/** Whether an item is about a task (05 S-TASK-02 opens it). */
export const isTaskItem = (item: Notification) =>
    item.type === 'task_assigned' || item.type === 'task_reminder' || item.type === 'task_unassigned'

/** Whether an item is about a server: one handed to one, or what was done to one there. */
export const isServerItem = (item: Notification) => item.type === 'owner_transferred' || item.type === 'moderation'

/** A kick or a ban: nothing to open, read once the inbox shows it (06 › Luật hộp thư, H1). */
export const isRemoval = (item: Notification) =>
    item.type === 'moderation' && (item.server?.action === 'kick' || item.server?.action === 'ban')

/** A friend request to me, or mine accepted (D-111): about a person, no server. */
export const isFriendItem = (item: Notification) => item.type === 'friend_request' || item.type === 'friend_accepted'

/** A call to me missed (REQ-SOCIAL-06): about its caller, in our DM, no server. */
export const isCallItem = (item: Notification) => item.type === 'missed_call'

/**
 * A report item (D-112, D-113): reports waiting in a server (a moderator's),
 * or mine reviewed (a reporter's); no one is its subject.
 */
export const isReportItem = (item: Notification) => item.type === 'reports_pending' || item.type === 'report_reviewed'
