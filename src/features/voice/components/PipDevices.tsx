import { Mic, MicOff, Video, VideoOff } from 'lucide-react'
import '../voice.css'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/utils'
import { useDeviceButtons, type DeviceButton } from '../hooks/useDeviceButtons'

/**
 * Mic and Camera in the floating window (C-33, D-58): round, 32; off on
 * `surface-2` (`mic-off`, `video-off`), on on `surface-3`; a button that
 * cannot says why and does nothing, as the dock's. The window's own
 * tooltip (`title`): a Tooltip of the page would open in the tab.
 */
export default function PipDevices({ room }: { room: { canSpeak: boolean; canVideo: boolean; modMuted: boolean } }) {
    const { mic, camera } = useDeviceButtons(room)
    return (
        <>
            <Device button={mic} on={<Mic />} off={<MicOff />} />
            <Device button={camera} on={<Video />} off={<VideoOff />} />
        </>
    )
}

function Device({ button, on, off }: { button: DeviceButton; on: React.ReactNode; off: React.ReactNode }) {
    return (
        <IconButton
            label={button.hint}
            title={button.hint}
            aria-disabled={button.usable ? undefined : true}
            className={cn(
                'rounded-full text-text-primary hover:text-text-primary',
                button.on ? 'bg-surface-3 hover:bg-surface-3' : 'bg-surface-2 hover:bg-surface-2',
                !button.usable && 'text-text-tertiary hover:text-text-tertiary'
            )}
            onClick={button.press}
        >
            {button.on ? on : off}
        </IconButton>
    )
}
