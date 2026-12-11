import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { MONTSERRAT_WOFF2_B64 } from './assets/montserrat-900.js'

// Self-hosted Montserrat (weights 800 + 900, one woff2) — registered before
// first paint so the Devin Jatho / Crazy / Aura Glow styles render the real
// Montserrat Black everywhere, with no Google Fonts CDN dependency.
// Diagnosis 11 Dec: the CDN @import never resolved in headless/offline
// renders (document.fonts stayed empty; check() lies — it returns true for
// a fallback face), so captions silently fell back to a thinner system sans.
function registerSelfHostedMontserrat() {
  try {
    const bin = atob(MONTSERRAT_WOFF2_B64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    for (const weight of ['800', '900']) {
      const face = new FontFace('Montserrat', bytes.buffer.slice(0), { weight, style: 'normal' });
      face.load().then((f) => document.fonts.add(f)).catch(() => {});
    }
  } catch { /* Google Fonts @import remains as backup */ }
}
registerSelfHostedMontserrat()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
