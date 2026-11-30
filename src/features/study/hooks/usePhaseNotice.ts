import { useEffect, useEffectEvent, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import '@/i18n/study'
import { onRealtimeEvent } from '@/features/realtime'
import { settingsCache, useProfile } from '@/features/users'
import { showNotice } from '@/lib/browser-notices'
import { serverNow } from '@/lib/server-clock'
import { endedNoticeWords, phaseNoticeWords, waitingNoticeWords, type SessionPlace } from '../lib/phase-notice'
import type { AnySession, SessionNews } from '../types'
import { PHASE_SOUND_GRACE_MS } from './usePhaseSound'

/** The session as last seen: what changed, and when a running phase was to end. */
interface Heard {
    id: string
    index: number
    status: AnySession['status']
    endsAt: string | null
}

/**
 * The browser's notification of the session one is in (REQ-NOTIF-04, 06
 * S-NOTI-02 › Mẫu câu, D-263), when the account has the browser's
 * notifications and "Chuyển pha" on and no NezFocus tab is in sight
 * (`showNotice`): as a phase begins, by itself or skipped; as a Solo's break
 * ends into its wait; as a room's session ends, with one's own minutes. As
 * the phase sound, none for what was found on mounting, nor for what
 * happened more than a few seconds ago on the server's clock (a tab asleep,
 * back online: no catch-up), nor as Học tiếp begins focus (one's own
 * click). Each the session's `tag`: the next replaces the one before. One
 * tab of the browser shows each (`showNotice`'s lock), a Solo being in
 * every tab. A click opens `place`.
 */
export function usePhaseNotice(session: AnySession, place: SessionPlace | undefined): void {
    const { t } = useTranslation('study')
    const navigate = useNavigate()
    const settings = useQuery(settingsCache).data
    const on = settings?.browserNotifications === true && settings.notifyPhaseChanges
    const me = useProfile().data?.id
    const waitingUntil = 'waitingUntil' in session ? session.waitingUntil : null
    const heard = useRef<Heard>({
        id: session.id,
        index: session.phaseIndex,
        status: session.status,
        endsAt: session.phaseEndsAt
    })
    const { id, phaseIndex, status, phaseEndsAt } = session

    const show = useEffectEvent((key: string, words: { title: string; body: string }) => {
        if (!on || !place) return
        void showNotice({
            id: `session-${id}-${key}`,
            tag: `session-${id}`,
            ...words,
            renotify: true,
            onClick: () => void navigate(place.path)
        })
    })
    const changed = useEffectEvent((before: Heard) => {
        const late = (at: number) => serverNow() - at > PHASE_SOUND_GRACE_MS
        if (before.index !== phaseIndex) {
            if (before.status === 'waiting' || late(Date.parse(session.phaseStartedAt)) || !place) return
            show(String(phaseIndex), phaseNoticeWords(t, session, place))
        } else if (status === 'waiting' && before.status === 'running' && waitingUntil) {
            // The break ended when it was due: its end as the running break had it.
            if (!before.endsAt || late(Date.parse(before.endsAt))) return
            show(`${phaseIndex}-waiting`, waitingNoticeWords(t, waitingUntil))
        }
    })
    useEffect(() => {
        const before = heard.current
        heard.current = { id, index: phaseIndex, status, endsAt: phaseEndsAt }
        if (before.id === id) changed(before)
    }, [id, phaseIndex, status, phaseEndsAt])

    const ended = useEffectEvent((data: unknown) => {
        const news = data as SessionNews
        if (news.id !== id || !news.endedAt || !place?.name) return
        if (serverNow() - Date.parse(news.endedAt) > PHASE_SOUND_GRACE_MS) return
        const seconds = news.summaries?.find((summary) => summary.userId === me)?.seconds ?? 0
        show('ended', endedNoticeWords(t, seconds, place))
    })
    useEffect(() => onRealtimeEvent('focus_session.ended', ended), [])
}
