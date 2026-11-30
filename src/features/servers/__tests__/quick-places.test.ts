import { beforeEach, describe, expect, it } from 'vitest'
import { matchPlace, placeKeyOf, queryOf, recentPlaces, searchPlaces, type QuickPlace } from '../lib/quick-places'
import { KEPT_PLACES, readRecentPlaces, rememberPlace } from '../lib/recent-places'

const channel = (id: string, name: string, serverName: string, kind: 'channel' | 'room' = 'channel'): QuickPlace => ({
    key: `c:${id}`,
    kind,
    id,
    name,
    serverName
})
const dm = (id: string, name: string, username: string): QuickPlace => ({
    key: `d:${id}`,
    kind: 'dm',
    id,
    name,
    username
})
const server = (id: string, name: string): QuickPlace => ({ key: `s:${id}`, kind: 'server', id, name })

/** 02's world at 21:47 (S-CHAT-06 › Dữ liệu mẫu): An reads `#hoi-dap` of ÔT. */
const PLACES = [
    server('ot', 'Ôn thi Giải tích 2'),
    server('nd', 'Nhóm đồ án Mobile'),
    server('cg', 'CLB Guitar PTIT'),
    channel('ot-hoi', 'hỏi-đáp', 'Ôn thi Giải tích 2'),
    channel('ot-viec', 'viec-nhom', 'Ôn thi Giải tích 2'),
    channel('ot-tai', 'tai-lieu', 'Ôn thi Giải tích 2'),
    channel('ot-room', 'Phòng học im lặng', 'Ôn thi Giải tích 2', 'room'),
    channel('ot-thao', 'Phòng thảo luận nhóm', 'Ôn thi Giải tích 2', 'room'),
    channel('nd-hoi', 'hoi-dap', 'Nhóm đồ án Mobile'),
    channel('cg-chung', 'chung', 'CLB Guitar PTIT'),
    channel('cg-khuya', 'Góc học khuya', 'CLB Guitar PTIT', 'room'),
    dm('binh', 'Bình', 'binh.tran'),
    dm('chi', 'Chi', 'chi.le'),
    dm('dung', 'Dũng', 'dung.pham')
]
const HERE = 'c:ot-hoi'
const names = (found: { place: QuickPlace }[]) => found.map((match) => match.place.name)

describe('the quick switcher finds places by name, without marks or case (SRV-06, D-115, K4)', () => {
    it('finds hỏi-đáp of every server for "hoi", the place on screen last', () => {
        const found = searchPlaces(PLACES, 'hoi', [], HERE)
        expect(found.map((match) => match.place.key)).toEqual(['c:nd-hoi', 'c:ot-hoi'])
    })

    it('finds the study room for "hoc", from a word inside its name', () => {
        expect(names(searchPlaces(PLACES, 'hoc', [], HERE))).toContain('Phòng học im lặng')
    })

    it('reads đ as d, any case, and drops a # or @ before the words', () => {
        expect(queryOf('  #Đáp ')).toBe('dap')
        expect(queryOf('@@binh')).toBe('binh')
        expect(names(searchPlaces(PLACES, '#HỎI-ĐÁP', [], null))).toEqual(['hoi-dap', 'hỏi-đáp'])
        expect(names(searchPlaces(PLACES, '#', [], null))).toEqual([])
    })

    it('ranks the start of the name, then the start of a word, then anywhere in it', () => {
        // "an": "Ôn thi Giải tích 2" has it nowhere; "Nhóm đồ án Mobile" at a word; none starts with it.
        const found = searchPlaces(PLACES, 'an', [], null)
        expect(found[0]).toMatchObject({ place: { name: 'Nhóm đồ án Mobile' }, tier: 2 })
        expect(found.slice(1).every((match) => match.tier === 3)).toBe(true)
        expect(searchPlaces(PLACES, 'phong', [], null).map((match) => match.tier)).toEqual([1, 1])
    })

    it('takes words after a space, -, _ or . as words', () => {
        expect(matchPlace(channel('x', 'on-tap', 'S'), 'tap')?.tier).toBe(2)
        expect(matchPlace(channel('x', 'on_tap', 'S'), 'tap')?.tier).toBe(2)
        expect(matchPlace(channel('x', 'on.tap', 'S'), 'tap')?.tier).toBe(2)
        expect(matchPlace(channel('x', 'ontap', 'S'), 'tap')?.tier).toBe(3)
    })

    it('within a tier: opened more recently first, then the name, the server, the id', () => {
        const recent = ['c:cg-chung', 'd:binh', 'c:ot-room', 'c:nd-hoi', 'c:ot-tai']
        // "a": 02 `switcher-many-results`.
        const found = searchPlaces(PLACES, 'a', recent, HERE)
        expect(names(found)).toEqual([
            'Nhóm đồ án Mobile',
            'Bình',
            'Phòng học im lặng',
            'hoi-dap',
            'tai-lieu',
            'CLB Guitar PTIT',
            'Dũng',
            'Góc học khuya',
            'Ôn thi Giải tích 2',
            'Phòng thảo luận nhóm',
            'hỏi-đáp'
        ])
        const twins = [channel('b', 'chung', 'Zeta'), channel('a', 'chung', 'Alpha'), channel('c', 'chung', 'Alpha')]
        expect(searchPlaces(twins, 'chung', [], null).map((match) => match.place.id)).toEqual(['a', 'c', 'b'])
    })

    it('finds a DM by its username too, then lights up nothing in the name', () => {
        const [byUsername] = searchPlaces(PLACES, 'tran', [], null)
        expect(byUsername).toMatchObject({ place: { name: 'Bình' }, tier: 2, lit: null })
        expect(searchPlaces(PLACES, 'binh', [], null)[0]).toMatchObject({ tier: 1, lit: [0, 4] })
    })

    it('lights up the written letters a mark-free match found', () => {
        const name = 'Phòng học im lặng'
        const match = matchPlace(channel('x', name, 'S'), queryOf('lang'))!
        expect(
            Array.from(name)
                .slice(...match.lit!)
                .join('')
        ).toBe('lặng')
        const odd = matchPlace(channel('x', 'Đề cương 🙂 ôn', 'S'), queryOf('on'))!
        expect(
            Array.from('Đề cương 🙂 ôn')
                .slice(...odd.lit!)
                .join('')
        ).toBe('ôn')
    })
})

describe('the empty box shows the places opened last (K3)', () => {
    it('newest first, without the place on screen, servers or places gone, 8 at most', () => {
        const recent = ['c:ot-hoi', 'c:ot-room', 's:nd', 'c:deleted', 'd:binh', 'c:ot-viec', 'c:nd-hoi', 'd:chi']
        expect(recentPlaces(PLACES, recent, HERE).map((place) => place.key)).toEqual([
            'c:ot-room',
            'd:binh',
            'c:ot-viec',
            'c:nd-hoi',
            'd:chi'
        ])
        const many = PLACES.filter((place) => place.kind !== 'server').map((place) => place.key)
        expect(recentPlaces(PLACES, many, null)).toHaveLength(8)
    })
})

describe('which place a page shows', () => {
    it('a channel or a room (also at a message), a DM; nothing else', () => {
        expect(placeKeyOf('/channels/s1/c1')).toBe('c:c1')
        expect(placeKeyOf('/channels/s1/c1/m1')).toBe('c:c1')
        expect(placeKeyOf('/dm/d1')).toBe('d:d1')
        expect(placeKeyOf('/dm/d1/m1')).toBe('d:d1')
        expect(placeKeyOf('/channels/s1')).toBeNull()
        expect(placeKeyOf('/study')).toBeNull()
        expect(placeKeyOf('/friends')).toBeNull()
    })
})

describe('the places opened are kept in this browser, for each account', () => {
    beforeEach(() => localStorage.clear())

    it('newest first, once each, the oldest dropped past the limit', () => {
        rememberPlace('an', 'c:1')
        rememberPlace('an', 'd:2')
        rememberPlace('an', 'c:1')
        expect(readRecentPlaces('an')).toEqual(['c:1', 'd:2'])
        expect(readRecentPlaces('binh')).toEqual([])
        for (let index = 0; index < KEPT_PLACES + 5; index++) rememberPlace('an', `c:x${index}`)
        expect(readRecentPlaces('an')).toHaveLength(KEPT_PLACES)
        expect(readRecentPlaces('an')[0]).toBe(`c:x${KEPT_PLACES + 4}`)
    })

    it('a list that cannot be read counts as none', () => {
        localStorage.setItem('nezfocus:recent-places:an', '{not json')
        expect(readRecentPlaces('an')).toEqual([])
        expect(readRecentPlaces(undefined)).toEqual([])
    })
})
