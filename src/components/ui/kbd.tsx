import { keysText } from '@/lib/shortcuts'
import { cn } from '@/lib/utils'

/**
 * A key or a combination (C-02 › Kbd): one box for all of it ("Ctrl K",
 * "Shift Enter"), `micro` 600 `text-secondary` on `surface-3`, rounded
 * `badge`. ⌘ in place of Ctrl on a Mac.
 */
export function Kbd({ keys, className }: { keys: string; className?: string }) {
    return (
        <kbd
            className={cn(
                'inline-flex shrink-0 items-center whitespace-nowrap rounded-badge bg-surface-3 px-1.5 py-px font-sans text-micro text-text-secondary',
                className
            )}
        >
            {keysText(keys)}
        </kbd>
    )
}
