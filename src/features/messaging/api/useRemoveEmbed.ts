import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getApiErrorMessage, getApiErrorType } from '@/lib/api-error'
import { aboutGonePlace } from '@/lib/gone-places'
import { changeMessage } from '../lib/message-cache'
import type { ChannelMessages } from '../types'
import { messageKeys } from './keys'
import { removeEmbed } from './messages.api'

/**
 * Taking a link preview away (L6, D-116): the card leaves with the answer;
 * `message.updated` brings the same change to everyone. NOT_FOUND means it
 * is gone already (the message, or the card): what was asked is done. Any
 * other failure says why in a Toast.
 */
export function useRemoveEmbed(channelId: string) {
    const client = useQueryClient()
    const drop = (messageId: string, index: number) =>
        client.setQueryData<ChannelMessages>(
            messageKeys.channel(channelId),
            (history) =>
                history &&
                changeMessage(history, messageId, (message) => ({
                    ...message,
                    embeds: message.embeds.filter((embed) => embed.index !== index)
                }))
        )

    return useMutation({
        mutationFn: ({ messageId, index }: { messageId: string; index: number }) => removeEmbed(messageId, index),
        onSuccess: (_answer, { messageId, index }) => drop(messageId, index),
        onError: (error, { messageId, index }) => {
            if (getApiErrorType(error) === 'NOT_FOUND_ERROR') drop(messageId, index)
            else if (!aboutGonePlace(error)) toast.error(getApiErrorMessage(error))
        },
        meta: { errorToast: false }
    })
}
