import { lazy } from 'react'

/**
 * What other features use from messaging: a text channel's chat
 * (S-CHAT-01) and its pins panel (S-CHAT-02), which the servers feature's
 * channel page shows; the same chat is a voice room's (S-ROOM-08, `roomIcon`,
 * no pins). Lazy: the chat, its words and its hooks are a chunk of
 * their own, fetched the first time a channel opens (docs/code-splitting.md);
 * the panel is in that same chunk, with the chat's stylesheet, and so is the
 * cover for files dragged onto the page (`ChatDropZone`).
 *
 * How far the reader has read (REQ-MSG-09) is not lazy: the rail, the
 * channel list and the tab title show it before any chat opens.
 */
export { connectInviteEmbed, type InviteEmbedProps } from './lib/invite-embed'
export const ChannelChat = lazy(() => import('./components/ChannelChat'))
export const PinsPanel = lazy(() => import('./components/ChannelChat').then((chat) => ({ default: chat.PinsPanel })))
export const ChatDropZone = lazy(() =>
    import('./components/ChannelChat').then((chat) => ({ default: chat.ChatDropZone }))
)
export {
    useChannelReadState,
    useDmChannelIds,
    useDmUnread,
    useMentionedChannels,
    useMentionTotal,
    useServerReadState
} from './api/useReadStates'
export { useMarkChannelRead } from './api/useMarkChannelRead'
export { forgetChannels, forgetReadState, readStatesAgain } from './api/forgetChannels'
// A message's words without markers, mentions by name: the inbox's rows (06 S-NOTI-01).
export { plainMessage, type MentionNames, type MentionWords } from './lib/mentions'
export { callEndedOf, callResultWords, callRowWords, type CallEnded } from './lib/call-ended'
export { useMentionWords } from './hooks/useMentionWords'
// A message's time as the chat shows it (C-10): a reported message's quote and copy (11 S-MOD-05, 04 S-SET-08).
export { messageTime, messageTimeInFull } from './lib/message-time'
// A file's size in the reader's language (C-10 › Cỡ tệp): a reported message's files (04 S-SET-08).
export { fileSize } from './lib/attachment-rules'
export type {
    AppLink,
    ChatPermissions,
    ChatTarget,
    MentionChannel,
    MentionPerson,
    MentionRole,
    DmChatParts,
    MentionSource,
    Message,
    SendBlock
} from './types'
