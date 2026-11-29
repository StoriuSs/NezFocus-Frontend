import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', () => ({ default: { get } }))

const { fetchStudyToday } = await import('../api/study.api')

describe('GET /me/study-stats as one’s day (D-231, D-232, D-255 7b)', () => {
    beforeEach(() => get.mockReset())

    it('keeps today’s seconds, the count, the session’s seconds, the streak and when they were read', async () => {
        get.mockResolvedValue({
            data: {
                data: {
                    todaySeconds: 2700,
                    countedUntil: '2026-11-29T14:00:00.000Z',
                    sessionSeconds: 1860,
                    readAt: '2026-11-29T14:00:01.000Z',
                    streak: { current: 6, longest: 14 }
                }
            }
        })

        expect(await fetchStudyToday()).toEqual({
            todaySeconds: 2700,
            countedUntil: '2026-11-29T14:00:00.000Z',
            sessionSeconds: 1860,
            streak: 6,
            readAt: '2026-11-29T14:00:01.000Z'
        })
        expect(get).toHaveBeenCalledWith('/me/study-stats')
    })
})
