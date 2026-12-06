import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './App.css'
import './styles/tokens.css'
import './components/mobile/mobile.css'
import App from './App.jsx'

// PWA: service worker (app shell + Web Push). Registration is silent and
// fail-soft — the app works identically when SW/Push are unsupported.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('Service worker unavailable:', err?.message)
    })
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
