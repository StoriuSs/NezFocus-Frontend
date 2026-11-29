import { Avatar, AvatarFallback, AvatarImage, AvatarInitial } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import type { RoomPerson } from '../types'

/**
 * A person's picture or initial (C-03); an account deleted shows the default
 * person (D-182). One's own (`mine`): the initial on `primary`, in `on-primary`.
 */
export function PersonAvatar({
    person,
    className,
    mine = false
}: {
    person: RoomPerson['user']
    className?: string
    mine?: boolean
}) {
    return (
        <Avatar className={className}>
            <AvatarImage src={person.avatarUrl ?? undefined} alt='' className='object-cover' />
            <AvatarFallback
                className={cn('font-semibold', mine ? 'bg-primary text-on-primary' : 'bg-surface-3 text-text-primary')}
            >
                <AvatarInitial name={person.displayName ?? person.username} />
            </AvatarFallback>
        </Avatar>
    )
}
