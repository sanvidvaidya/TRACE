import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { SayBackPage } from './components/SayBackPage'
import { readSay } from './lib/sayBack'

/** A "say it back" link opens its own small page. Everything else is TRACE. */
const say = readSay(location.hash)
// A fresh start between the two, so TRACE always opens the plan as it was last saved.
window.addEventListener('hashchange', () => location.reload())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {say ? <SayBackPage say={say} onClose={() => location.replace(location.pathname)} /> : <App />}
  </StrictMode>,
)
