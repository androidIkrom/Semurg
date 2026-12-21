import { useContext, useEffect, useRef, useState } from 'react'
import type { DataClient } from './client'
import { Ctx } from './context'

export function useClient(): DataClient {
  const c = useContext(Ctx)
  if (!c) throw new Error('DataProvider yöq')
  return c
}

export type Query<T> =
  | { status: 'loading'; data?: undefined; error?: undefined }
  | { status: 'error'; data?: undefined; error: Error }
  | { status: 'ready'; data: T; error?: undefined }

/** Run a client call and re-run it when `key` changes. `reload` retries after an error. */
export function useQuery<T>(key: string, run: (c: DataClient) => Promise<T>): Query<T> & { reload: () => void } {
  const client = useContext(Ctx)
  const [state, setState] = useState<{ key: string; tick: number; q: Query<T> }>({ key, tick: 0, q: { status: 'loading' } })
  const [tick, setTick] = useState(0)
  const runRef = useRef(run)
  useEffect(() => {
    runRef.current = run
  })

  // Reset to loading during render when the key or retry tick changes (no effect cascade).
  if (state.key !== key || state.tick !== tick) {
    setState({ key, tick, q: { status: 'loading' } })
  }

  useEffect(() => {
    if (!client) return
    let alive = true
    runRef.current(client).then(
      (data) => alive && setState({ key, tick, q: { status: 'ready', data } }),
      (e: unknown) => alive && setState({ key, tick, q: { status: 'error', error: e instanceof Error ? e : new Error(String(e)) } }),
    )
    return () => {
      alive = false
    }
  }, [client, key, tick])

  const q = state.key === key && state.tick === tick ? state.q : ({ status: 'loading' } as Query<T>)
  return { ...q, reload: () => setTick((t) => t + 1) } as Query<T> & { reload: () => void }
}
