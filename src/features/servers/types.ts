import type { ApiModel } from '@/lib/api-types'

/**
 * A server as the signed-in person sees it (GET /servers, D-115): the channels
 * they may see, each with what they may do there, worked out by the backend
 * (D-145). Permission bits come as decimal strings: read them with `can`.
 */
export type Server = ApiModel<'ServerResponseDto'>

/** Only channels they can see; group them by `categoryId` (null: above the first category). */
export type ServerChannel = ApiModel<'ServerChannelResponseDto'>

export type ServerCategory = ApiModel<'ServerCategoryResponseDto'>

export type CreateServerRequest = ApiModel<'CreateServerRequestDto'>

export type ServerTemplate = CreateServerRequest['template']

/** A role of the server but @everyone, highest first (the private-channel picker). */
export type ServerRole = ApiModel<'ServerRoleResponseDto'>

export type CreateChannelRequest = ApiModel<'CreateChannelRequestDto'>

export type UpdateChannelRequest = ApiModel<'UpdateChannelRequestDto'>

export type UpdateServerRequest = ApiModel<'UpdateServerRequestDto'>

/** One drop in the channel list (D-149): right after `afterId`, first when null. */
export type LayoutMove =
    | { kind: 'channel'; id: string; categoryId: string | null; afterId: string | null }
    | { kind: 'category'; id: string; afterId: string | null }

/** A link to send (S-SRV-02); the link is /invite/{code}. */
export type Invite = ApiModel<'InviteResponseDto'>

/** Lifetime (seconds, null: never) and uses (null: no limit) of a new link. */
export type InviteSettings = ApiModel<'CreateInviteRequestDto'>

/** A row of the invites page (S-SET-04), with who made it. */
export type InviteListItem = ApiModel<'InviteListItemResponseDto'>

/** The invite page (S-SRV-03): the server, who invites, and the `?channel=` target someone joining sees. */
export type InvitePreview = ApiModel<'InvitePreviewResponseDto'>

/** A role on the Roles page (S-SET-02), @everyone included, with how many hold it. */
export type Role = ApiModel<'RoleResponseDto'>

/** A role one may mention after @, with how many hold it (D-171). */
export type MentionableRole = ApiModel<'MentionableRoleResponseDto'>

/** A member as the server's lists show them (D-152). */
export type ServerMember = ApiModel<'MemberResponseDto'>

/** One page of members, with how many match in all. */
export type MemberPage = ApiModel<'MemberPageResponseDto'>

/** What "Edit role" changes; bits as a decimal string. */
export type UpdateRoleRequest = ApiModel<'UpdateRoleRequestDto'>

/** A row of the ban list (S-SET-04 `bans`); names are null once an account is deleted. */
export type BanItem = ApiModel<'BanResponseDto'>

/** One page of bans, newest first. */
export type BanPage = ApiModel<'BanPageResponseDto'>

/**
 * Someone in a voice room as everyone who may view it sees them (D-205): who,
 * since when, and their icons (mic and camera self-reported, D-206).
 */
export type RoomPerson = ApiModel<'RoomPersonResponseDto'>

/** What a report is about: a message, or a member's profile in a server. */
export type ReportAbout = { messageId: string } | { serverId: string; userId: string }

/** A report sent (REQ-SAFE-01, 11 S-MOD-05): a message, or a member's profile in a server. */
export type CreateReportRequest = ApiModel<'CreateReportRequestDto'>

/** Why someone reports: a message's six reasons, a profile's four (R15, R16). */
export type ReportReason = CreateReportRequest['reason']

/** One thing reported, as the Reports page shows it (04 S-SET-08, C-51): a copy, its reports, where it stands now. */
export type ReportTarget = ApiModel<'ReportTargetResponseDto'>

/** One person's report on a target: why, when, and what they wrote; never who (SAFE-01). */
export type Report = ApiModel<'ReportResponseDto'>

/** What was done to a target, in order: a deletion first, then what was done to the person. */
export type ReportAction = ApiModel<'ReportActionRequestDto'>

/** Who handled a target, when, from where, and what they did. */
export type ReportResolution = ApiModel<'ReportResolutionResponseDto'>

/** A page of targets: the open ones 20 at a time, the handled ones by page with their total. */
export type ReportTargetPage = ApiModel<'ReportTargetPageResponseDto'>

/** How many targets one sees waiting, for each server where there are some (R3). */
export type ReportCount = ApiModel<'ReportCountResponseDto'>
