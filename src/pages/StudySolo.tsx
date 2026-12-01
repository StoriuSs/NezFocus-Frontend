import { Suspense } from 'react'
import { Timer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PageLoader } from '@/components/PageLoader'
import { ShellPage } from '@/components/shell/ShellPage'
import { FriendsStudying, useStudyingRoom } from '@/features/servers'
import { PipButton, SoloStage, useSoloSession } from '@/features/study'
import { RoomControl } from '@/features/voice'
import { PHASE_ROOM } from '@/lib/phase-colors'

/**
 * The Solo page, `/study/solo` (08 S-STUDY-02): a Header like a room's
 * (`timer` and "Học một mình"; while a Solo runs, waits or is paused, [⧉]
 * the floating window, C-33), the stage of one's Solo, its ground the phase's while it runs or is
 * paused (`phase-*-room`, crossfading as the phase changes), `bg` otherwise.
 * Opened with no Solo it is its start (`idle`); in a room's session, why no
 * Solo starts (REQ-STUDY-05). Under the ring, the friends studying now (the
 * servers feature's, handed in as the round controls are, D-254).
 */
export default function StudySolo() {
    const { t } = useTranslation()
    const session = useSoloSession().data?.session ?? null
    // A room's session, in this tab or another (D-236): no Solo starts.
    const studying = useStudyingRoom()
    const ground = session && session.status !== 'waiting' ? PHASE_ROOM[session.phase] : null
    return (
        <ShellPage
            title={t('shell.study.solo')}
            icon={Timer}
            bodyClassName='flex flex-col'
            actions={session && session.status !== 'ended' ? <PipButton kind='solo' side='bottom' /> : undefined}
            className={
                ground
                    ? `${ground} transition-colors duration-long ease-in-out motion-reduce:duration-short`
                    : undefined
            }
        >
            <Suspense fallback={<PageLoader className='min-h-0 flex-1' />}>
                <SoloStage Control={RoomControl} inRoom={studying?.name ?? null} friends={<FriendsStudying />} />
            </Suspense>
        </ShellPage>
    )
}
