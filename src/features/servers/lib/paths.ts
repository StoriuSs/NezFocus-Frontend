import type { SettingsSection } from './settings-sections'

/**
 * The servers feature's pages' paths, in one place (04 › URL, S-SRV-03):
 * the patterns `routes.tsx` declares. A link or a redirect builds its path
 * with the functions below, which follow these patterns.
 */
export const SERVERS_PATHS = {
    /** A server's channel; without one, the page opens the first text channel. */
    channel: '/channels/:serverId/:channelId?',
    /** A message of a channel (D-48): the channel opens at that message, lit up. */
    message: '/channels/:serverId/:channelId/:messageId',
    /** The server settings; without a section, the first one they see. */
    settings: '/servers/:serverId/settings/:section?',
    /**
     * A page of the server settings with an id after it: under `roles`, that
     * role's editor (S-SET-02 `edit-role`); any other section ignores the id.
     */
    roleEdit: '/servers/:serverId/settings/:section/:roleId',
    /** An invite link (S-SRV-03): a visitor's page in the AuthShell. */
    invite: '/invite/:code',
    /** The To-do page (S-TASK-04): one's tasks from every server, `?server=` one of them (D-197). */
    tasks: '/tasks'
} as const

/** Whether an id taken from a path can be one: ids are UUIDs (ARCHITECTURE 2.4), the API refuses anything else. */
export const isId = (id: string | undefined): id is string =>
    !!id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)

/** `/channels/{server}[/{channel}]`. */
export const channelPath = (serverId: string, channelId?: string) =>
    `/channels/${serverId}${channelId ? `/${channelId}` : ''}`

/** `/channels/{server}/{channel}/{message}`. */
export const messagePath = (serverId: string, channelId: string, messageId: string) =>
    `${channelPath(serverId, channelId)}/${messageId}`

/** The whole link to a message, to copy (S-CHAT-03 "Copy message link", REQ-MSG-05). */
export const messageLink = (serverId: string, channelId: string, messageId: string) =>
    new URL(messagePath(serverId, channelId, messageId), window.location.origin).toString()

/** `/servers/{id}/settings[/{section}]`. */
export const serverSettingsPath = (serverId: string, section?: SettingsSection) =>
    `/servers/${serverId}/settings${section ? `/${section}` : ''}`

/** The Reports page (04 S-SET-08) at a tab: `?tab=open` (Đang chờ) or `?tab=resolved` (Đã xử lý). */
export const reportsPath = (serverId: string, tab: 'open' | 'resolved' = 'open') =>
    `${serverSettingsPath(serverId, 'reports')}?tab=${tab}`

/** `/servers/{id}/settings/roles/{role}`. */
export const roleEditPath = (serverId: string, roleId: string) => `${serverSettingsPath(serverId, 'roles')}/${roleId}`

/** `/invite/{code}`. */
export const invitePath = (code: string) => `/invite/${code}`

/** Whether a page is one of this server's: a channel of it or its settings. */
export const isServerPath = (pathname: string, serverId: string) =>
    pathname === channelPath(serverId) ||
    pathname.startsWith(`${channelPath(serverId)}/`) ||
    pathname === serverSettingsPath(serverId) ||
    pathname.startsWith(`${serverSettingsPath(serverId)}/`)
