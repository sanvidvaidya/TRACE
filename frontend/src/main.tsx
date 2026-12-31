import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { SayBackPage } from './components/SayBackPage'
import { readSay } from './lib/sayBack'

/** A "say it back" link opens its own small page. Everything else is TRACE. */
const Root = () => {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const read = () => setHash(location.hash)
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  const say = readSay(hash)
  if (!say) return <App />
  return <SayBackPage key={hash} say={say} onClose={() => { history.replaceState(null, '', location.pathname); setHash('') }} />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
