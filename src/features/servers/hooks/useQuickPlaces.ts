import { useMemo } from 'react'
import { isGone, nameOf, useDmList, dmPath, type Dm } from '@/features/social'
import { useServers } from '../api/useServers'
import { channelPath } from '../lib/paths'
import type { QuickPlace } from '../lib/quick-places'
import type { Server, ServerChannel } from '../types'

/** A place of the quick switcher, with where it goes and what its row draws. */
export interface SwitchPlace extends QuickPlace {
    to: string
    server?: Server
    channel?: ServerChannel
    dm?: Dm
}

const allDms = (dms: Dm[]) => dms

/**
 * Every place the quick switcher searches (K2): the servers one is in,
 * their text channels and rooms one sees (the server list holds no other,
 * D-115), one's DMs but those with a deleted account. Read from the caches
 * the app keeps live; undefined until the server list is.
 */
export function useQuickPlaces(): SwitchPlace[] | undefined {
    const servers = useServers().data
    const dms = useDmList(allDms).data
    return useMemo(() => {
        if (!servers) return undefined
        const places: SwitchPlace[] = []
        for (const server of servers) {
            places.push({
                key: `s:${server.id}`,
                kind: 'server',
                id: server.id,
                name: server.name,
                to: channelPath(server.id),
                server
            })
            for (const channel of server.channels) {
                places.push({
                    key: `c:${channel.id}`,
                    kind: channel.type === 'voice' ? 'room' : 'channel',
                    id: channel.id,
                    name: channel.name,
                    serverName: server.name,
                    to: channelPath(server.id, channel.id),
                    server,
                    channel
                })
            }
        }
        for (const dm of dms ?? []) {
            if (isGone(dm.user)) continue
            places.push({
                key: `d:${dm.id}`,
                kind: 'dm',
                id: dm.id,
                name: nameOf(dm.user) ?? '',
                username: dm.user.username,
                to: dmPath(dm.id),
                dm
            })
        }
        return places
    }, [servers, dms])
}
