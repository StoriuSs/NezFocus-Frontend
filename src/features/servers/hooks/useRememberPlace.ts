import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useProfile } from '@/features/users'
import { placeKeyOf } from '../lib/quick-places'
import { rememberPlace } from '../lib/recent-places'

/**
 * Each channel, room and DM opened goes first in this browser's list of
 * places for the account (SRV-06 › Gần đây, K3), whatever opened it: the
 * quick switcher's empty box then starts with the place just left.
 */
export function useRememberPlace(): void {
    const me = useProfile().data?.id
    const place = placeKeyOf(useLocation().pathname)
    useEffect(() => {
        if (me && place) rememberPlace(me, place)
    }, [me, place])
}
