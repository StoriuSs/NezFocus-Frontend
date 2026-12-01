import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Play, X } from 'lucide-react'
import '@/i18n/messaging'
import { WithTooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { Embed } from '../types'

/** Opened in a new tab, telling the site nothing of where it came from (L11). */
const OUTSIDE = { target: '_blank', rel: 'noopener noreferrer' } as const

/**
 * A link preview under a message's text (C-52, D-116): a 4-wide
 * `border-input` rule on the left, `surface-1`, at most 432 wide (all of the
 * message's width at 768). The site's name, the title (a link opening a new
 * tab, two lines), then: `small` the description beside a square picture of
 * 80; `large` the author and a picture at most 400 × 225 under the words
 * (a video's with ▶ on it); `text` the description alone. The picture comes
 * from NezFocus's storage; while it loads its place is kept, and one that
 * fails leaves the card as `text`. Only the title is a stop of Tab.
 *
 * `onRemove`: its author, or a manager in a server, hovering sees an ✕ (L6).
 */
export function LinkEmbed({ embed, onRemove }: { embed: Embed; onRemove?: () => void }) {
    const { t } = useTranslation('messaging')
    const [broken, setBroken] = useState(false)
    const image = broken ? null : embed.image
    const kind = image ? embed.kind : 'text'

    const picture = image ? (
        <a
            href={embed.url}
            {...OUTSIDE}
            tabIndex={-1}
            aria-hidden='true'
            className={cn(
                'relative block shrink-0 overflow-hidden rounded-input bg-surface-2',
                kind === 'small' ? 'size-20' : 'mt-1 max-w-[400px]'
            )}
            style={kind === 'large' ? { aspectRatio: `${image.width} / ${image.height}`, maxHeight: 225 } : undefined}
        >
            <img
                src={image.url}
                alt=''
                width={image.width}
                height={image.height}
                loading='lazy'
                onError={() => setBroken(true)}
                className='size-full object-cover'
            />
            {embed.video ? (
                <span className='absolute inset-0 grid place-items-center'>
                    <span className='grid size-12 place-items-center rounded-full bg-scrim text-text-primary'>
                        <Play className='size-5 fill-current' aria-hidden='true' />
                    </span>
                </span>
            ) : null}
        </a>
    ) : null

    return (
        <article
            aria-label={t('embed.label', { title: embed.title, site: embed.siteName })}
            className='group/embed relative mt-2 flex max-w-[432px] gap-3 rounded-button border-l-4 border-border-input bg-surface-1 p-3'
        >
            <div className='grid min-w-0 flex-1 content-start gap-1'>
                <p className='truncate text-label text-text-tertiary'>{embed.siteName}</p>
                <a
                    href={embed.url}
                    {...OUTSIDE}
                    className='line-clamp-2 text-body-sm font-semibold text-primary hover:underline'
                >
                    {embed.title}
                </a>
                {kind === 'large' && embed.author ? (
                    <p className='truncate text-label text-text-secondary'>{embed.author}</p>
                ) : null}
                {kind !== 'large' && embed.description ? (
                    <p className='line-clamp-3 text-body-sm text-text-secondary'>{embed.description}</p>
                ) : null}
                {kind === 'large' ? picture : null}
            </div>
            {kind === 'small' ? picture : null}
            {onRemove ? (
                <WithTooltip label={t('embed.remove')}>
                    <button
                        type='button'
                        aria-label={t('embed.remove')}
                        onClick={onRemove}
                        className='absolute right-1 top-1 grid size-6 place-items-center rounded-button bg-surface-2 text-text-secondary opacity-0 transition-opacity duration-micro hover:text-text-primary focus-visible:opacity-100 group-hover/embed:opacity-100'
                    >
                        <X className='size-4' aria-hidden='true' />
                    </button>
                </WithTooltip>
            ) : null}
        </article>
    )
}
