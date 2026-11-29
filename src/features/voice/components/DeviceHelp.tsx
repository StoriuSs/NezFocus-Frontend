import { useTranslation } from 'react-i18next'
import '@/i18n/voice'
import type { Device } from '../lib/devices'

const STEPS = {
    mic: ['micBlocked.title', 'micBlocked.step1', 'micBlocked.step2', 'micBlocked.step3'],
    camera: ['cameraBlocked.title', 'cameraBlocked.step1', 'cameraBlocked.step2', 'cameraBlocked.step3']
} as const

/**
 * "Bật lại mic" / "Bật lại camera" (S-MOD-04): the title and the three
 * steps, inside a Popover. `lead`: a first line saying what could not be
 * done ("Trình duyệt đang chặn mic nên chưa gọi được.", 09 `mic-blocked-call`).
 * Shared by the room's controls and a 1-1 call's (D-255 7f). `titleId`: the
 * heading's id, for the Popover's `aria-labelledby` (a dialog with a name).
 */
export function DeviceHelp({ device, lead, titleId }: { device: Device; lead?: string; titleId?: string }) {
    const { t } = useTranslation('voice')
    const [title, ...steps] = STEPS[device]
    return (
        <div className='flex flex-col gap-2'>
            {lead ? <p className='text-body-sm text-text-primary'>{lead}</p> : null}
            <h2 id={titleId} className='text-body-sm font-semibold text-text-primary'>
                {t(title)}
            </h2>
            <ol className='flex flex-col gap-1 text-label text-text-secondary'>
                {steps.map((step) => (
                    <li key={step}>{t(step)}</li>
                ))}
            </ol>
        </div>
    )
}
