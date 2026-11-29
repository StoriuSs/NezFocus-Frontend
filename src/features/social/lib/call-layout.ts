import type { ToastEdges } from '@/hooks/useToastArea'
import { safeLocalStorage } from '@/lib/safe-storage'

/** A width and a height, in CSS pixels. */
export interface Size {
    width: number
    height: number
}

/** A box in the window's coordinates. */
export interface Box {
    left: number
    top: number
    right: number
    bottom: number
}

/** One's own tile under the large one (C-48): 192 × 108, 144 × 81 at 768. */
export const SELF_TILE: Size = { width: 192, height: 108 }
export const SELF_TILE_NARROW: Size = { width: 144, height: 81 }
/** One's own tile apart from the large one, below it or inside its corner (C-48). */
const APART = 16

/**
 * The video Stage (C-48, 09 R15): the other one's tile the largest 16:9 the
 * Stage holds; one's own under it, flush right, 16 apart, when the Stage is
 * tall enough for both, else over the large tile's bottom right corner, 16 in.
 * The large tile keeps its size either way. `stage`: the room inside its 24
 * inset; sizes rounded down to whole pixels.
 */
export function videoLayout(stage: Size, self: Size): { large: Size; over: boolean } {
    const width = Math.max(0, Math.floor(Math.min(stage.width, (stage.height * 16) / 9)))
    const large = { width, height: Math.floor((width * 9) / 16) }
    return { large, over: large.height + APART + self.height > stage.height }
}

/** A corner of the content area the floating tile keeps to (C-48 › Ô nổi). */
export type Corner = 'top-left' | 'top-right' | 'bottom-right' | 'bottom-left'

/** Clockwise from the top left: "Đổi góc" goes to the next one (WCAG 2.5.7). */
const CLOCKWISE: Corner[] = ['top-left', 'top-right', 'bottom-right', 'bottom-left']

export function nextCorner(corner: Corner): Corner {
    return CLOCKWISE[(CLOCKWISE.indexOf(corner) + 1) % CLOCKWISE.length] ?? 'bottom-right'
}

/** The floating tile (C-48): 240 × 135. */
export const MINI_TILE: Size = { width: 240, height: 135 }
/** From the content area's edges (and above the Composer). */
const EDGE = 16

/**
 * The content area now, as the page's parts say it (`useToastArea`, D-255
 * 6b): under the Header, above the Composer or the dock strip below 1024;
 * the window where no page says it.
 */
export function contentBox(edges: ToastEdges, viewport: Size): Box {
    const bottom = edges.contentBottom ?? viewport.height
    return {
        left: edges.contentLeft ?? 0,
        top: edges.headerBottom ?? 0,
        right: edges.contentRight ?? viewport.width,
        bottom: Math.min(bottom, edges.barTop ?? bottom)
    }
}

/** The tile's top left at `corner` of `area`, 16 in from its edges. */
export function tileSpot(corner: Corner, area: Box, tile: Size = MINI_TILE): { left: number; top: number } {
    const left = corner.endsWith('left') ? area.left + EDGE : area.right - EDGE - tile.width
    const top = corner.startsWith('top') ? area.top + EDGE : area.bottom - EDGE - tile.height
    return { left, top }
}

/** Dropped with its middle at `point`: the corner of `area` it is nearest. */
export function nearestCorner(point: { x: number; y: number }, area: Box): Corner {
    const top = point.y < (area.top + area.bottom) / 2
    const left = point.x < (area.left + area.right) / 2
    return `${top ? 'top' : 'bottom'}-${left ? 'left' : 'right'}`
}

/** The corner is remembered in this browser for the calls after (C-48, D-255 4d). */
const CORNER_KEY = 'call:tile-corner'

export function readCorner(): Corner {
    const stored = safeLocalStorage.get(CORNER_KEY)
    return CLOCKWISE.find((corner) => corner === stored) ?? 'bottom-right'
}

export function keepCorner(corner: Corner): void {
    safeLocalStorage.set(CORNER_KEY, corner)
}
