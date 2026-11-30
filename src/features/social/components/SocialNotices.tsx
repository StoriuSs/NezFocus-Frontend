import { useCallback, useEffect, useEffectEvent, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import '@/i18n/social'
import { plainMessage, useMentionWords } from '@/features/messaging'
import { settingsCache, useProfile } from '@/features/users'
import { showNotice } from '@/lib/browser-notices'
import { serverNow } from '@/lib/server-clock'
import { useDmList } from '../api/useDms'
import { useMyCall } from '../api/useMyCall'
import { useBlockedIds } from '../api/useRelationships'
import { useStillRinging } from '../hooks/useStillRinging'
import { useConnectedChatLinks } from '../lib/chat-links'
import { dmNews, dmNoticeText } from '../lib/dm-notice'
import { nameOf } from '../lib/friends-list'
import { dmPath } from '../lib/paths'
import type { Call, Dm, DmLastMessage, MyCall } from '../types'

const allDms = (dms: Dm[]) => dms
const ringingToMe = (my: MyCall) => my.incoming
const NO_CALLS: Call[] = []

/**
 * The browser's notifications of social (REQ-NOTIF-04, 06 S-NOTI-02,
 * D-263), each kind when the account has it on and no NezFocus tab is in
 * sight (`showNotice`):
 * - "Tin nhắn riêng": each message the other one sends in a DM of mine, as
 *   my DM list takes it (`dmNews`: the list keeps a message only for a DM it
 *   holds, and reads itself again for a DM new to it, the first message of
 *   someone new); their name and the words; the next one
 *   of the same DM replaces it (`tag` by DM). A click opens the DM. Those in
 *   the list as it is first read are not news; someone I blocked: none, as
 *   their messages are hidden.
 * - "Cuộc gọi đến": each call ringing to me, "Bình đang gọi cho bạn", kept
 *   until it is answered, declined, cancelled or missed (45 seconds), as it
 *   leaves my calls ringing (`useStillRinging`, as the card: past its 45
 *   seconds even with no word). A click brings the tab forward, its card there.
 *
 * Mounted by the AppShell, lazy, while the account has the browser's
 * notifications on.
 */
export default function SocialNotices() {
    const { t } = useTranslation('social')
    const navigate = useNavigate()
    const words = useMentionWords()
    const links = useConnectedChatLinks()
    const settings = useQuery(settingsCache).data
    const allOn = settings?.browserNotifications === true
    const dmsOn = allOn && settings.notifyDirectMessages
    const callsOn = allOn && settings.notifyIncomingCalls
    const me = useProfile().data?.id
    const dms = useDmList(allDms).data
    const blocked = useBlockedIds()
    // As the card: a call gone past its 45 seconds with no word (the socket lost) rings no more.
    const incoming = useStillRinging(useMyCall(ringingToMe).data ?? NO_CALLS)

    const plain = useCallback(
        (last: DmLastMessage) =>
            plainMessage(last.content, { users: last.mentionUsers, roles: [], channel: links.channel }, words),
        [links.channel, words]
    )
    /** The last messages told (or found as the list was first read): each once. */
    const told = useRef<Set<string> | null>(null)
    const tell = useEffectEvent((list: readonly Dm[]) => {
        if (!told.current) {
            told.current = new Set(list.flatMap((dm) => (dm.lastMessage ? [dm.lastMessage.id] : [])))
            return
        }
        for (const news of dmNews(list, told.current, me, serverNow())) {
            told.current.add(news.last.id)
            if (!dmsOn || blocked.has(news.dm.user.id)) continue
            void showNotice({
                id: `message-${news.last.id}`,
                tag: `dm-${news.dm.id}`,
                ...dmNoticeText(news, t, plain),
                renotify: true,
                onClick: () => void navigate(dmPath(news.dm.id))
            })
        }
    })
    useEffect(() => {
        if (dms) tell(dms)
    }, [dms])

    /** The notice of each call ringing to me, by id: null while it is being shown (or the browser showed none). */
    const ringing = useRef(new Map<string, Notification | null>())
    const ring = useEffectEvent((call: Call) => {
        ringing.current.set(call.id, null)
        void showNotice({
            id: `call-${call.id}`,
            tag: `call-${call.id}`,
            title: t('notice.calling', { name: nameOf(call.user) ?? t('notice.deleted') }),
            body: t(call.video ? 'notice.videoCall' : 'notice.voiceCall'),
            stay: true
        }).then((shown) => {
            // Over while the browser was asked: closed at once. None shown (another tab's): kept as it was.
            if (!ringing.current.has(call.id)) shown?.close()
            else if (shown) ringing.current.set(call.id, shown)
        })
    })
    useEffect(() => {
        const now = new Set(incoming?.map((call) => call.id))
        for (const [id, shown] of ringing.current) {
            if (now.has(id)) continue
            shown?.close()
            ringing.current.delete(id)
        }
        if (!callsOn) return
        for (const call of incoming ?? []) if (!ringing.current.has(call.id)) ring(call)
    }, [incoming, callsOn])
    useEffect(() => {
        const held = ringing.current
        return () => {
            for (const shown of held.values()) shown?.close()
            held.clear()
        }
    }, [])
    return null
}
