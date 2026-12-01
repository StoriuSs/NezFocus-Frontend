import { Suspense, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Loader2 } from 'lucide-react'
import '@/i18n/messaging'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog'
import { useRemoveEmbed } from '../api/useRemoveEmbed'
import { connectedInviteEmbed } from '../lib/invite-embed'
import { linksOf } from '../lib/markdown'
import type { AppLink, Embed, Message } from '../types'
import { LinkEmbed } from './LinkEmbed'

/** At most this many invite cards under a message, as link previews (L2). */
const MAX_INVITES = 3

type Card = { kind: 'invite'; code: string; channel: string | null } | { kind: 'embed'; embed: Embed }

/**
 * What a message shows under its text for its links (REQ-MSG-11, D-116,
 * D-117), in the order of the links: an invite to NezFocus as an invite
 * card (dealt with by the servers feature, `connectInviteEmbed`), another
 * site as its link preview, once the job found one. Not in the pins, a reply
 * line, the inbox or a report's copy: only the chat's rows draw this (L10).
 */
export function MessageEmbeds({
    message,
    readLink,
    canRemove
}: {
    message: Message
    readLink: (href: string) => AppLink | null
    canRemove: boolean
}) {
    const { t } = useTranslation('messaging')
    const [removing, setRemoving] = useState<Embed | null>(null)
    const remove = useRemoveEmbed(message.channelId)
    const InviteCard = connectedInviteEmbed()

    const cards = useMemo(() => {
        const found: Card[] = []
        const seen = new Set<string>()
        for (const href of linksOf(message.content)) {
            if (seen.has(href)) continue
            seen.add(href)
            const link = readLink(href)
            if (link?.kind === 'invite') {
                if (found.filter((card) => card.kind === 'invite').length < MAX_INVITES)
                    found.push({ kind: 'invite', code: link.code, channel: link.channel })
                continue
            }
            const embed = message.embeds.find((one) => one.url === href)
            if (embed) found.push({ kind: 'embed', embed })
        }
        return found
    }, [message.content, message.embeds, readLink])

    if (!cards.length) return null
    return (
        <>
            {cards.map((card) =>
                card.kind === 'invite' ? (
                    InviteCard ? (
                        // Its code comes with the first one (a chunk of the servers feature).
                        <Suspense key={`invite-${card.code}`} fallback={null}>
                            <InviteCard code={card.code} channel={card.channel} />
                        </Suspense>
                    ) : null
                ) : (
                    <LinkEmbed
                        key={`embed-${card.embed.index}`}
                        embed={card.embed}
                        onRemove={canRemove ? () => setRemoving(card.embed) : undefined}
                    />
                )
            )}
            {removing ? (
                <Dialog open onOpenChange={(open) => !open && !remove.isPending && setRemoving(null)}>
                    <DialogContent className='sm:max-w-dialog'>
                        <DialogHeader>
                            <DialogTitle>{t('embed.removeTitle')}</DialogTitle>
                            <DialogDescription>{t('embed.removeBody')}</DialogDescription>
                        </DialogHeader>
                        <DialogFooter>
                            <Button
                                type='button'
                                variant='text'
                                disabled={remove.isPending}
                                onClick={() => setRemoving(null)}
                            >
                                {t('embed.removeCancel')}
                            </Button>
                            <Button
                                type='button'
                                disabled={remove.isPending}
                                onClick={() =>
                                    remove.mutate(
                                        { messageId: message.id, index: removing.index },
                                        { onSettled: () => setRemoving(null) }
                                    )
                                }
                            >
                                {remove.isPending ? <Loader2 className='animate-spin' aria-hidden='true' /> : null}
                                {t('embed.removeConfirm')}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            ) : null}
        </>
    )
}
