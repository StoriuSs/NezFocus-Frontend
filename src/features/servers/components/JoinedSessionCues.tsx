import { Suspense, useMemo } from 'react'
import { SessionCues } from '@/features/study'
import { useVoiceStore } from '@/features/voice'
import { useServers } from '../api/useServers'
import { useJoinedSession } from '../hooks/useJoinedSession'
import { channelPath } from '../lib/paths'

/**
 * The tab's title, the phase sound, the streak toast and the browser's
 * notifications of the study session in the room this tab is in
 * (REQ-STUDY-06, STUDY-07, NOTIF-04, 07 S-ROOM-05), on every page, its own
 * included, the room's name and page for the notifications;
 * nothing while joining, in a room with no session, or in none.
 */
export function JoinedSessionCues() {
    const session = useJoinedSession()
    const call = useVoiceStore((state) => state.call)
    const name = useServers()
        .data?.find((server) => server.id === call?.serverId)
        ?.channels.find((channel) => channel.id === call?.channelId)?.name
    const place = useMemo(
        () => (call && name !== undefined ? { name, path: channelPath(call.serverId, call.channelId) } : undefined),
        [call, name]
    )
    if (!session) return null
    return (
        <Suspense fallback={null}>
            <SessionCues session={session} place={place} />
        </Suspense>
    )
}
