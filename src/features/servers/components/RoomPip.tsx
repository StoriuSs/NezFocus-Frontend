import { Suspense, useEffect, useMemo } from 'react'
import { useFriendIds } from '@/features/social'
import { PipFace } from '@/features/study'
import { useProfile } from '@/features/users'
import { PipDevices, useOrderedPeople, useVoiceStore } from '@/features/voice'
import { closePip } from '@/hooks/usePipWindow'
import { useServers } from '../api/useServers'
import { voiceRoomOf } from '../lib/voice-room'

/**
 * The floating window of the room this tab is in (C-33, S-ROOM-09, D-58),
 * mounted by the AppShell while it shows the room: its session, the others
 * in their seats' order (the Host, then one's friends, D-254), how many,
 * and Mic and Camera. Joining another room, the window follows it (D-260);
 * closed as the room is left or its session ends.
 */
export default function RoomPip() {
    const call = useVoiceStore((state) => state.call)
    const servers = useServers().data
    const friends = useFriendIds()
    const me = useProfile().data?.id
    const server = servers?.find((one) => one.id === call?.serverId)
    const channel = server?.channels.find((one) => one.id === call?.channelId)
    const room = server && channel ? voiceRoomOf(server, channel, friends) : undefined
    const session = room?.session ?? null
    const ordered = useOrderedPeople(room?.people ?? [], me, session?.hostId, room?.friends ?? null)
    const over = !call || (servers !== undefined && !session)
    useEffect(() => {
        if (over) closePip('room')
    }, [over])
    const others = useMemo(
        () => ordered.filter((person) => person.user.id !== me).map((person) => person.user),
        [ordered, me]
    )
    if (over || !room || !session || !me) return null
    return (
        <Suspense fallback={null}>
            <PipFace
                session={session}
                room={{
                    channelId: room.channelId,
                    name: room.name,
                    me,
                    others,
                    controls: (
                        <PipDevices
                            room={{
                                canSpeak: room.canSpeak,
                                canVideo: room.canVideo,
                                modMuted: room.people.some((one) => one.user.id === me && one.modMuted)
                            }}
                        />
                    )
                }}
            />
        </Suspense>
    )
}
