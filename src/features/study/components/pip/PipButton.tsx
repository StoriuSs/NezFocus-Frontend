import { PictureInPicture2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '@/components/ui/icon-button'
import { WithTooltip } from '@/components/ui/tooltip'
import { closePip, openPip, pipSupported, usePipWindow, type PipKind } from '@/hooks/usePipWindow'

/**
 * [⧉] Cửa sổ nổi (C-09, C-33, STUDY-11): opens the floating window on the
 * session `kind` names, or closes it ("Đóng cửa sổ nổi"), pressed while
 * it shows. On the room's dock and Header, the Solo's dock and Header, while
 * a session runs. None where the browser has no Document Picture-in-Picture.
 */
export function PipButton({
    kind,
    className,
    side
}: {
    kind: PipKind
    className?: string
    /** Its Tooltip's side: under a Header's buttons. */
    side?: 'top' | 'bottom'
}) {
    // The shell's words: the study ones would bring the whole catalogue into the docks' chunk.
    const { t } = useTranslation()
    const open = usePipWindow((state) => state.kind === kind)
    if (!pipSupported()) return null
    const label = t(open ? 'shell.pip.close' : 'shell.pip.open')
    return (
        <WithTooltip label={label} side={side}>
            <IconButton
                label={label}
                on={open}
                className={className}
                onClick={() => (open ? closePip(kind) : void openPip(kind))}
            >
                <PictureInPicture2 />
            </IconButton>
        </WithTooltip>
    )
}
