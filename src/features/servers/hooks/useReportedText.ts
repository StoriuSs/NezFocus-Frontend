import { plainMessage, useMentionWords } from '@/features/messaging'
import { useServers } from '../api/useServers'
import { linkedServers, readChannelMention, type LinkedServer } from '../lib/app-links'
import type { ReportTarget, Server } from '../types'

/**
 * The words of a reported message as copied (04 S-SET-08, C-51): mentions
 * by name, a channel by its name where one sees it; the card's copy and the
 * "Xóa tin nhắn?" question quote the same. Empty for a profile.
 */
export function useReportedText(target: ReportTarget, server: Pick<Server, 'id'>): string {
    const words = useMentionWords()
    const linked = linkedServers(useServers().data ?? [])
    if (!target.message) return ''
    const servers = JSON.parse(linked) as LinkedServer[]
    return plainMessage(
        target.message.content,
        {
            users: target.message.mentionUsers,
            roles: [],
            channel: (id) => readChannelMention(id, { servers, serverId: server.id })
        },
        words
    )
}
