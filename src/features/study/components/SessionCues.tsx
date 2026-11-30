import { useTranslation } from 'react-i18next'
import { useTitleClock } from '@/hooks/useDocumentTitle'
import { usePhaseNotice } from '../hooks/usePhaseNotice'
import { usePhaseSound } from '../hooks/usePhaseSound'
import { useSessionClock } from '../hooks/useSessionClock'
import { useStreakToast } from '../hooks/useStreakToast'
import type { SessionPlace } from '../lib/phase-notice'
import { tabText } from '../lib/phase-words'
import type { AnySession } from '../types'

/**
 * What the session one is in does outside the room's page, on every page
 * (REQ-STUDY-06, STUDY-07, 07 S-ROOM-05): the tab's title counts it down
 * ("(2) 18:42 · Tập trung · NezFocus"; paused, the number still), the phase
 * sound plays as a phase begins (D-140), and the streak toast says when
 * today reaches 15 minutes (D-232), and the browser's notification says the
 * phase to a person away from the tab (NOTIF-04, `place` its words and
 * where its click goes). Draws nothing; mounted by the shell
 * while the room it is in has a session, or one's Solo runs (`shared`: one
 * tab of the person's plays its sound, 08 S-STUDY-02), so only it
 * re-renders each second.
 */
export default function SessionCues({
    session,
    shared = false,
    place
}: {
    session: AnySession
    shared?: boolean
    place?: SessionPlace
}) {
    const { t } = useTranslation()
    const now = useSessionClock(session)
    useTitleClock(tabText(t, session, now))
    usePhaseSound(session, { shared })
    usePhaseNotice(session, place)
    useStreakToast(session, now)
    return null
}
