import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { api } from './services/api'
import { applyDocumentBranding } from './utils/branding'

// Filter out external/bot-protection script console warnings (e.g. feature_collector.js)
if (typeof window !== 'undefined' && console.warn) {
  const originalWarn = console.warn
  console.warn = function (...args) {
    if (
      typeof args[0] === 'string' &&
      args[0].includes('using deprecated parameters for the initialization function')
    ) {
      return
    }
    originalWarn.apply(console, args)
  }
}

// Prevent accidental pinch zoom on mobile devices while keeping single-finger scroll & interactions 100% native
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  document.addEventListener('gesturestart', (e) => {
    e.preventDefault()
  })
  document.addEventListener('gesturechange', (e) => {
    e.preventDefault()
  })
  document.addEventListener('gestureend', (e) => {
    e.preventDefault()
  })
}

function bootstrap() {
  let cachedBranding
  try {
    cachedBranding = JSON.parse(localStorage.getItem('attendance_branding_cache') || '{}') || {}
    if (Object.keys(cachedBranding).length > 0) {
      applyDocumentBranding(cachedBranding)
    }
  } catch {
    cachedBranding = {}
  }

  // Render app immediately without waiting for network
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App initialBranding={cachedBranding} />
    </StrictMode>,
  )

  // Refresh branding silently in the background
  api
    .get('/settings/branding')
    .then(({ data }) => {
      if (data && typeof data === 'object') {
        localStorage.setItem('attendance_branding_cache', JSON.stringify(data))
        applyDocumentBranding(data)
        window.dispatchEvent(new CustomEvent('attendance-branding-updated', { detail: data }))
      }
    })
    .catch(() => {
      // Branding is optional; app still loads with defaults.
    })
}

bootstrap()
