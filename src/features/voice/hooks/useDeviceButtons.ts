import { useTranslation } from 'react-i18next'
import '@/i18n/voice'
import { switchCamera, switchMic } from '../lib/session'
import { useVoiceStore } from '../voice.store'
import { useModMuted } from './useModMuted'

/** One of the room's Mic and Camera, as a button away from the room's page shows it. */
export interface DeviceButton {
    /** What it does, or why it cannot (its Tooltip and its name). */
    hint: string
    usable: boolean
    on: boolean
    press: (() => void) | undefined
}

/**
 * The room's Mic and Camera away from its page (the dock, C-09; the
 * floating window, C-33): without SPEAK / VIDEO, muted by a moderator
 * (D-207), or blocked by the browser, a button says why and does nothing
 * (its help is on the room's page).
 */
export function useDeviceButtons(room: { canSpeak: boolean; canVideo: boolean; modMuted: boolean }): {
    mic: DeviceButton
    camera: DeviceButton
} {
    const { t } = useTranslation('voice')
    const mic = useVoiceStore((state) => state.mic)
    const camera = useVoiceStore((state) => state.camera)
    const modMuted = useModMuted(room.modMuted)
    const micUsable = room.canSpeak && !modMuted && mic !== 'blocked'
    const cameraUsable = room.canVideo && camera !== 'blocked'
    return {
        mic: {
            hint: !room.canSpeak
                ? t('controls.noSpeak')
                : modMuted
                  ? t('controls.modMutedHint')
                  : mic === 'blocked'
                    ? t('controls.micBlocked')
                    : t(mic === 'on' ? 'controls.micOff' : 'controls.micOn'),
            usable: micUsable,
            on: micUsable && mic === 'on',
            press: micUsable ? () => void switchMic(mic !== 'on') : undefined
        },
        camera: {
            hint: !room.canVideo
                ? t('controls.noVideo')
                : camera === 'blocked'
                  ? t('controls.cameraBlocked')
                  : t(camera === 'on' ? 'controls.cameraOff' : 'controls.cameraOn'),
            usable: cameraUsable,
            on: cameraUsable && camera === 'on',
            press: cameraUsable ? () => void switchCamera(camera !== 'on') : undefined
        }
    }
}
