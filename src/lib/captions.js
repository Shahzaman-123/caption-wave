// CaptionWave core: SRT/VTT parse+export, word grouping, styles, templates, demo data.
// All demo caption text is invented/sample data for demonstration only.

// Creator styles first (the viral talking-head looks), then the 8 classic styles.
export const CREATOR_STYLES = ['devin-jatho', 'crazy', 'aura-glow'];

export const STYLES = [
  { id: 'devin-jatho', name: 'Devin Jatho', desc: 'The viral creator look — Montserrat Black caps, red glow' },
  { id: 'crazy', name: 'Crazy', desc: 'High-energy kinetic words — big pops, tilts, punchy highlight' },
  { id: 'aura-glow', name: 'Aura Glow', desc: 'Soft colourful glow — cyan/violet/pink halo, gentle pulse' },
  { id: 'karaoke', name: 'Karaoke Highlight', desc: 'Active word turns highlight colour' },
  { id: 'pop', name: 'Pop', desc: 'Active word pops in with a scale bounce' },
  { id: 'bounce', name: 'Bounce', desc: 'Active word bounces down from above' },
  { id: 'typewriter', name: 'Typewriter', desc: 'Active word gets a blinking caret' },
  { id: 'neon', name: 'Neon Glow', desc: 'Active word glows like a neon sign' },
  { id: 'slide-up', name: 'Slide Up', desc: 'Active word slides up into place' },
  { id: 'zoom', name: 'Zoom', desc: 'Active word zooms in from large' },
  { id: 'minimal', name: 'Minimal', desc: 'Clean bold active word, no motion' },
];

// Per-style defaults for new projects / templates. For Devin Jatho the
// highlight colour IS the glow colour (red #ff2a2a by default, adjustable).
export const STYLE_DEFAULTS = {
  'devin-jatho': { fontSize: 44, color: '#ffffff', highlight: '#ff2a2a', bg: 'transparent', position: 'center', stroke: 0 },
  'crazy': { fontSize: 48, color: '#ffffff', highlight: '#facc15', bg: 'transparent', position: 'center', stroke: 4 },
  'aura-glow': { fontSize: 40, color: '#ffffff', highlight: '#c084fc', bg: 'transparent', position: 'center', stroke: 0 },
  'karaoke': { fontSize: 40, color: '#ffffff', highlight: '#facc15', bg: 'rgba(0,0,0,0.55)', position: 'center', stroke: 3 },
};

// Devin Jatho is the default for Latin-script projects; Urdu (Nastaliq) keeps karaoke.
export function defaultStyle(language) { return language === 'ur' ? 'karaoke' : 'devin-jatho'; }
export function defaultSettingsFor(style) {
  return STYLE_DEFAULTS[style] || { fontSize: 40, color: '#ffffff', highlight: '#facc15', bg: 'rgba(0,0,0,0.55)', position: 'center', stroke: 3 };
}

// Group words into lines of `perLine`, capped at `maxLines` (Devin Jatho: 3 per line, max 2).
export function groupWords(words, perLine = 3, maxLines = 2) {
  const lines = [];
  for (let i = 0; i < words.length && lines.length < maxLines; i += perLine) {
    lines.push(words.slice(i, i + perLine));
  }
  return lines;
}

export const TEMPLATES = [
  { id: 'devin-jatho', name: 'Devin Jatho', desc: 'The viral creator look — Montserrat Black caps, red glow, 3 words per line', style: 'devin-jatho', fontSize: 44, color: '#ffffff', highlight: '#ff2a2a', bg: 'transparent', position: 'center', stroke: 0, language: 'en' },
  { id: 'crazy', name: 'Crazy', desc: 'High-energy kinetic words for hype clips', style: 'crazy', fontSize: 48, color: '#ffffff', highlight: '#facc15', bg: 'transparent', position: 'center', stroke: 4, language: 'en' },
  { id: 'aura-glow', name: 'Aura Glow', desc: 'Soft colourful glow for calm / aesthetic clips', style: 'aura-glow', fontSize: 40, color: '#ffffff', highlight: '#c084fc', bg: 'transparent', position: 'center', stroke: 0, language: 'en' },
  { id: 'podcast', name: 'Podcast', desc: 'Calm, readable, bottom captions', style: 'karaoke', fontSize: 28, color: '#ffffff', highlight: '#facc15', bg: 'rgba(0,0,0,0.65)', position: 'bottom', stroke: 2, language: 'en' },
  { id: 'reels', name: 'Reels', desc: 'Big punchy centre captions for vertical video', style: 'pop', fontSize: 44, color: '#ffffff', highlight: '#facc15', bg: 'transparent', position: 'center', stroke: 3, language: 'en' },
  { id: 'tutorial', name: 'Tutorial', desc: 'Clear minimal captions, easy to follow', style: 'minimal', fontSize: 26, color: '#111827', highlight: '#7c3aed', bg: 'rgba(255,255,255,0.85)', position: 'bottom', stroke: 0, language: 'en' },
  { id: 'urdu-nastaliq', name: 'Urdu Nastaliq', desc: 'RTL Urdu in Noto Nastaliq, centre', style: 'karaoke', fontSize: 34, color: '#ffffff', highlight: '#4ade80', bg: 'rgba(0,0,0,0.6)', position: 'center', stroke: 2, language: 'ur' },
  { id: 'roman-urdu', name: 'Roman Urdu Reels', desc: 'Roman Urdu, big pop words for TikTok/Reels', style: 'bounce', fontSize: 42, color: '#ffffff', highlight: '#f472b6', bg: 'transparent', position: 'center', stroke: 3, language: 'roman-ur' },
  { id: 'neon-night', name: 'Neon Night', desc: 'Glowing neon for music / night clips', style: 'neon', fontSize: 40, color: '#e0f2fe', highlight: '#22d3ee', bg: 'transparent', position: 'center', stroke: 0, language: 'en' },
];

export const LANGUAGES = [
  { id: 'en', name: 'English', dir: 'ltr' },
  { id: 'ur', name: 'Urdu (اردو)', dir: 'rtl' },
  { id: 'roman-ur', name: 'Roman Urdu', dir: 'ltr' },
];

export const HOOK_FALLBACKS = [
  'Stop scrolling — this one is for you.',
  'Nobody tells you this about {topic}…',
  'I tried {topic} for 30 days. Here is what happened.',
  '3 mistakes in {topic} that cost you money.',
  'POV: you finally understand {topic}.',
];

export function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }

export function fmtTime(s) {
  s = Math.max(0, Number(s) || 0);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60), ms = Math.floor((s % 1) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}
export function fmtVtt(s) { return fmtTime(s).replace(',', '.'); }
export function parseTime(t) {
  const m = String(t).trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/);
  if (!m) return null;
  return (+m[1] || 0) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000;
}

// Group flat Whisper words into caption segments (new segment on >0.8s gap or >6 words)
export function wordsToSegments(words) {
  const segs = []; let cur = null;
  for (const w of words) {
    const word = { text: String(w.word || '').trim(), start: +w.start, end: +w.end };
    if (!word.text || Number.isNaN(word.start)) continue;
    if (!cur || word.start - cur.words[cur.words.length - 1].end > 0.8 || cur.words.length >= 6) {
      cur = { id: uid(), start: word.start, end: word.end, words: [word] };
      segs.push(cur);
    } else { cur.words.push(word); cur.end = word.end; }
  }
  return segs;
}

export function segmentsToSrt(segments) {
  return segments.map((s, i) => {
    const text = s.words.map(w => w.text).join(' ');
    return `${i + 1}\n${fmtTime(s.start)} --> ${fmtTime(s.end)}\n${text}`;
  }).join('\n\n') + (segments.length ? '\n' : '');
}
export function segmentsToVtt(segments) {
  return 'WEBVTT\n\n' + segments.map(s => {
    const text = s.words.map(w => w.text).join(' ');
    return `${fmtVtt(s.start)} --> ${fmtVtt(s.end)}\n${text}`;
  }).join('\n\n') + (segments.length ? '\n' : '');
}

// Parse SRT/VTT text -> segments with evenly-spread word timings (word-level when re-timed by Whisper)
export function parseCaptions(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '').replace(/^WEBVTT.*$/m, '');
  const blocks = clean.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  const segs = [];
  for (const block of blocks) {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    const timeIdx = lines.findIndex(l => l.includes('-->'));
    if (timeIdx < 0) continue;
    const [a, b] = lines[timeIdx].split('-->').map(x => x.trim());
    const start = parseTime(a), end = parseTime(b);
    if (start == null || end == null || end <= start) continue;
    const captionText = lines.slice(timeIdx + 1).join(' ');
    const parts = captionText.split(/\s+/).filter(Boolean);
    if (!parts.length) continue;
    const dur = (end - start) / parts.length;
    segs.push({ id: uid(), start, end, words: parts.map((t, i) => ({ text: t, start: start + i * dur, end: start + (i + 1) * dur })) });
  }
  return segs.sort((x, y) => x.start - y.start);
}

export function activeSegment(segments, t) {
  return segments.find(s => t >= s.start && t <= s.end) || null;
}
export function activeWordIndex(segment, t) {
  if (!segment) return -1;
  const i = segment.words.findIndex(w => t >= w.start && t <= w.end);
  if (i >= 0) return i;
  // between words: last word already started
  let last = -1;
  segment.words.forEach((w, idx) => { if (t >= w.start) last = idx; });
  return last;
}

export function makeSegment(text, start, durPerWord = 0.45) {
  const parts = String(text || 'New caption').split(/\s+/).filter(Boolean);
  return { id: uid(), start, end: start + parts.length * durPerWord, words: parts.map((t, i) => ({ text: t, start: start + i * durPerWord, end: start + (i + 1) * durPerWord })) };
}

function demoWords(text, start, durPerWord = 0.42) {
  return makeSegment(text, start, durPerWord);
}

// ---- Demo projects (invented/sample caption text) ----
export function demoProjects() {
  const en = {
    id: 'demo-en', name: 'Demo — English Talking Head (sample)', language: 'en',
    style: 'devin-jatho', fontSize: 44, color: '#ffffff', highlight: '#ff2a2a', bg: 'transparent', position: 'center', stroke: 0,
    createdAt: Date.now(), videoName: 'No video yet — upload one to preview',
    segments: [
      demoWords('Welcome back to the channel, today we build something real.', 0.0),
      demoWords('Most caption tools charge you every single month.', 3.4),
      demoWords('But word by word captions should be simple, fast and yours.', 6.6),
      demoWords('Upload a video, transcribe it, style it, export it. Done.', 10.2),
    ],
  };
  const roman = {
    id: 'demo-roman-ur', name: 'Demo — Roman Urdu Reels (sample)', language: 'roman-ur',
    style: 'crazy', fontSize: 48, color: '#ffffff', highlight: '#f472b6', bg: 'transparent', position: 'center', stroke: 4,
    createdAt: Date.now(), videoName: 'No video yet — upload one to preview',
    segments: [
      demoWords('Assalam o Alaikum dosto, aaj hum captions banayenge.', 0.0),
      demoWords('Ye tool Urdu aur Roman Urdu dono ko support karta hai.', 3.6),
      demoWords('Video upload karo, transcribe karo, style lagao, export karo.', 7.0),
      demoWords('Bas itna sa kaam hai, aur video ready hai.', 10.6),
    ],
  };
  const urdu = {
    id: 'demo-ur', name: 'Demo — Urdu Nastaliq (sample)', language: 'ur',
    style: 'karaoke', fontSize: 32, color: '#ffffff', highlight: '#4ade80', bg: 'rgba(0,0,0,0.6)', position: 'center', stroke: 2,
    createdAt: Date.now(), videoName: 'No video yet — upload one to preview',
    segments: [
      demoWords('السلام علیکم دوستو، آج ہم کیپشن بنائیں گے۔', 0.0, 0.6),
      demoWords('یہ ٹول اردو اور رومن اردو دونوں کو سپورٹ کرتا ہے۔', 3.8, 0.6),
      demoWords('ویڈیو اپلوڈ کریں، ٹرانسکرائب کریں، اسٹائل لگائیں۔', 7.4, 0.6),
    ],
  };
  return [en, roman, urdu];
}

export const PROJECTS_KEY = 'captionwave.projects.v1';
export const SETTINGS_KEY = 'captionwave.settings.v1';

// One-time migration (Dec 2026): demo projects saved with the old defaults
// (pop / bounce) are upgraded to the new creator defaults — but only if the
// user never changed the style themselves, so a deliberate choice is never reset.
const OLD_DEMO_STYLE = { 'demo-en': 'pop', 'demo-roman-ur': 'bounce' };
export function migrateDemoStyles(list) {
  const fresh = Object.fromEntries(demoProjects().map(d => [d.id, d]));
  return list.map(p => {
    const f = fresh[p.id];
    if (!f || OLD_DEMO_STYLE[p.id] !== p.style) return p;
    return { ...p, style: f.style, fontSize: f.fontSize, color: f.color, highlight: f.highlight, bg: f.bg, position: f.position, stroke: f.stroke };
  });
}

export function loadProjects() {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (raw) { const p = JSON.parse(raw); if (Array.isArray(p) && p.length) return migrateDemoStyles(p); }
  } catch { /* ignore */ }
  const demos = demoProjects();
  try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(demos)); } catch { /* ignore */ }
  return demos;
}
export function saveProjects(list) { try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(list)); } catch { /* ignore */ } }
export function loadSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch { return {}; }
}
export function saveSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ } }
