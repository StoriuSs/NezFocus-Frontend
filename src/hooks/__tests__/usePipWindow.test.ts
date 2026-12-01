import { afterEach, describe, expect, it } from 'vitest'
import { closePip, dressPip, openPip, pipSupported, usePipWindow } from '@/hooks/usePipWindow'
import { installPip, resetPip } from '@/test/pip-window'

afterEach(() => {
    resetPip()
    document.head.querySelectorAll('[data-test]').forEach((node) => node.remove())
    document.documentElement.className = ''
})

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('the floating window (STUDY-11, C-33, D-260)', () => {
    it('is there only where the browser has Document Picture-in-Picture', async () => {
        expect(pipSupported()).toBe(false)
        expect(await openPip('room')).toBe(false)
        installPip()
        expect(pipSupported()).toBe(true)
    })

    it("opens 320 × 180 with the page's stylesheets and theme, and those the page loads later", async () => {
        const style = Object.assign(document.createElement('style'), { textContent: '.a{color:red}' })
        style.dataset.test = ''
        const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/main.css' })
        link.dataset.test = ''
        document.head.append(style, link)
        document.documentElement.className = 'dark'
        const { requestWindow, opened } = installPip()

        expect(await openPip('room')).toBe(true)
        expect(requestWindow).toHaveBeenCalledWith({ width: 320, height: 180 })
        const pip = opened[0]!
        expect(usePipWindow.getState()).toMatchObject({ kind: 'room', window: pip.window })
        expect(pip.document.head.querySelector('style')?.textContent).toBe('.a{color:red}')
        expect(pip.document.head.querySelector('link')?.getAttribute('href')).toContain('/main.css')
        expect(pip.document.documentElement.className).toBe('dark')

        // A feature's stylesheet coming with its chunk, the theme switched.
        const later = Object.assign(document.createElement('style'), { textContent: '.b{}' })
        later.dataset.test = ''
        document.head.append(later)
        document.documentElement.className = ''
        await tick()
        expect(pip.document.head.querySelectorAll('style')).toHaveLength(2)
        expect(pip.document.documentElement.className).toBe('')

        dressPip('NezFocus · Phòng học im lặng', 'm-0')
        expect(pip.document.title).toBe('NezFocus · Phòng học im lặng')
        expect(pip.document.body.className).toBe('m-0')
    })

    it('shows the other session in the window open, and closes only for the session it shows', async () => {
        const { requestWindow, opened } = installPip()
        await openPip('room')
        await openPip('solo')
        expect(requestWindow).toHaveBeenCalledTimes(1)
        expect(usePipWindow.getState().kind).toBe('solo')
        closePip('room')
        expect(opened[0]!.closed).toBe(false)
        closePip('solo')
        expect(opened[0]!.closed).toBe(true)
        expect(usePipWindow.getState()).toMatchObject({ kind: null, window: null })
    })

    it('asks the browser once for two presses while it answers, the window showing the second', async () => {
        const { requestWindow, opened } = installPip()
        const [first, second] = await Promise.all([openPip('room'), openPip('solo')])
        expect([first, second]).toEqual([true, true])
        expect(requestWindow).toHaveBeenCalledTimes(1)
        expect(usePipWindow.getState()).toMatchObject({ kind: 'solo', window: opened[0]!.window })
        expect(opened[0]!.document.title).toBe('NezFocus')
    })

    it('forgets the window the person closed, and a refusal opens none', async () => {
        const { opened } = installPip()
        await openPip('room')
        opened[0]!.window.close()
        expect(usePipWindow.getState()).toMatchObject({ kind: null, window: null })
        resetPip()
        installPip({ refuse: true })
        expect(await openPip('solo')).toBe(false)
        expect(usePipWindow.getState().window).toBeNull()
    })
})
