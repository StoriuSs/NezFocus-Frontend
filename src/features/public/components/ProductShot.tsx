import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'

/** Every screenshot is a 1440 × 900 window (12 › Canvas). */
const SHOT_WIDTH = 1440
const SHOT_HEIGHT = 900

/** The part of a screenshot shown below 768, in the screenshot's own pixels. */
export interface ShotCrop {
    x: number
    y: number
    width: number
    height: number
}

interface ProductShotProps {
    src: string
    alt: string
    /** What a phone sees (12 › Bố cục 390: "vùng cắt"): the whole picture would be too small to read there. */
    crop: ShotCrop
    /** The hero's: fetched first, the rest as they come near (12 › E7). */
    eager?: boolean
    className?: string
}

const percent = (value: number) => `${value}%`

/**
 * A screenshot of the app in its frame (12 › Quy ước: Ảnh chụp sản phẩm):
 * rounded `button`, a 1 px `border`, `surface-1` behind it, no shadow; still
 * and not a link. The frame holds its size before the picture comes, so the
 * page does not jump, and stays empty, its `alt` still read, if it never
 * does (E7). From 768 the whole window shows; below, its crop, scaled up
 * to the column.
 */
export function ProductShot({ src, alt, crop, eager = false, className }: ProductShotProps) {
    const style = {
        '--crop-ratio': `${crop.width} / ${crop.height}`,
        '--crop-width': percent((SHOT_WIDTH / crop.width) * 100),
        '--crop-left': percent((-crop.x / crop.width) * 100),
        '--crop-top': percent((-crop.y / crop.height) * 100)
    } as CSSProperties

    return (
        <div
            style={style}
            className={cn(
                // The crop only below 768, so this file (loaded after the main one) never
                // overrides one of the main file's rules (tailwind.feature.js).
                'relative aspect-[16/10] w-full overflow-hidden rounded-button border bg-surface-1 max-md:[aspect-ratio:var(--crop-ratio)]',
                className
            )}
        >
            <img
                src={src}
                alt={alt}
                width={SHOT_WIDTH}
                height={SHOT_HEIGHT}
                loading={eager ? 'eager' : 'lazy'}
                fetchPriority={eager ? 'high' : 'auto'}
                decoding='async'
                className='absolute left-0 top-0 h-full w-full max-w-none max-md:h-auto max-md:[left:var(--crop-left)] max-md:[top:var(--crop-top)] max-md:[width:var(--crop-width)]'
            />
        </div>
    )
}
