import { useCallback, useEffect, useState } from 'react'
import { deviceDenied, whenDeviceAllowed } from '@/features/voice'

/**
 * The browser and the mic, for an incoming card (09 S-CALL-02 `mic-blocked`,
 * D-255 7f): `denied` (Nghe off) when it blocks the mic, read as the card
 * shows or again after a refused Nghe (where the browser tells); `refused`
 * (the line) once Nghe was refused or it is denied. A refusal that leaves the
 * mic only not allowed yet (its prompt closed, or a browser that cannot
 * tell) keeps Nghe pressable. Allowed again: both clear.
 */
export function useMicDenied(): { denied: boolean; said: boolean; refused: () => void } {
    const [denied, setDenied] = useState(false)
    const [told, setTold] = useState(false)
    useEffect(() => {
        let gone = false
        void deviceDenied('mic').then((blocked) => {
            if (!gone && blocked) setDenied(true)
        })
        return () => {
            gone = true
        }
    }, [])
    useEffect(() => {
        if (!denied) return
        return whenDeviceAllowed('mic', () => {
            setDenied(false)
            setTold(false)
        })
    }, [denied])
    const refused = useCallback(() => {
        setTold(true)
        void deviceDenied('mic').then((blocked) => {
            if (blocked) setDenied(true)
        })
    }, [])
    return { denied, said: told || denied, refused }
}
