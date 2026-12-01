import '@/i18n/servers'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CircleAlert, Info, Link2Off, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { WithTooltip } from '@/components/ui/tooltip'
import type { InviteEmbedProps } from '@/features/messaging'
import { useAcceptInvite, useInvitePreview } from '../../api/useInvites'
import { useServers } from '../../api/useServers'
import { inviteProblem } from '../../lib/invite-problem'
import { MAX_SERVERS } from '../../lib/server-name'
import { channelAfterJoin } from './InviteJoin'
import { InviteCard } from './InviteCard'

/** A card under a message is at most this wide (C-52). */
const CARD = 'mt-2 max-w-[432px]'

/**
 * An invite to NezFocus in a message (C-52 `invite`, D-117, L15, L16): the
 * InviteCard with a row under it, by who reads it. "Join" joins at once and
 * opens the link's channel (as S-SRV-03); a room's invite opens the room's
 * page, never joining the call (D-44). In the server already: "Open server"
 * / "Open room" with "You're already in this server". In 100 servers: "Join"
 * off, said beside it. Banned: learned on joining, said in `danger`, no
 * button. A link that no longer opens, before or on joining: "This invite is
 * no longer valid", no server named.
 */
export default function InviteEmbed({ code, channel }: InviteEmbedProps) {
    const { t } = useTranslation('servers')
    const navigate = useNavigate()
    const preview = useInvitePreview(code, channel)
    const servers = useServers()
    const accept = useAcceptInvite()
    const [refused, setRefused] = useState<'banned' | 'invalid' | null>(null)

    if (preview.isPending) {
        return (
            <div
                className={`${CARD} grid h-[140px] place-items-center rounded-button border border-border bg-surface-1`}
            >
                <Loader2 className='size-5 animate-spin text-text-tertiary' aria-label={t('inviteEmbed.loading')} />
            </div>
        )
    }
    if (preview.isError || refused === 'invalid') {
        return (
            <p
                className={`${CARD} flex items-center gap-2 rounded-button border border-border bg-surface-1 px-4 py-3 text-body-sm text-text-secondary`}
            >
                <Link2Off className='size-4 shrink-0' aria-hidden='true' />
                {t('inviteEmbed.invalid')}
            </p>
        )
    }

    const { server } = preview.data
    const target = preview.data.channel
    const mine = servers.data?.find((candidate) => candidate.id === server.id)
    const room = target?.type === 'voice'
    const full = !mine && (servers.data?.length ?? 0) >= MAX_SERVERS

    function join() {
        accept.mutate(code, {
            onSuccess: ({ server: joined }) => void navigate(channelAfterJoin(joined, target?.id ?? null)),
            onError: (error) => {
                const problem = inviteProblem(error)
                if (problem.kind === 'banned' || problem.kind === 'invalid') setRefused(problem.kind)
            }
        })
    }

    const row = mine ? (
        <>
            <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => void navigate(channelAfterJoin(mine, target?.id ?? null))}
            >
                {room ? t('inviteEmbed.openRoom') : t('inviteEmbed.openServer')}
            </Button>
            <span className='text-body-sm text-text-secondary'>{t('inviteEmbed.alreadyMember')}</span>
        </>
    ) : refused === 'banned' ? (
        <span className='flex items-center gap-2 text-body-sm text-danger'>
            <CircleAlert className='size-4 shrink-0' aria-hidden='true' />
            {t('inviteEmbed.banned', { server: server.name })}
        </span>
    ) : full ? (
        <>
            <Button type='button' variant='outline' size='sm' disabled>
                {t('join.join')}
            </Button>
            <WithTooltip label={t('create.maxServers')}>
                <span className='flex min-w-0 items-center gap-2 text-body-sm text-text-secondary'>
                    <Info className='size-4 shrink-0' aria-hidden='true' />
                    <span className='truncate'>{t('inviteEmbed.full')}</span>
                </span>
            </WithTooltip>
        </>
    ) : (
        <Button type='button' variant='outline' size='sm' disabled={accept.isPending} onClick={join}>
            {accept.isPending ? <Loader2 className='animate-spin' aria-hidden='true' /> : null}
            {t('join.join')}
        </Button>
    )

    return (
        <section aria-label={t('inviteEmbed.label', { server: server.name })} className={CARD}>
            <InviteCard preview={preview.data} footer={<div className='flex items-center gap-3'>{row}</div>} />
        </section>
    )
}
