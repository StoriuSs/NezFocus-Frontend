import { Suspense, useEffect } from 'react'
import { closePip } from '@/hooks/usePipWindow'
import { useSoloSession } from '../../api/useSoloSession'
import PipFace from './PipFace'

/**
 * The floating window of one's Solo (C-33, 08 Q12), mounted by the AppShell
 * while it shows the Solo: closed as the Solo is over (stopped, expired, or
 * a room's session ended it), here or in another tab (D-260).
 */
export default function SoloPip() {
    const read = useSoloSession().data
    const session = read?.session ?? null
    const over = read !== undefined && (!session || session.status === 'ended')
    useEffect(() => {
        if (over) closePip('solo')
    }, [over])
    if (!session || over) return null
    return (
        <Suspense fallback={null}>
            <PipFace session={session} />
        </Suspense>
    )
}
