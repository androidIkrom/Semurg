import type { ReactNode } from 'react'
import type { DataClient } from './client'
import { Ctx } from './context'

export function DataProvider({ client, children }: { client: DataClient; children: ReactNode }) {
  return <Ctx.Provider value={client}>{children}</Ctx.Provider>
}
