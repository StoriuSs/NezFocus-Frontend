import type { ComponentType, LazyExoticComponent } from 'react'

/** What an invite card in a message is told: the link's code, and the channel it leads to. */
export interface InviteEmbedProps {
    code: string
    channel: string | null
}

/*
 * The invite card under a message (C-52 `invite`, D-117): it joins, opens a
 * server, knows the 100 servers, all of which is the servers feature's; the
 * servers feature imports this one, so the AppShell connects its card here,
 * as it connects `ChatLinks` for the social feature. Not connected (a test
 * of the chat alone): no card, the link in the text still opens.
 */
type InviteCard = ComponentType<InviteEmbedProps> | LazyExoticComponent<ComponentType<InviteEmbedProps>>

let connected: InviteCard | null = null

export function connectInviteEmbed(card: InviteCard): void {
    connected = card
}

export const connectedInviteEmbed = (): InviteCard | null => connected
