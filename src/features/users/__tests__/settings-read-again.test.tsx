import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { httpError } from '@/test/helpers'
import type { UserSettings } from '@/features/users/types'

const api = { get: vi.fn(), patch: vi.fn() }
vi.mock('@/lib/api', () => ({ default: api }))

const { settingsCache } = await import('@/features/users/api/settingsCache')
const { useSettings } = await import('@/features/users/api/useSettings')
const { useUpdateTimeZone } = await import('@/features/users/api/useUpdateTimeZone')
const { useUpdateSettings } = await import('@/features/users/api/useUpdateSettings')

const saved = { timezone: 'Asia/Ho_Chi_Minh', phaseSound: true } as UserSettings

/** The AppShell's reader (the query's own fetch) and, drawn after it, one through the cache (the rail's MeMenu). */
function Page() {
    useSettings()
    const zone = useUpdateTimeZone()
    const sound = useUpdateSettings()
    return (
        <>
            <button type='button' onClick={() => zone.mutate('Europe/Paris')}>
                zone
            </button>
            <button type='button' onClick={() => sound.mutate({ phaseSound: false })}>
                sound
            </button>
            <CacheReader />
        </>
    )
}

function CacheReader() {
    const [tick, setTick] = useState(0)
    useQuery(settingsCache)
    return (
        <button type='button' onClick={() => setTick(tick + 1)}>
            draw again
        </button>
    )
}

function show() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    render(
        <QueryClientProvider client={client}>
            <Page />
            <Toaster />
        </QueryClientProvider>
    )
}

beforeEach(() => {
    api.get.mockReset()
    api.patch.mockReset()
    api.get.mockResolvedValue({ data: { data: saved } })
})

describe('the settings read again after a refused save (10-settings › Edge case)', () => {
    it('reads them again when the zone changed elsewhere first, whichever reader drew last', async () => {
        show()
        await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1))
        // The reader through the cache draws again last, as the rail does.
        fireEvent.click(screen.getByRole('button', { name: 'draw again' }))
        api.patch.mockRejectedValue(httpError(429, { data: { reason: 'timezone' } }))
        fireEvent.click(screen.getByRole('button', { name: 'zone' }))
        await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
    })

    it('reads them again after any other failed save, whichever reader drew last', async () => {
        show()
        await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1))
        fireEvent.click(screen.getByRole('button', { name: 'draw again' }))
        api.patch.mockRejectedValue(httpError(500, {}))
        fireEvent.click(screen.getByRole('button', { name: 'sound' }))
        await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
    })
})
