import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { createClient } from './data/client'
import { DataProvider } from './data/DataProvider'

const root = createRoot(document.getElementById('root')!)

createClient().then(
  (client) =>
    root.render(
      <StrictMode>
        <DataProvider client={client}>
          <App />
        </DataProvider>
      </StrictMode>,
    ),
  (e: unknown) => {
    root.render(
      <div role="alert" style={{ padding: 24 }}>
        Maʼlumot töplami yuklanmadi: {String(e)}
      </div>,
    )
  },
)
