import { matchPath } from 'react-router-dom'
import type { AppLink, MentionChannel } from '@/features/messaging'
import type { Server, ServerChannel } from '../types'
import { channelPath, isId, SERVERS_PATHS } from './paths'

/** What a link needs of a server: its name, and the channels they see. */
export type LinkedServer = Pick<Server, 'id' | 'name'> & {
    channels: Pick<ServerChannel, 'id' | 'name' | 'type' | 'isStudyRoom'>[]
}

/**
 * What links read of the servers one is in, as text: the same text while
 * their names and channels stay the same, so the page can keep `readLink`
 * (and the chat's rows) unchanged when anything else about a server changes.
 */
export const linkedServers = (servers: LinkedServer[]): string =>
    JSON.stringify(
        servers.map(({ id, name, channels }) => ({
            id,
            name,
            channels: channels.map((channel) => ({
                id: channel.id,
                name: channel.name,
                type: channel.type,
                isStudyRoom: channel.isStudyRoom
            }))
        }))
    )

/**
 * A link in a message, as the chat shows it (REQ-MSG-05, D-48, D-117):
 * - a message of a text channel they see: a chip "#channel › Message", with
 *   the server's name when it is another server than the one open; of a
 *   voice room's chat, the room's name with no "#" (S-ROOM-08);
 * - a message they cannot see (a channel not theirs, a server they are not
 *   in): "Can't view", with no name, so nothing private shows;
 * - a channel or a room they see: a chip "#channel" (a room with its icon),
 *   the server named when another; one they cannot see: "Can't view";
 * - an invite: the link, with a card under the message (InviteEmbed);
 * - any other page of the app: opened in the app;
 * - null: another site, opened in a new tab.
 */
export function readAppLink(
    href: string,
    { origin, servers, serverId }: { origin: string; servers: LinkedServer[]; serverId: string }
): AppLink | null {
    let url: URL
    try {
        url = new URL(href)
    } catch {
        return null
    }
    // `//host/…` is another site to the router, whatever the origin says: not a page of the app.
    if (url.origin !== origin || url.pathname.startsWith('//')) return null

    const to = `${url.pathname}${url.search}${url.hash}`
    const invite = matchPath(SERVERS_PATHS.invite, url.pathname)
    if (invite) return { kind: 'invite', to, code: invite.params.code!, channel: url.searchParams.get('channel') }
    const place = matchPath('/channels/:serverId/:channelId', url.pathname)
    if (place) {
        const server = servers.find((candidate) => candidate.id === place.params.serverId)
        const channel = server?.channels.find((candidate) => candidate.id === place.params.channelId)
        if (!server || !channel) return { kind: 'hidden', of: 'channel' }
        return {
            kind: 'channel',
            to: url.pathname,
            ...(server.id === serverId ? {} : { server: server.name }),
            channel: channel.name,
            ...(channel.type === 'voice' ? { room: channel.isStudyRoom ? 'study' : 'voice' } : {})
        }
    }
    const match = matchPath(SERVERS_PATHS.message, url.pathname)
    if (!match) return { kind: 'page', to }

    const server = servers.find((candidate) => candidate.id === match.params.serverId)
    const channel = server?.channels.find((candidate) => candidate.id === match.params.channelId)
    if (!server || !channel || !isId(match.params.messageId)) return { kind: 'hidden' }
    return {
        kind: 'message',
        to: url.pathname,
        ...(server.id === serverId ? {} : { server: server.name }),
        channel: channel.name,
        ...(channel.type === 'voice' ? { room: true } : {})
    }
}

/**
 * A <#id> token in a message (REQ-MSG-03, C-10): a channel of a server one is
 * in and sees, as a chip "#name" leading to it, the server named when it is
 * another one than the one open; any other id says nothing of what it is.
 */
export function readChannelMention(
    channelId: string,
    { servers, serverId }: { servers: LinkedServer[]; serverId: string }
): MentionChannel {
    for (const server of servers) {
        const channel = server.channels.find((candidate) => candidate.id === channelId)
        if (!channel) continue
        return {
            kind: 'channel',
            to: channelPath(server.id, channel.id),
            name: channel.name,
            ...(server.id === serverId ? {} : { server: server.name })
        }
    }
    return { kind: 'hidden' }
}
