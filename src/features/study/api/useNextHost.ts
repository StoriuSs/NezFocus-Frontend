import { useQuery } from '@tanstack/react-query'
import { fetchNextHost } from './study.api'
import { studyKeys } from './keys'

/**
 * Who would control the session if its Host left now, read as "Rời phòng?"
 * opens (D-233): people come and go, so it is read each time, never kept.
 * A failure is shown as the sentence that names nobody (queries show no toast).
 * Null: nothing to read (not the Host: a call's question names nobody, D-255 7b).
 */
export function useNextHost(sessionId: string | null) {
    return useQuery({
        queryKey: studyKeys.nextHost(sessionId ?? ''),
        queryFn: () => fetchNextHost(sessionId!),
        enabled: sessionId !== null,
        staleTime: 0,
        gcTime: 0,
        retry: false
    })
}
