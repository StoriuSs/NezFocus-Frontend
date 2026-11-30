import { useEffect, useEffectEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import '@/i18n/notifications'
import { useMentionWords } from '@/features/messaging'
import { onRealtimeEvent } from '@/features/realtime'
import { settingsCache } from '@/features/users'
import { showNotice } from '@/lib/browser-notices'
import { useMarkNotificationsRead } from '../api/useInbox'
import { mentionNoticeText } from '../lib/notification-text'
import type { InboxPlaces, NotificationCreated } from '../types'

/**
 * The browser's notification of each mention (REQ-NOTIF-04, 06 S-NOTI-02,
 * D-263): an inbox item of type `mention` only, as the inbox makes them
 * (a reply is not one; a DM is not a mention). Shown when the account has
 * "Được nhắc tới" on and no NezFocus tab is in sight (`showNotice`); a click
 * opens the message, lit up (D-48), and marks the item read, as clicking its
 * row does. Mounted by the AppShell, lazy, while the account has the
 * browser's notifications on; `places`: the servers feature's names and
 * paths (D-197).
 */
export default function MentionNotices({ places }: { places: InboxPlaces }) {
    const { t } = useTranslation('notifications')
    const words = useMentionWords()
    const navigate = useNavigate()
    const { mutate: markRead } = useMarkNotificationsRead()
    const settings = useQuery(settingsCache).data
    const on = settings?.browserNotifications === true && settings.notifyMentions

    const heard = useEffectEvent((data: unknown) => {
        const item = (data as NotificationCreated).notification
        if (!on || item.type !== 'mention') return
        const text = mentionNoticeText(item, { t, words, places, now: new Date() })
        if (!text) return
        const path =
            item.serverId && item.channelId && item.messageId
                ? places.messagePath(item.serverId, item.channelId, item.messageId)
                : null
        void showNotice({
            id: `notification-${item.id}`,
            tag: `notification-${item.id}`,
            ...text,
            onClick: () => {
                if (!item.readAt) markRead({ ids: [item.id] })
                if (path) void navigate(path)
            }
        })
    })
    useEffect(() => onRealtimeEvent('notification.created', heard), [])
    return null
}
