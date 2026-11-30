import type { TFunction } from 'i18next'
import '@/i18n/study'
import { accountTimeZone, timeIn } from '@/lib/time-zones'
import { studiedText } from './durations'
import { phaseMinutes, roundOf } from './phases'
import type { AnySession } from '../types'

/**
 * Where the session one is in is, as its browser notifications name it and
 * a click opens it: a room's name and page; `name` null for one's Solo
 * ("Học một mình", its page).
 */
export interface SessionPlace {
    name: string | null
    path: string
}

/** A browser notification's words. */
export interface NoticeWords {
    title: string
    body: string
}

const placeName = (t: TFunction<'study'>, place: SessionPlace): string => place.name ?? t('notice.solo')

/**
 * A new phase began (06 S-NOTI-02 › Mẫu câu thông báo của trình duyệt):
 * "{điều vừa hết} — {điều tiếp theo}", the minutes from the session's cycle;
 * under it the place and the round, the one just done before a break, the
 * one beginning before focus ("Phòng học im lặng · Vòng 2").
 */
export function phaseNoticeWords(t: TFunction<'study'>, session: AnySession, place: SessionPlace): NoticeWords {
    const time = studiedText(t, phaseMinutes(session) * 60)
    const title =
        session.phase === 'focus'
            ? t('notice.toFocus', { time })
            : t(session.phase === 'long_break' ? 'notice.toLongBreak' : 'notice.toShortBreak', { time })
    return { title, body: t('notice.round', { place: placeName(t, place), round: roundOf(session) }) }
}

/** A Solo's break ended into its wait for Học tiếp (REQ-STUDY-05): until when, at one's own zone's time. */
export function waitingNoticeWords(t: TFunction<'study'>, waitingUntil: string): NoticeWords {
    return {
        title: t('notice.soloWaiting'),
        body: t('notice.waiting', { time: timeIn(accountTimeZone(), new Date(waitingUntil)) })
    }
}

/** A room's session ended (07 C-18 `ended`): one's own minutes in it, the room's name. */
export function endedNoticeWords(t: TFunction<'study'>, seconds: number, place: SessionPlace): NoticeWords {
    return { title: t('notice.ended', { time: studiedText(t, seconds) }), body: placeName(t, place) }
}
