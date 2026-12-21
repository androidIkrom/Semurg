import { createContext } from 'react'
import type { DataClient } from './client'

export const Ctx = createContext<DataClient | null>(null)
