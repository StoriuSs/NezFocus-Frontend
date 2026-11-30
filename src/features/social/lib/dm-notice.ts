import type { TFunction } from 'i18next'
import '@/i18n/social'
import { nameOf } from './friends-list'
import type { Dm, DmLastMessage } from '../types'

/**
 * How recent a DM's last message is to be news: an older one coming into
 * the list is one read again (the list read after a reload, a reconnection,
 * a deletion), not a message just sent.
 */
export const DM_NEWS_MS = 30_000

/** A DM whose last message is news, and that message. */
export interface DmNews {
    dm: Dm
    last: DmLastMessage
}

/**
 * The DMs whose last message is news to tell (REQ-NOTIF-04 › Tin nhắn
 * riêng): a regular message of the other one, not told yet (`told`), sent
 * within `DM_NEWS_MS` of `now` (the server's clock). The list carries each
 * message as it comes: a DM held takes it from `message.created`, a DM new
 * to the list (the first message of someone new, or one closed shown again)
 * comes with the list read again for it.
 */
export function dmNews(dms: readonly Dm[], told: ReadonlySet<string>, me: string | undefined, now: number): DmNews[] {
    return dms.flatMap((dm) => {
        const last = dm.lastMessage
        if (!last || last.type !== 'regular' || told.has(last.id)) return []
        if (last.authorId === null || last.authorId === me) return []
        return now - Date.parse(last.createdAt) <= DM_NEWS_MS ? [{ dm, last }] : []
    })
}

/**
 * A DM message's browser notification (06 S-NOTI-02 › `samples`): the
 * other one's name; the message on one line, mentions by name (`plain`);
 * files alone "Đã gửi một ảnh" / "Đã gửi 3 tệp", as the inbox says them.
 */
export function dmNoticeText(
    { dm, last }: DmNews,
    t: TFunction<'social'>,
    plain: (last: DmLastMessage) => string
): { title: string; body: string } {
    const title = nameOf(dm.user) ?? t('notice.deleted')
    const said = plain(last).replace(/\s+/g, ' ').trim()
    if (said) return { title, body: said }
    const { count, images } = last.files
    if (count === 0) return { title, body: '' }
    if (count === 1) return { title, body: t(images === 1 ? 'notice.image' : 'notice.file') }
    return { title, body: images === count ? t('notice.images', { count }) : t('notice.files', { count }) }
}
