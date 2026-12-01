import { create } from 'zustand'

/**
 * The floating window of the session one is in (REQ-STUDY-11, C-33, D-58,
 * D-260): a Document Picture-in-Picture window, 320 × 180, that stays above
 * every other window. The app draws into it with a React portal (one React
 * tree, the same stores and socket); the page's stylesheets and its theme
 * are copied over, and those the page loads later follow.
 *
 * Which session it shows is `kind`: the room this tab is in, or one's Solo,
 * as the [⧉] pressed last said. Those who draw it close it when that is
 * over (the room left, its session ended, the Solo stopped); closing the
 * tab closes it too, as the browser does.
 */

export type PipKind = 'room' | 'solo'

/** C-33: the window's size, as the browser takes it (it may keep a size the person chose). */
export const PIP_SIZE = { width: 320, height: 180 }

interface PipState {
    kind: PipKind | null
    /** The window open, or null. */
    window: Window | null
}

export const usePipWindow = create<PipState>(() => ({ kind: null, window: null }))

/** The browser's Document Picture-in-Picture, where it has one (Chromium 116+). */
interface DocumentPip {
    requestWindow: (options: { width: number; height: number }) => Promise<Window>
}
const documentPip = (): DocumentPip | undefined =>
    typeof window === 'undefined'
        ? undefined
        : (window as Window & { documentPictureInPicture?: DocumentPip }).documentPictureInPicture

/** Whether this browser can open the floating window: without it, no [⧉] (STUDY-11). */
export const pipSupported = (): boolean => documentPip() !== undefined

/** A copy of a stylesheet node of the page, for the floating window's head. */
function copyOf(node: Node, into: Document): Node | null {
    if (node instanceof HTMLStyleElement) {
        const style = into.createElement('style')
        style.textContent = node.textContent
        return style
    }
    if (node instanceof HTMLLinkElement && node.rel === 'stylesheet') {
        const link = into.createElement('link')
        link.rel = 'stylesheet'
        link.href = node.href
        return link
    }
    return null
}

/**
 * The page's look in `pip`: each stylesheet, then each one the page adds
 * later (a feature's styles come with its chunk), and the theme's class on
 * the root as it changes. Returns the way to stop following. A built app's
 * stylesheets are links that stay; in dev, a style Vite edits in place keeps
 * its old copy until the window opens again.
 */
function mirrorLook(pip: Window): () => void {
    const into = pip.document
    for (const node of Array.from(document.head.childNodes)) {
        const copy = copyOf(node, into)
        if (copy) into.head.append(copy)
    }
    const root = () => {
        into.documentElement.className = document.documentElement.className
        into.documentElement.lang = document.documentElement.lang
        into.documentElement.style.colorScheme = document.documentElement.style.colorScheme
    }
    root()
    const heads = new MutationObserver((changes) => {
        for (const change of changes)
            for (const node of Array.from(change.addedNodes)) {
                const copy = copyOf(node, into)
                if (copy) into.head.append(copy)
            }
    })
    heads.observe(document.head, { childList: true })
    const roots = new MutationObserver(root)
    roots.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'lang', 'style'] })
    return () => {
        heads.disconnect()
        roots.disconnect()
    }
}

/** A request to the browser on its way: a second press waits for it rather than asking again. */
let asking: Promise<boolean> | null = null

/**
 * Opens the floating window for `kind` (a click must lead here: the browser
 * asks for one), or shows `kind` in the one open. False when the browser has
 * none or refused.
 */
export async function openPip(kind: PipKind): Promise<boolean> {
    const open = usePipWindow.getState().window
    if (open && !open.closed) {
        usePipWindow.setState({ kind })
        return true
    }
    const api = documentPip()
    if (!api) return false
    if (asking) {
        const opened = await asking
        if (opened) usePipWindow.setState({ kind })
        return opened
    }
    asking = request(api, kind).finally(() => {
        asking = null
    })
    return asking
}

async function request(api: DocumentPip, kind: PipKind): Promise<boolean> {
    let pip: Window
    try {
        pip = await api.requestWindow(PIP_SIZE)
    } catch {
        return false
    }
    // Named at once: the browser's bar says the page's address until the face names its room.
    pip.document.title = 'NezFocus'
    const stop = mirrorLook(pip)
    pip.addEventListener('pagehide', () => {
        stop()
        if (usePipWindow.getState().window === pip) usePipWindow.setState({ kind: null, window: null })
    })
    usePipWindow.setState({ kind, window: pip })
    return true
}

/**
 * The floating window's title, its browser bar's words ("NezFocus · Phòng học
 * im lặng", C-33), and its body's classes (the face's: written where the
 * face is, so they are in its stylesheet).
 */
export function dressPip(title: string, body: string): void {
    const pip = usePipWindow.getState().window
    if (!pip) return
    pip.document.title = title
    pip.document.body.className = body
}

/** Closes the floating window, if it shows `kind` (any, without). */
export function closePip(kind?: PipKind): void {
    const { kind: shown, window: pip } = usePipWindow.getState()
    if (!pip || (kind && shown !== kind)) return
    usePipWindow.setState({ kind: null, window: null })
    pip.close()
}
