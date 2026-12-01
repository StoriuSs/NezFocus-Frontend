import type { TFunction } from 'i18next'
import '@/i18n/notifications'
import { plainMessage, type MentionWords } from '@/features/messaging'
import type { InboxPlace, InboxPlaces, Notification } from '../types'
import { dueDate, timeoutEnd } from './inbox-time'
import { isCallItem, isFriendItem, isRemoval, isReportItem, isServerItem, isTaskItem } from './notification-kinds'

export { isCallItem, isFriendItem, isRemoval, isReportItem, isServerItem, isTaskItem }

/** What a row says (C-29): its title, the message's words, and where it is. */
export interface NotificationText {
    title: string
    /** The message now, plain and on one line (2 lines shown); null when it has nothing to say. */
    content: string | null
    /**
     * "#{kênh} · {Server}" ("{Phòng} · {Server}" for a voice room's chat); a server item's server, as named then; null while
     * the servers load, for a channel no longer viewed, for a kick or a ban.
     */
    source: string | null
    /** The names in it: the row cuts the server's name first, keeping the channel's (C-29). */
    place: InboxPlace | null
}

export interface TextSources {
    t: TFunction<'notifications'>
    words: MentionWords
    places: InboxPlaces
    /** Now and the account's zone: a due date says its year when it is another. */
    now: Date
    timeZone?: string
}

/** Who the item is from: the name, else the username; a deleted account says so (D-182). */
function actorName(item: Notification, t: TFunction<'notifications'>): string {
    return item.actor?.displayName ?? item.actor?.username ?? t('row.deletedAccount')
}

/** "@everyone", "@here", "@Trưởng nhóm": what a wide mention reached, the role by its name now. */
function reached(item: Notification, words: MentionWords): string | null {
    switch (item.reason) {
        case 'everyone':
            return '@everyone'
        case 'here':
            return '@here'
        case 'role': {
            const role = item.message?.mentionRoles.find((one) => one.id === item.roleId)
            return role ? `@${role.name}` : words.unknownRole
        }
        default:
            return null
    }
}

/** The message's words, mentions by name, on one line; "Đã gửi 3 tệp" for files alone. */
function contentOf(item: Notification, { t, words, places }: TextSources): string | null {
    const message = item.message
    if (!message) return null
    const names = {
        users: message.mentionUsers,
        roles: message.mentionRoles,
        channel: (channelId: string) => places.mentionChannel(channelId, item.serverId ?? '')
    }
    const said = plainMessage(message.content, names, words).replace(/\s+/g, ' ').trim()
    if (said) return said
    const { count, images } = message.files
    if (count === 0) return null
    const allImages = count === images
    if (count === 1) return t(allImages ? 'row.image' : 'row.file')
    return allImages ? t('row.images', { count }) : t('row.files', { count })
}

/**
 * The words of a task item, as the task was when it was made (D-98): who gave
 * it and its due date then; how long is left before it is due, no line under
 * it (05 R3); no one on it any more, and why (D-95).
 */
function taskWords(item: Notification, { t, now, timeZone }: TextSources): { title: string; content: string | null } {
    const task = item.task
    const title = task?.title ?? ''
    const name = actorName(item, t)
    switch (item.type) {
        case 'task_assigned':
            return {
                title: t('row.taskAssigned', { name, title }),
                content: task?.dueAt
                    ? t('row.taskDue', { due: dueDate(new Date(task.dueAt), now, timeZone) })
                    : t('row.taskNoDue')
            }
        case 'task_reminder':
            return {
                title: t(task?.reminder === '2h' ? 'row.taskReminder2h' : 'row.taskReminder24h', { title }),
                content: null
            }
        default:
            return {
                title: t('row.taskUnassigned', { title }),
                content: t(task?.unassignedBy === 'left_server' ? 'row.taskLeftServer' : 'row.taskWithdrew', { name })
            }
    }
}

/** Sentences in a row: each but the last ends with a stop, unless it ends its own ("…!"). */
export function sentences(...parts: (string | null)[]): string {
    return parts
        .filter((part): part is string => !!part)
        .map((part, index, all) => (index < all.length - 1 && !/[.!?…]$/.test(part) ? `${part}.` : part))
        .join(' ')
}

/**
 * The words of a server item, as it was when it was made (06 › Chữ của mục):
 * who handed one the server; a timeout, until when, and why; a kick or a ban,
 * why, and what follows, as the dialog of 11 S-MOD-02 says it.
 */
function serverWords(item: Notification, { t, now, timeZone }: TextSources): { title: string; content: string | null } {
    const server = item.server
    const name = server?.name ?? ''
    if (item.type === 'owner_transferred')
        return { title: t('row.ownerTransferred', { name: actorName(item, t), server: name }), content: null }
    const reason = server?.reason ? t('row.reason', { reason: server.reason }) : null
    switch (server?.action) {
        case 'timeout': {
            const content = sentences(t('row.timedOutNote'), reason)
            // The API always says when a timeout ends; without it, the title alone.
            if (!server.timeoutUntil) return { title: t('row.timedOutNoEnd', { server: name }), content }
            const until = timeoutEnd(new Date(server.timeoutUntil), new Date(item.createdAt), now, timeZone)
            return { title: t('row.timedOut', { server: name, until }), content }
        }
        case 'ban':
            return { title: t('row.banned', { server: name }), content: sentences(reason, t('row.bannedNote')) }
        case 'kick':
        default:
            return { title: t('row.kicked', { server: name }), content: sentences(reason, t('row.kickedNote')) }
    }
}

/**
 * The words of a friend item (06 › Nội dung chữ, D-110, D-111): who wants to
 * be friends and their note; who accepted mine; or, accepted here, that we
 * are friends now (D-248). The username under it.
 */
function friendWords(item: Notification, t: TFunction<'notifications'>, accepted: boolean): NotificationText {
    const name = actorName(item, t)
    const title = accepted
        ? t('row.friendsNow', { name })
        : item.type === 'friend_accepted'
          ? t('row.friendAccepted', { name })
          : t('row.friendRequest', { name })
    return {
        title,
        content: !accepted && item.note ? t('row.note', { note: item.note }) : null,
        source: item.actor?.username ?? null,
        place: null
    }
}

/**
 * The words of a missed call (06 › Nội dung chữ): from whom, and whether it
 * was a voice or a video call, kept as the item was made (D-255 3). No
 * "Gọi lại" here: it is the DM's call message's (06).
 */
function callWords(item: Notification, t: TFunction<'notifications'>): NotificationText {
    return {
        title: t('row.missedCall', { name: actorName(item, t) }),
        content: t(item.call?.video ? 'row.videoCall' : 'row.voiceCall'),
        source: null,
        place: null
    }
}

/**
 * The words of a report item (06 › Nội dung chữ): reports waiting in a
 * server, under it the server; mine reviewed, about whose message or
 * profile, as named when reported, under it the channel and server (a
 * profile: the server). Never what was done, nor by whom (R6).
 */
function reportWords(item: Notification, { t, places }: TextSources): NotificationText {
    const server = item.server?.name ?? ''
    if (item.type === 'reports_pending')
        return { title: t('row.reportsPending', { server }), content: null, source: server || null, place: null }
    const name = item.report?.personName ?? t('row.deletedAccount')
    const profile = item.report?.target === 'profile'
    const place = !profile && item.serverId && item.channelId ? places.placeOf(item.serverId, item.channelId) : null
    return {
        title: t(profile ? 'row.reportReviewedProfile' : 'row.reportReviewedMessage', { name }),
        content: null,
        source: place
            ? t(place.icon ? 'row.roomSource' : 'row.source', { channel: place.channelName, server: place.serverName })
            : server || null,
        place: place ?? null
    }
}

/**
 * A mention's browser notification (06 S-NOTI-02 › `samples`): "Lan nhắc tới
 * bạn trong #hoi-dap" (a room's chat by its name, no "#"; a wide mention
 * says what it reached, as its row does), the message's words. Without the
 * place while the servers load; null for a channel one no longer views, as
 * the inbox hides its items.
 */
export function mentionNoticeText(item: Notification, sources: TextSources): { title: string; body: string } | null {
    const { t, places } = sources
    const place = item.serverId && item.channelId ? places.placeOf(item.serverId, item.channelId) : undefined
    if (place === null) return null
    const name = actorName(item, t)
    const whom = reached(item, sources.words)
    const where = place ? (place.icon ? place.channelName : `#${place.channelName}`) : null
    const title = where
        ? whom
            ? t('notice.mentionWide', { name, whom, place: where })
            : t('notice.mention', { name, place: where })
        : whom
          ? t('row.mentionWide', { name, whom })
          : t('row.mention', { name })
    return { title, body: contentOf(item, sources) ?? '' }
}

/**
 * The words of an item (06 › Nội dung chữ): a mention, a reply, a task item,
 * a server item, a friend item, a missed call, a report item; `accepted`, a request accepted in this
 * opening of the inbox (D-248).
 */
export function notificationText(item: Notification, sources: TextSources, accepted = false): NotificationText {
    const { t, places } = sources
    if (isFriendItem(item)) return friendWords(item, t, accepted)
    if (isCallItem(item)) return callWords(item, t)
    if (isReportItem(item)) return reportWords(item, sources)
    if (isServerItem(item))
        return {
            ...serverWords(item, sources),
            source: isRemoval(item) ? null : (item.server?.name ?? null),
            place: null
        }
    const name = actorName(item, t)
    const whom = item.type === 'mention' ? reached(item, sources.words) : null
    const { title, content } = isTaskItem(item)
        ? taskWords(item, sources)
        : {
              title:
                  item.type === 'reply'
                      ? t('row.reply', { name })
                      : whom
                        ? t('row.mentionWide', { name, whom })
                        : t('row.mention', { name }),
              content: contentOf(item, sources)
          }
    const place = item.serverId && item.channelId ? places.placeOf(item.serverId, item.channelId) : null
    return {
        title,
        content,
        source: place
            ? t(place.icon ? 'row.roomSource' : 'row.source', {
                  channel: place.channelName,
                  server: place.serverName
              })
            : null,
        place: place ?? null
    }
}
