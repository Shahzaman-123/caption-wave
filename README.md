# CaptionWave 🌊

Word-by-word animated captions for talking-head videos — Samsaam.io-style, but with an **Urdu / Roman Urdu edge** Samsaam doesn't have.

Upload a video → transcribe it with Groq Whisper (real word-level timestamps) → pick one of 11 animated caption styles, led by the viral **Devin Jatho** look → export a captioned vertical video. Everything runs in your browser. No server, no upload, no monthly fee.

## Features

- **Video upload + synced preview** — local video file, captions highlight word-by-word as it plays.
- **Real transcription** — Groq Whisper `openai/whisper-large-v3` with `timestamp_granularities=word`, via your own API key (Settings). No key? Manual caption entry + SRT/VTT import still work.
- **Caption editor (full CRUD)** — edit any word/timing, add/remove segments, import/export SRT and VTT (round-trip verified).
- **11 animated styles** — **Devin Jatho** (the viral creator look, default), **Crazy**, **Aura Glow**, plus the 8 classics: Karaoke Highlight, Pop, Bounce, Typewriter, Neon Glow, Slide Up, Zoom, Minimal.
- **Devin Jatho spec** — Montserrat Black 900, ALL CAPS, 88px on a 1080×1920 video (scales with the font-size control). No outline, no hard shadow — separation comes from a soft fluorescent halo in the highlight colour (red `#ff2a2a` by default; change it with the Highlight colour control). 3 words per line, max 2 lines. Words fade in ~160ms as spoken, the line floats gently while on screen, and the spoken word pops slightly (scale ~1.12) with a brighter glow. The same glow / float / pop renders in the live preview and in the exported video (canvas + MediaRecorder). Depth and sheen come from layered shadows and a light gradient, in the spirit of the After Effects recipe (Deep Glow + bevel/emboss + light sweep). **Weight:** the glyphs are fattened with a same-colour stroke (CSS `-webkit-text-stroke: 0.06em currentColor` + `paint-order: stroke fill`; canvas `strokeText` at `0.07em`) so the letters read clearly heavier than plain Montserrat Black. **Font:** Montserrat 800/900 is self-hosted in the bundle (`src/assets/montserrat-900.js`, base64 woff2, registered via the FontFace API at startup) — the Google Fonts `@import` stays only as a backup. Diagnosis 11 Dec: the CDN font never resolved in headless/offline renders (`document.fonts` stayed empty while `check()` wrongly returned true), so captions silently fell back to a thinner system sans.
- **9 templates** — Devin Jatho, Crazy, Aura Glow, Podcast, Reels, Tutorial, Urdu Nastaliq, Roman Urdu Reels, Neon Night.
- **Urdu + Roman Urdu** — RTL Urdu rendered in Noto Nastaliq Urdu, Roman Urdu typed captions, English. Language toggle per project.
- **Styling controls** — font size, text colour, highlight colour, background box, position (bottom / centre / top), stroke.
- **Export captioned video** — canvas + MediaRecorder, 1080×1920 vertical (Reels/TikTok/Shorts) or match source size, `.webm`. Plus SRT/VTT export.
- **Projects (full CRUD)** — save / load / duplicate / delete multiple projects in localStorage.
- **Hook caption helper** — Groq `openai/gpt-oss-120b` suggests a hook caption for your topic; offline template fallback when no key is set.

## Demo data (invented / sample)

On first load the app seeds three demo projects so it shows real content immediately:

1. **Demo — English Talking Head** — sample English captions ("Welcome back to the channel…"), styled in **Devin Jatho** (red glow) by default.
2. **Demo — Roman Urdu Reels** — sample Roman Urdu captions ("Assalam o Alaikum dosto…"), styled in **Crazy** by default.
3. **Demo — Urdu Nastaliq** — sample Urdu captions in Nastaliq script.

All demo caption text is invented sample text, not real video transcripts. Restore them anytime from Dashboard → "Restore demo projects".

## Run it (local only)

```bash
cd caption-wave-local
npm install
npm run dev      # dev server
npm run build    # production build -> dist/
npm run preview  # serve the build locally
node scripts/verify.mjs   # verification checks (see below)
```

## Where your data lives (vibe-coder rules)

- **Data storage:** browser `localStorage` only — projects under `captionwave.projects.v1`, settings under `captionwave.settings.v1`. No database, no server, no cloud sync.
- **Encryption:** none needed — data never leaves the device. Videos are read via `URL.createObjectURL` in-memory; nothing is uploaded (the only network calls are to `api.groq.com`, and only when you press Transcribe / Suggest hook with your own key).
- **Auth:** none — single-user local app. There are no accounts, no sessions, no login.
- **API keys:** entered by you in Settings, stored in `localStorage` only, sent only as a `Bearer` header to Groq. No key is ever hardcoded in code (the verifier greps for `gsk_…`).
- **Security notes:** no backend to inject into (no SQL at all); all rendering is React-escaped; the Groq key is visible to anyone with access to your browser profile — treat it like a password and use Groq's key restrictions. Export uses the browser's own MediaRecorder/canvas APIs.
- **Scale:** built for one creator on one machine. localStorage caps at ~5 MB, so it comfortably holds dozens of caption projects (video files themselves are never stored, only referenced while the tab is open). For 1,000–10,000 users this would need a hosted backend, accounts, and a transcription queue — that is a future hosted version, not this local build.
- **Backups / disaster recovery:** export your projects as SRT/VTT regularly; there is no cloud backup in the local build. "Clear all local data" in Settings wipes everything — use it deliberately.
- **Error handling:** every Groq call surfaces its HTTP error in the status bar and falls back to manual captions / offline hook templates, so a missing or bad key never blocks editing.

## Verification

`scripts/verify.mjs` runs real checks (no stubs): demo data present, word-timestamp grouping, SRT/VTT round-trips, all 11 styles render (CSS classes present), Devin Jatho defaults + 3-words-per-line grouping + canvas glow code, export function present, settings key storage, no hardcoded API key, README coverage. Run it — it must print all-pass before any deploy.

Headless screenshots live in `verification/` (Dashboard, Editor, Preview with captions, Templates/Styles, Settings).
