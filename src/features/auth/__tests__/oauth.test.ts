import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flowOf, flowTarget } from '@/features/auth/lib/paths'

vi.mock('@/config/env', () => ({ env: { VITE_API_URL: 'http://api.test/api/v1' } }))

const { oauthStartUrl, recordOAuthDeparture, takeOAuthDeparture } = await import('@/features/auth/lib/oauth')

const KEY = 'auth:oauth-from'

// S-AUTH-05 › G3, G7: the page a "Continue with Google" left from, and its flow.
describe('the note of where a Google sign-in left from', () => {
    beforeEach(() => sessionStorage.clear())

    it('keeps the page and only the flow (?next, ?invite), and is read once', () => {
        recordOAuthDeparture('register', '?invite=ABCD1234&utm=mail&next=%2Fprofile')

        expect(takeOAuthDeparture()).toEqual({ page: 'register', flow: '?next=%2Fprofile&invite=ABCD1234' })
        expect(takeOAuthDeparture()).toBeNull()
    })

    it('reads whatever the storage holds as no note, rather than trusting it', () => {
        for (const stored of ['not json', 'null', '{"page":"admin","flow":""}', '[]']) {
            sessionStorage.setItem(KEY, stored)
            expect(takeOAuthDeparture(), stored).toBeNull()
        }
    })

    it('drops a flow that is not text, and anything but ?next and ?invite in it', () => {
        sessionStorage.setItem(KEY, JSON.stringify({ page: 'sign-in', flow: 42 }))
        expect(takeOAuthDeparture()).toEqual({ page: 'sign-in', flow: '' })

        sessionStorage.setItem(KEY, JSON.stringify({ page: 'sign-in', flow: '?method=password&next=%2Fstudy' }))
        expect(takeOAuthDeparture()).toEqual({ page: 'sign-in', flow: '?next=%2Fstudy' })
    })
})

describe('where the API is told to come back to', () => {
    it('is ?next, else the invite page, else nowhere in particular', () => {
        expect(flowTarget(new URLSearchParams('next=%2Fprofile&invite=ABCD1234'))).toBe('/profile')
        expect(flowTarget(new URLSearchParams('invite=ABCD1234'))).toBe('/invite/ABCD1234')
        expect(flowTarget(new URLSearchParams('invite=bad'))).toBeUndefined()
        expect(oauthStartUrl('google', '/invite/ABCD1234')).toBe(
            'http://api.test/api/v1/auth/google?redirect=%2Finvite%2FABCD1234'
        )
        expect(oauthStartUrl('google')).toBe('http://api.test/api/v1/auth/google')
    })

    it('turns back into the flow: an invite page into ?invite, anything else into ?next', () => {
        expect(flowOf('/invite/ABCD1234')).toBe('?invite=ABCD1234')
        expect(flowOf('/invite/ABCD1234?channel=x')).toBe('?next=%2Finvite%2FABCD1234%3Fchannel%3Dx')
        expect(flowOf('/settings/account')).toBe('?next=%2Fsettings%2Faccount')
    })
})
