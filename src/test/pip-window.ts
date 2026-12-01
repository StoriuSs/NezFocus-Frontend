import { vi } from 'vitest'
import { usePipWindow } from '@/hooks/usePipWindow'

/**
 * A floating window, faked for tests (C-33): an iframe's window, so its
 * document has a window as the browser's floating one has; `close()` says
 * `pagehide` as the browser does. jsdom has no Document Picture-in-Picture.
 */
export interface FakePip {
    window: Window
    document: Document
    closed: boolean
}

export function fakePipWindow(): FakePip {
    const frame = document.createElement('iframe')
    frame.dataset.pip = ''
    document.body.append(frame)
    const pip = frame.contentWindow!
    let closed = false
    Object.defineProperty(pip, 'closed', { configurable: true, get: () => closed })
    pip.close = () => {
        if (closed) return
        closed = true
        pip.dispatchEvent(new Event('pagehide'))
    }
    return {
        window: pip,
        document: pip.document,
        get closed() {
            return closed
        }
    }
}

/**
 * The browser's Document Picture-in-Picture on `window`: each `requestWindow`
 * opens a fake one (`refuse`: the browser says no). Returns the request and
 * the windows opened.
 */
export function installPip({ refuse = false }: { refuse?: boolean } = {}) {
    const opened: FakePip[] = []
    const requestWindow = vi.fn(async () => {
        if (refuse) throw new DOMException('No', 'NotAllowedError')
        const pip = fakePipWindow()
        opened.push(pip)
        return pip.window
    })
    vi.stubGlobal('documentPictureInPicture', { requestWindow })
    return { requestWindow, opened }
}

/** No floating window, and no API (jsdom's own). */
export function resetPip(): void {
    usePipWindow.getState().window?.close()
    usePipWindow.setState({ kind: null, window: null })
    vi.unstubAllGlobals()
    document.querySelectorAll('iframe[data-pip]').forEach((frame) => frame.remove())
}
