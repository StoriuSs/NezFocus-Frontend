import type { MemberQuery, PageSize } from './roles.api'

/** Query keys of the servers feature. */
export const serverKeys = {
    all: ['servers'] as const,
    list: () => [...serverKeys.all, 'list'] as const,
    /** The links of one server (S-SET-04). */
    invites: (serverId: string) => [...serverKeys.all, 'invites', serverId] as const,
    /** One invite (S-SRV-03), with the channel its link names: the invite page and "Join with an invite code". */
    invite: (code: string, channel: string | null) => [...serverKeys.all, 'invite', code, channel] as const,
    /** The Roles page of one server (S-SET-02). */
    roles: (serverId: string) => [...serverKeys.all, 'roles', serverId] as const,
    /** The roles anyone in the server may mention after @ (D-171): read again when a role changes. */
    mentionableRoles: (serverId: string) => [...serverKeys.roles(serverId), 'mentionable'] as const,
    /** Members of one server, any search (D-152). */
    members: (serverId: string) => [...serverKeys.all, 'members', serverId] as const,
    /** One member, for the profile popover (D-252): read again with the lists after a change of roles or a moderation. */
    member: (serverId: string, userId: string) => [...serverKeys.members(serverId), 'one', userId] as const,
    /** One page of one search. */
    memberPage: (serverId: string, query: MemberQuery) => [...serverKeys.members(serverId), query] as const,
    /** The member panel of one server (D-175): its two groups. */
    memberPanels: (serverId: string) => [...serverKeys.members(serverId), 'panel'] as const,
    memberPanel: (serverId: string, group: 'online' | 'offline') =>
        [...serverKeys.memberPanels(serverId), group] as const,
    /** Those who view one channel, for what was typed: whom a task there may be given to (C-25 `multi`, D-192). */
    channelViewers: (serverId: string, channelId: string, query: string) =>
        [...serverKeys.members(serverId), 'channel', channelId, query] as const,
    /** The people suggested after @ for what was typed (C-12 › MentionSuggest). */
    mentionMembers: (serverId: string, query: string) => [...serverKeys.members(serverId), 'mention', query] as const,
    /** The ban list of one server, any page (S-SET-04). */
    bans: (serverId: string) => [...serverKeys.all, 'bans', serverId] as const,
    banPage: (serverId: string, page: number, limit: PageSize) => [...serverKeys.bans(serverId), page, limit] as const,
    /** Whether anyone would see a report on a message or a profile (11 S-MOD-05 `no-recipient`). */
    reportRecipients: (about: { messageId: string } | { serverId: string; userId: string }) =>
        [...serverKeys.all, 'report-recipients', about] as const,
    /** The Reports page of one server (S-SET-08), both tabs: read again on `report.changed`. */
    reports: (serverId: string) => [...serverKeys.all, 'reports', serverId] as const,
    openReports: (serverId: string) => [...serverKeys.reports(serverId), 'open'] as const,
    resolvedReports: (serverId: string, page: number, limit: PageSize) =>
        [...serverKeys.reports(serverId), 'resolved', page, limit] as const,
    /** How many targets one sees waiting, per server (R3): the chip, the Badges. */
    reportCounts: () => [...serverKeys.all, 'report-counts'] as const,
    /** A mutation key: this tab deleting the server, which says so itself (liveServers says nothing then). */
    deleting: (serverId: string) => [...serverKeys.all, 'deleting', serverId] as const
}
