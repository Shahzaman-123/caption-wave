import { useEffect, useMemo, useRef, useState } from 'react';
import {
  STYLES, TEMPLATES, LANGUAGES, PROJECTS_KEY, SETTINGS_KEY, CREATOR_STYLES, STYLE_DEFAULTS,
  loadProjects, saveProjects, loadSettings, saveSettings,
  segmentsToSrt, segmentsToVtt, parseCaptions, activeSegment, activeWordIndex,
  makeSegment, uid, demoProjects, groupWords, defaultStyle, defaultSettingsFor,
} from './lib/captions.js';
import { groqTranscribe, groqSuggestHook, groqTestKey } from './lib/groq.js';

// Font weight / family per caption style (creator styles use Montserrat Black 900).
const styleWeight = (style) => (style === 'aura-glow' ? 800 : CREATOR_STYLES.includes(style) ? 900 : 700);
const styleFontFamily = (style) => (CREATOR_STYLES.includes(style) ? "'Montserrat','Arial Black',sans-serif" : undefined);
// Devin Jatho + Aura Glow have NO outline by spec (separation is the glow); Crazy keeps its punch stroke.
const styleStroke = (project, scale = 1) => (project.style === 'devin-jatho' || project.style === 'aura-glow' ? 'none' : (project.stroke ? `${project.stroke * scale}px rgba(0,0,0,0.85)` : 'none'));

function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function CaptionOverlay({ project, time, scale = 1 }) {
  const seg = activeSegment(project.segments, time);
  const lang = LANGUAGES.find(l => l.id === project.language) || LANGUAGES[0];
  const pos = project.position === 'top' ? 'top:6%' : project.position === 'center' ? 'top:42%' : 'bottom:8%';
  const [posProp, posVal] = pos.split(':');
  if (!seg) return <div className="absolute inset-x-0 text-center" style={{ [posProp]: posVal }}><span className="text-white/40 text-sm">— captions appear here during playback —</span></div>;
  const ai = activeWordIndex(seg, time);
  // Creator styles (Devin Jatho / Crazy / Aura Glow): 3 words per line, max 2 lines.
  const lines = CREATOR_STYLES.includes(project.style) ? groupWords(seg.words, 3, 2) : [seg.words];
  let gi = -1;
  return (
    <div className="absolute inset-x-0 px-3 text-center pointer-events-none" style={{ [posProp]: posVal }}>
      <div
        className={`inline-block px-3 py-1 rounded-lg cw-style-${project.style} ${project.language === 'ur' ? 'font-urdu' : ''}`}
        dir={lang.dir}
        style={{
          '--cw-hl': project.highlight, fontSize: Math.round(project.fontSize * scale),
          color: project.color, background: project.bg,
          WebkitTextStroke: styleStroke(project, scale),
          paintOrder: 'stroke fill', lineHeight: project.language === 'ur' ? 2 : 1.25,
          fontWeight: styleWeight(project.style), fontFamily: styleFontFamily(project.style),
        }}
      >
        {lines.map((line, li) => (
          <div key={li}>
            {line.map((w) => { gi++; const i = gi; return (
              <span key={i} className={`cw-word ${i === ai ? 'cw-active' : i < ai ? 'cw-past' : ''}`}>{w.text}</span>
            ); })}
          </div>
        ))}
      </div>
    </div>
  );
}

// Ensure Montserrat (900/800) is loaded before canvas export draws with it;
// falls back to Arial Black if the font never arrives (e.g. offline).
async function ensureCaptionFonts() {
  try {
    await Promise.race([
      Promise.all([document.fonts.load('900 88px Montserrat'), document.fonts.load('800 88px Montserrat')]),
      new Promise(r => setTimeout(r, 3000)),
    ]);
  } catch { /* Arial Black fallback in the font stack */ }
}

// Creator-style caption drawing on canvas: grouped lines (3 words/line, max 2),
// Montserrat Black caps, fluorescent halo glow, 160ms fade-in, gentle float,
// spoken word pops (scale 1.08–1.25) with a brighter glow. Same look as the DOM preview.
function drawCreatorCaption(ctx, project, seg, t, W, H) {
  const style = project.style;
  const caps = style === 'devin-jatho' || style === 'crazy';
  const baseFs = Math.round(project.fontSize * (W / 540)); // 44 -> 88px on a 1080-wide video
  const glow = project.highlight || '#ff2a2a';
  const weight = style === 'aura-glow' ? 800 : 900;
  const ai = activeWordIndex(seg, t);
  const lines = groupWords(seg.words, 3, 2).map(line => line.map(w => ({ ...w, text: caps ? w.text.toUpperCase() : w.text })));
  const yBase = project.position === 'top' ? H * 0.12 : project.position === 'center' ? H * 0.48 : H * 0.88;
  const floatY = Math.sin((t * Math.PI * 2) / 3) * baseFs * 0.06; // slow gentle float, 3s period
  const lineH = baseFs * 1.18;
  const fontFor = (fs) => `${weight} ${Math.round(fs)}px Montserrat, 'Arial Black', sans-serif`;
  const wordFs = (globalIdx) => {
    if (globalIdx !== ai) return baseFs;
    return baseFs * (style === 'crazy' ? 1.25 : style === 'devin-jatho' ? 1.12 : 1.08);
  };
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let gi = 0;
  const measured = lines.map(line => {
    const items = line.map(w => {
      const fs = wordFs(gi); gi++;
      ctx.font = fontFor(fs);
      return { ...w, fs, w: ctx.measureText(w.text).width };
    });
    const gap = baseFs * 0.28;
    const total = items.reduce((a, b) => a + b.w, 0) + gap * (items.length - 1);
    return { items, total, gap };
  });
  const haloPass = (text, fs, color, blur, alpha) => {
    ctx.save(); ctx.globalAlpha = alpha; ctx.shadowColor = color; ctx.shadowBlur = blur;
    ctx.fillStyle = color; ctx.fillText(text, 0, 0); ctx.restore();
  };
  lines.forEach((line, li) => {
    const y = yBase + floatY + (li - (lines.length - 1) / 2) * lineH;
    let x = (W - measured[li].total) / 2;
    let idx = 0; for (let k = 0; k < li; k++) idx += lines[k].length;
    measured[li].items.forEach((item) => {
      const myIdx = idx; idx++;
      const isActive = myIdx === ai;
      // fade-in ~160ms as the word is spoken; upcoming words sit dimmed so the line stays stable
      const alpha = t < item.start ? 0.4 : 0.4 + 0.6 * Math.min(1, (t - item.start) / 0.16);
      const fs = item.fs;
      const cx = x + item.w / 2;
      ctx.save(); ctx.globalAlpha = alpha; ctx.font = fontFor(fs);
      ctx.translate(cx, y);
      if (style === 'crazy') ctx.rotate(isActive ? -0.05 : (myIdx % 2 === 0 ? -0.035 : 0.035));
      // depth pass — dark offset for the bevel/emboss feel
      ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillText(item.text, 0, fs * 0.05);
      if (style === 'devin-jatho') {
        haloPass(item.text, fs, glow, fs * 0.55, 0.55);
        haloPass(item.text, fs, glow, fs * 0.28, 0.8);
        if (isActive) haloPass(item.text, fs, glow, fs * 0.75, 0.9); // brighter glow on the spoken word
        haloPass(item.text, fs, glow, fs * 0.12, 1);
      } else if (style === 'crazy') {
        haloPass(item.text, fs, glow, fs * 0.3, 0.8);
      } else { // aura-glow: soft multi-colour halo
        haloPass(item.text, fs, '#22d3ee', fs * 0.5, 0.7);
        haloPass(item.text, fs, '#a78bfa', fs * 0.35, 0.7);
        if (isActive) haloPass(item.text, fs, '#a78bfa', fs * 0.6, 0.9);
        haloPass(item.text, fs, '#f472b6', fs * 0.2, 0.8);
      }
      if (style === 'crazy') { // punch stroke, then core
        ctx.lineWidth = Math.max(2, fs * 0.1); ctx.strokeStyle = 'rgba(0,0,0,0.9)';
        ctx.strokeText(item.text, 0, 0);
        ctx.shadowBlur = 0; ctx.fillStyle = isActive ? glow : project.color; ctx.fillText(item.text, 0, 0);
      } else { // core with a light-sheen gradient (CC Light Sweep feel)
        const g = ctx.createLinearGradient(0, -fs * 0.5, 0, fs * 0.5);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#ffffff'); g.addColorStop(1, '#e9e9e9');
        ctx.shadowBlur = 0;
        if (style === 'devin-jatho') { // WEIGHT FIX 11 Dec: same-colour stroke fattens the
          ctx.lineWidth = fs * 0.07; ctx.lineJoin = 'round'; // glyphs, matching the CSS preview
          ctx.strokeStyle = project.color || '#ffffff';
          ctx.strokeText(item.text, 0, 0);
        }
        ctx.fillStyle = g; ctx.fillText(item.text, 0, 0);
      }
      ctx.restore();
      x += item.w + measured[li].gap;
    });
  });
}

// Export captioned video: draw video frames + captions onto a canvas, record with MediaRecorder.
export async function exportCaptionedVideo(videoEl, project, { vertical = true, onProgress } = {}) {
  if (!videoEl || !videoEl.videoWidth) throw new Error('No video loaded — upload a video first.');
  await ensureCaptionFonts(); // Montserrat 900/800 for creator styles (Arial Black fallback)
  const srcW = videoEl.videoWidth, srcH = videoEl.videoHeight;
  const W = vertical ? 1080 : srcW;
  const H = vertical ? 1920 : srcH;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm', videoBitsPerSecond: 8_000_000 });
  const chunks = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise((resolve, reject) => { rec.onstop = resolve; rec.onerror = reject; });

  const drawFrame = () => {
    const t = videoEl.currentTime;
    // cover-fit the video into the canvas
    const s = Math.max(W / srcW, H / srcH);
    const dw = srcW * s, dh = srcH * s;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(videoEl, (W - dw) / 2, (H - dh) / 2, dw, dh);
    const seg = activeSegment(project.segments, t);
    if (seg && CREATOR_STYLES.includes(project.style)) {
      drawCreatorCaption(ctx, project, seg, t, W, H);
    } else if (seg) {
      const ai = activeWordIndex(seg, t);
      const fs = Math.round(project.fontSize * (W / 540));
      ctx.font = `700 ${fs}px Inter, 'Noto Nastaliq Urdu', sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const words = seg.words.map(w => w.text);
      const y = project.position === 'top' ? H * 0.12 : project.position === 'center' ? H * 0.48 : H * 0.88;
      // measure + draw background box
      const widths = words.map(w => ctx.measureText(w).width);
      const gap = fs * 0.28;
      const total = widths.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
      if (project.bg && project.bg !== 'transparent') {
        ctx.fillStyle = project.bg;
        const pad = fs * 0.45;
        ctx.fillRect((W - total) / 2 - pad, y - fs * 0.75, total + pad * 2, fs * 1.5);
      }
      let x = (W - total) / 2;
      words.forEach((w, i) => {
        const wW = widths[i];
        ctx.lineWidth = Math.max(2, project.stroke * 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.fillStyle = i === ai ? project.highlight : project.color;
        ctx.strokeText(w, x + wW / 2, y);
        ctx.fillText(w, x + wW / 2, y);
        x += wW + gap;
      });
    }
    if (onProgress) onProgress(t, videoEl.duration || 0);
  };

  videoEl.currentTime = 0;
  await videoEl.play().catch(() => {});
  rec.start(200);
  await new Promise(resolve => {
    const tick = () => { drawFrame(); if (!videoEl.paused && !videoEl.ended) requestAnimationFrame(tick); else resolve(); };
    requestAnimationFrame(tick);
    videoEl.onended = () => resolve();
  });
  if (rec.state !== 'inactive') rec.stop();
  await done;
  videoEl.pause();
  return new Blob(chunks, { type: 'video/webm' });
}

const emptyProject = (language = 'en') => {
  const style = defaultStyle(language); // Devin Jatho by default (karaoke for Urdu)
  const d = defaultSettingsFor(style);
  return {
    id: uid(), name: 'Untitled project', language,
    style, fontSize: d.fontSize, color: d.color,
    highlight: d.highlight, bg: d.bg, position: d.position, stroke: d.stroke,
    createdAt: Date.now(), videoName: 'No video yet — upload one to preview', segments: [],
  };
};

export default function App() {
  const [projects, setProjects] = useState(() => loadProjects());
  const [currentId, setCurrentId] = useState(() => (loadProjects()[0] || {}).id);
  const [view, setView] = useState(() => {
    const h = (window.location.hash || '').replace('#', '');
    return ['dashboard', 'editor', 'styles', 'settings'].includes(h) ? h : 'dashboard';
  }); // dashboard | editor | styles | settings — deep-linkable via #editor etc.
  const [settings, setSettings] = useState(() => loadSettings());
  const [videoUrl, setVideoUrl] = useState('');
  const [videoFile, setVideoFile] = useState(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [status, setStatus] = useState('');
  const [hookTopic, setHookTopic] = useState('');
  const [hookResult, setHookResult] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [verticalExport, setVerticalExport] = useState(true);
  const [keyInput, setKeyInput] = useState(() => (loadSettings().groqKey || ''));
  const [keyTest, setKeyTest] = useState('');
  const videoRef = useRef(null);

  const project = useMemo(() => projects.find(p => p.id === currentId) || projects[0], [projects, currentId]);

  useEffect(() => { saveProjects(projects); }, [projects]);
  useEffect(() => { saveSettings(settings); }, [settings]);

  const updateProject = (patch) => setProjects(ps => ps.map(p => p.id === project.id ? { ...p, ...patch } : p));
  const updateSegments = (segments) => updateProject({ segments });

  const openProject = (id) => { setCurrentId(id); setView('editor'); setTime(0); setVideoUrl(''); setVideoFile(null); };
  const newProject = (language = 'en') => {
    const p = emptyProject(language);
    setProjects(ps => [p, ...ps]); setCurrentId(p.id); setView('editor'); setStatus('New project created — upload a video or add captions manually.');
  };
  const deleteProject = (id) => {
    if (!window.confirm('Delete this project?')) return;
    setProjects(ps => { const rest = ps.filter(p => p.id !== id); if (currentId === id && rest[0]) setCurrentId(rest[0].id); return rest; });
  };
  const duplicateProject = (p) => {
    const copy = { ...p, id: uid(), name: p.name + ' (copy)', segments: p.segments.map(s => ({ ...s, id: uid(), words: s.words.map(w => ({ ...w })) })) };
    setProjects(ps => [copy, ...ps]);
  };
  const resetDemo = () => { const d = demoProjects(); setProjects(d); setCurrentId(d[0].id); setStatus('Demo projects restored.'); };

  const onVideoFile = (f) => {
    if (!f) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoFile(f); setVideoUrl(URL.createObjectURL(f));
    updateProject({ videoName: f.name }); setTime(0); setStatus(`Loaded “${f.name}”.`);
  };

  const transcribe = async () => {
    if (!videoFile) { setStatus('Upload a video first — Whisper transcribes the video file.'); return; }
    if (!settings.groqKey) { setStatus('No Groq API key in Settings — add one, or use manual captions / SRT import below.'); return; }
    try {
      setStatus('Transcribing with Groq Whisper (openai/whisper-large-v3)…');
      const { segments, text, language } = await groqTranscribe(videoFile, settings.groqKey, setStatus);
      updateSegments(segments);
      if (language && language !== 'en' && project.language === 'en') updateProject({ language: language.startsWith('ur') ? 'ur' : 'en' });
      setStatus(`Transcribed ${segments.length} segments (${text.slice(0, 60)}…). Edit any word below.`);
    } catch (e) { setStatus(`Transcription failed: ${e.message}`); }
  };

  const suggestHook = async () => {
    setStatus('Asking Groq for a hook caption…');
    const r = await groqSuggestHook(settings.groqKey, hookTopic || project.name, project.language);
    setHookResult(r); setStatus(`Hook ready (${r.source}).`);
  };

  const doExportVideo = async () => {
    const v = videoRef.current;
    if (!v || !videoUrl) { setStatus('Upload a video first — export needs a video to burn captions onto.'); return; }
    try {
      setExporting(true); setExportProgress(0);
      const blob = await exportCaptionedVideo(v, project, { vertical: verticalExport, onProgress: (t, d) => setExportProgress(d ? Math.round((t / d) * 100) : 0) });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `${project.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-captioned.webm`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      setStatus(`Exported captioned video (${(blob.size / 1024 / 1024).toFixed(1)} MB, webm, ${verticalExport ? '1080×1920 vertical' : 'source size'}).`);
    } catch (e) { setStatus(`Export failed: ${e.message}`); }
    finally { setExporting(false); }
  };

  const onImportCaptions = async (f) => {
    if (!f) return;
    const text = await f.text();
    const segs = parseCaptions(text);
    if (!segs.length) { setStatus('Could not parse that file — import an .srt or .vtt file.'); return; }
    updateSegments(segs); setStatus(`Imported ${segs.length} segments from ${f.name}.`);
  };

  const applyTemplate = (t) => {
    updateProject({ style: t.style, fontSize: t.fontSize, color: t.color, highlight: t.highlight, bg: t.bg, position: t.position, language: t.language });
    setStatus(`Template “${t.name}” applied.`);
  };

  const addSegmentFromText = (text) => {
    const start = project.segments.length ? Math.max(...project.segments.map(s => s.end)) + 0.3 : 0;
    updateSegments([...project.segments, makeSegment(text, start)]);
  };

  if (!project) return <div className="p-8">No projects — <button className="underline" onClick={resetDemo}>restore demo projects</button></div>;

  const seg = activeSegment(project.segments, time);

  // Live style-preview card for the Templates & Styles page (grouped lines for creator styles).
  const styleCard = (s) => {
    const previewWords = ['Watch', 'this', 'word', 'light', 'up'];
    const lines = CREATOR_STYLES.includes(s.id) ? groupWords(previewWords.map(w => ({ text: w })), 3, 2) : [previewWords.map(w => ({ text: w }))];
    const hl = STYLE_DEFAULTS[s.id]?.highlight || '#facc15';
    let gi = -1;
    return (
      <div key={s.id} className="bg-black rounded-xl p-4 relative overflow-hidden min-h-28">
        <span className="absolute top-2 left-3 text-white/60 text-xs font-semibold">{s.name} — {s.desc}</span>
        {s.id === 'devin-jatho' && <span className="absolute top-2 right-3 bg-red-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full">★ Featured</span>}
        <div className={`absolute inset-x-0 top-9 bottom-0 flex flex-col items-center justify-center cw-style-${s.id}`}>
          <span style={{ '--cw-hl': hl, fontSize: 30, color: '#fff', fontWeight: styleWeight(s.id), fontFamily: styleFontFamily(s.id) }}>
            {lines.map((line, li) => (
              <div key={li}>
                {line.map((w) => { gi++; const i = gi; return (
                  <span key={w.text} className={`cw-word ${i === 2 ? 'cw-active' : ''}`}>{w.text}</span>
                ); })}
              </div>
            ))}
          </span>
        </div>
        <button onClick={() => { updateProject({ style: s.id, ...(STYLE_DEFAULTS[s.id] || {}) }); setView('editor'); }} className="absolute bottom-2 right-2 bg-white/90 text-xs font-semibold px-2 py-1 rounded">Use this style</button>
      </div>
    );
  };

  return (
    <div className="min-h-screen">
      <header className="bg-white border-b sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🌊</span>
            <div>
              <div className="font-black text-xl leading-none">CaptionWave</div>
              <div className="text-xs text-gray-500">Word-by-word captions — English · Urdu · Roman Urdu</div>
            </div>
          </div>
          <nav className="ml-auto flex gap-1 flex-wrap">
            {['dashboard', 'editor', 'styles', 'settings'].map(v => (
              <button key={v} onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-full text-sm font-semibold capitalize ${view === v ? 'bg-violet-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
                {v === 'styles' ? 'Templates & Styles' : v}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {status && <div className="mb-4 bg-violet-50 border border-violet-200 text-violet-900 text-sm rounded-lg px-4 py-2">{status}</div>}

        {view === 'dashboard' && (
          <section>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <h1 className="text-2xl font-black">Your projects</h1>
              <span className="text-sm text-gray-500">{projects.length} saved locally (localStorage only)</span>
              <div className="ml-auto flex gap-2">
                <button onClick={() => newProject('en')} className="bg-violet-600 text-white px-4 py-2 rounded-lg font-semibold text-sm">+ New English project</button>
                <button onClick={() => newProject('roman-ur')} className="bg-pink-600 text-white px-4 py-2 rounded-lg font-semibold text-sm">+ New Roman Urdu project</button>
                <button onClick={() => newProject('ur')} className="bg-emerald-600 text-white px-4 py-2 rounded-lg font-semibold text-sm">+ New Urdu project</button>
                <button onClick={resetDemo} className="bg-gray-100 px-3 py-2 rounded-lg text-sm font-semibold">Restore demo projects</button>
              </div>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              {projects.map(p => (
                <article key={p.id} className="bg-white rounded-xl border p-4 shadow-sm">
                  <div className="flex justify-between gap-2">
                    <h2 className="font-bold">{p.name}</h2>
                    <span className="text-xs bg-gray-100 rounded-full px-2 py-0.5 h-fit">{LANGUAGES.find(l => l.id === p.language)?.name || p.language}</span>
                  </div>
                  <p className="text-sm text-gray-500 mt-1">{p.segments.length} caption segments · style: {p.style} · {p.videoName}</p>
                  <p className="text-sm text-gray-700 mt-2 line-clamp-2" dir={p.language === 'ur' ? 'rtl' : 'ltr'}>
                    {p.segments[0] ? p.segments[0].words.map(w => w.text).join(' ') : 'No captions yet.'}
                  </p>
                  <div className="flex gap-2 mt-4">
                    <button onClick={() => openProject(p.id)} className="bg-violet-600 text-white px-3 py-1.5 rounded-lg text-sm font-semibold">Open editor</button>
                    <button onClick={() => duplicateProject(p)} className="bg-gray-100 px-3 py-1.5 rounded-lg text-sm">Duplicate</button>
                    <button onClick={() => deleteProject(p.id)} className="bg-red-50 text-red-600 px-3 py-1.5 rounded-lg text-sm">Delete</button>
                  </div>
                </article>
              ))}
            </div>
            <div className="mt-6 bg-white rounded-xl border p-4">
              <h2 className="font-bold mb-1">Why CaptionWave?</h2>
              <p className="text-sm text-gray-600">Samsaam-style word-by-word captions, but built for Pakistan: real Urdu Nastaliq (RTL) and Roman Urdu captions, Groq Whisper transcription with word-level timestamps, and a one-time local tool — no monthly subscription, no upload to a server. Your videos never leave your browser.</p>
            </div>
          </section>
        )}

        {view === 'editor' && (
          <section className="grid lg:grid-cols-2 gap-6">
            <div>
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <input value={project.name} onChange={e => updateProject({ name: e.target.value })} className="font-bold text-lg border rounded-lg px-3 py-1.5 flex-1 min-w-48" />
                <select value={project.language} onChange={e => updateProject({ language: e.target.value })} className="border rounded-lg px-2 py-2 text-sm">
                  {LANGUAGES.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>

              <label className="block bg-white border-2 border-dashed rounded-xl p-4 text-center cursor-pointer mb-3">
                <span className="text-sm font-semibold text-violet-700">📹 Upload video (mp4 / webm / mov)</span>
                <span className="block text-xs text-gray-500 mt-1">{project.videoName}</span>
                <input type="file" accept="video/*" className="hidden" onChange={e => onVideoFile(e.target.files?.[0])} />
              </label>

              <div className="relative bg-black rounded-xl overflow-hidden aspect-[9/16] max-w-sm mx-auto">
                {videoUrl ? (
                  <video ref={videoRef} src={videoUrl} controls className="w-full h-full object-contain"
                    onTimeUpdate={e => setTime(e.currentTarget.currentTime)}
                    onLoadedMetadata={e => setDuration(e.currentTarget.duration)} />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-white/70 p-6 text-center">
                    {!seg && <span className="text-5xl mb-3">🎬</span>}
                    {!seg && <p className="text-sm">No video yet — upload one to preview captions in sync.</p>}
                    {!seg && <p className="text-xs mt-2 text-white/50">Demo captions below play on a timer — press play on the demo preview.</p>}
                    <button onClick={() => { let t = 0; const iv = setInterval(() => { t += 0.1; setTime(t); if (t > 14) clearInterval(iv); }, 100); }} className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-violet-600 text-white px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap">▶ Play demo captions (no video)</button>
                  </div>
                )}
                {/* caption overlay, always on top of the player */}
                <div className="absolute inset-0 pointer-events-none">
                  <CaptionOverlay project={project} time={time} scale={0.55} />
                </div>
              </div>
              <div className="flex items-center gap-2 mt-2 text-sm text-gray-600">
                <span>{time.toFixed(1)}s / {duration ? duration.toFixed(1) + 's' : '—'}</span>
                {seg && <span className="bg-gray-100 rounded px-2 py-0.5">Now: “{seg.words.map(w => w.text).join(' ')}”</span>}
              </div>

              <div className="bg-white rounded-xl border p-4 mt-4">
                <h3 className="font-bold mb-2">🎙️ Transcribe with Groq Whisper</h3>
                <p className="text-sm text-gray-600 mb-2">Real word-level timestamps via <code>openai/whisper-large-v3</code>. Needs your Groq API key in Settings. Without a key, use manual captions or import SRT/VTT below.</p>
                <button onClick={transcribe} disabled={!videoFile} className="bg-violet-600 text-white px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-40">Transcribe video</button>
                <span className="text-xs text-gray-500 ml-2">{settings.groqKey ? 'Groq key saved ✓' : 'No Groq key — see Settings'}</span>
              </div>

              <div className="bg-white rounded-xl border p-4 mt-4">
                <h3 className="font-bold mb-2">💡 Suggest a hook caption</h3>
                <div className="flex gap-2">
                  <input value={hookTopic} onChange={e => setHookTopic(e.target.value)} placeholder="Video topic, e.g. captions tool" className="border rounded-lg px-3 py-2 text-sm flex-1" />
                  <button onClick={suggestHook} className="bg-pink-600 text-white px-4 py-2 rounded-lg text-sm font-semibold">Suggest hook</button>
                </div>
                {hookResult && (
                  <div className="mt-2 text-sm">
                    <p className="bg-pink-50 rounded-lg px-3 py-2">“{hookResult.hook}” <span className="text-gray-500">({hookResult.source})</span></p>
                    <button onClick={() => { addSegmentFromText(hookResult.hook); setHookResult(null); }} className="mt-2 bg-gray-100 px-3 py-1.5 rounded-lg text-sm font-semibold">+ Add as first caption</button>
                  </div>
                )}
              </div>
            </div>

            <div>
              <div className="bg-white rounded-xl border p-4">
                <div className="flex items-center gap-2 mb-3 flex-wrap">
                  <h3 className="font-bold">Caption editor</h3>
                  <span className="text-xs text-gray-500">{project.segments.length} segments</span>
                  <div className="ml-auto flex gap-2">
                    <button onClick={() => updateSegments([...project.segments, makeSegment('New caption here', project.segments.length ? Math.max(...project.segments.map(s => s.end)) + 0.3 : 0)])} className="bg-gray-100 px-3 py-1.5 rounded-lg text-sm font-semibold">+ Add segment</button>
                    <label className="bg-gray-100 px-3 py-1.5 rounded-lg text-sm font-semibold cursor-pointer">Import SRT/VTT<input type="file" accept=".srt,.vtt" className="hidden" onChange={e => onImportCaptions(e.target.files?.[0])} /></label>
                    <button onClick={() => download(project.name.replace(/[^a-z0-9]+/gi, '-') + '.srt', segmentsToSrt(project.segments))} className="bg-gray-100 px-3 py-1.5 rounded-lg text-sm font-semibold">Export SRT</button>
                    <button onClick={() => download(project.name.replace(/[^a-z0-9]+/gi, '-') + '.vtt', segmentsToVtt(project.segments))} className="bg-gray-100 px-3 py-1.5 rounded-lg text-sm font-semibold">Export VTT</button>
                  </div>
                </div>
                <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                  {project.segments.length === 0 && <p className="text-sm text-gray-500">No captions yet. Transcribe, import SRT/VTT, or add a segment.</p>}
                  {project.segments.map((s, si) => (
                    <div key={s.id} className={`border rounded-lg p-3 ${seg?.id === s.id ? 'border-violet-400 bg-violet-50' : ''}`}>
                      <div className="flex gap-2 items-center mb-2">
                        <span className="text-xs font-bold text-gray-500">#{si + 1}</span>
                        <label className="text-xs">Start <input type="number" step="0.1" min="0" value={s.start} onChange={e => { const v = +e.target.value; updateSegments(project.segments.map(x => x.id === s.id ? { ...x, start: v, words: x.words.map((w, i) => ({ ...w, start: v + i * 0.42, end: v + (i + 1) * 0.42 })) } : x)); }} className="w-16 border rounded px-1 py-0.5" /></label>
                        <label className="text-xs">End <input type="number" step="0.1" min="0" value={s.end} onChange={e => { const v = +e.target.value; updateSegments(project.segments.map(x => x.id === s.id ? { ...x, end: v } : x)); }} className="w-16 border rounded px-1 py-0.5" /></label>
                        <button onClick={() => updateSegments(project.segments.filter(x => x.id !== s.id))} className="ml-auto text-red-600 text-xs font-semibold">Delete</button>
                      </div>
                      <input dir={project.language === 'ur' ? 'rtl' : 'ltr'} value={s.words.map(w => w.text).join(' ')}
                        onChange={e => {
                          const parts = e.target.value.split(/\s+/).filter(Boolean);
                          const per = parts.length ? (s.end - s.start) / parts.length : 0.42;
                          updateSegments(project.segments.map(x => x.id === s.id ? { ...x, words: parts.map((t, i) => ({ text: t, start: s.start + i * per, end: s.start + (i + 1) * per })) } : x));
                        }}
                        className={`w-full border rounded-lg px-3 py-2 text-sm ${project.language === 'ur' ? 'font-urdu' : ''}`} />
                      <div className="flex flex-wrap gap-1 mt-2">
                        {s.words.map((w, wi) => (
                          <span key={wi} className="text-[11px] bg-gray-100 rounded px-1.5 py-0.5" title={`${w.start.toFixed(2)}–${w.end.toFixed(2)}s`}>{w.text} <span className="text-gray-400">{w.start.toFixed(1)}s</span></span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <form className="flex gap-2 mt-3" onSubmit={e => { e.preventDefault(); const t = new FormData(e.target).get('text'); if (String(t).trim()) { addSegmentFromText(String(t)); e.target.reset(); } }}>
                  <input name="text" placeholder="Type a caption line, e.g. Ye video aap ke liye hai…" className="border rounded-lg px-3 py-2 text-sm flex-1" />
                  <button className="bg-violet-600 text-white px-3 py-2 rounded-lg text-sm font-semibold">+ Add caption</button>
                </form>
              </div>

              <div className="bg-white rounded-xl border p-4 mt-4">
                <h3 className="font-bold mb-3">🎨 Style this project</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <label>Animation style
                    <select value={project.style} onChange={e => updateProject({ style: e.target.value })} className="block w-full border rounded-lg px-2 py-2 mt-1">
                      <optgroup label="Creator styles — the viral looks">
                        {STYLES.filter(s => CREATOR_STYLES.includes(s.id)).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </optgroup>
                      <optgroup label="Classic styles">
                        {STYLES.filter(s => !CREATOR_STYLES.includes(s.id)).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </optgroup>
                    </select>
                    {project.style === 'devin-jatho' && <span className="text-xs text-gray-500">Devin Jatho: Montserrat Black caps, 3 words/line — Highlight colour below = glow colour (red by default).</span>}
                  </label>
                  <label>Position
                    <select value={project.position} onChange={e => updateProject({ position: e.target.value })} className="block w-full border rounded-lg px-2 py-2 mt-1">
                      <option value="bottom">Bottom</option><option value="center">Center</option><option value="top">Top</option>
                    </select></label>
                  <label>Font size <input type="range" min="16" max="72" value={project.fontSize} onChange={e => updateProject({ fontSize: +e.target.value })} className="block w-full" /> {project.fontSize}px</label>
                  <label>Stroke <input type="range" min="0" max="6" value={project.stroke} onChange={e => updateProject({ stroke: +e.target.value })} className="block w-full" /> {project.stroke}px</label>
                  <label>Text colour <input type="color" value={project.color} onChange={e => updateProject({ color: e.target.value })} className="block w-full h-9" /></label>
                  <label>Highlight colour <input type="color" value={project.highlight} onChange={e => updateProject({ highlight: e.target.value })} className="block w-full h-9" /></label>
                  <label className="col-span-2">Background box
                    <select value={project.bg} onChange={e => updateProject({ bg: e.target.value })} className="block w-full border rounded-lg px-2 py-2 mt-1">
                      <option value="rgba(0,0,0,0.55)">Dark box</option>
                      <option value="rgba(0,0,0,0.65)">Darker box</option>
                      <option value="rgba(255,255,255,0.85)">Light box</option>
                      <option value="transparent">No box</option>
                    </select></label>
                </div>
              </div>

              <div className="bg-white rounded-xl border p-4 mt-4">
                <h3 className="font-bold mb-2">📤 Export captioned video</h3>
                <p className="text-sm text-gray-600 mb-2">Burns the animated captions onto the video in your browser (canvas + MediaRecorder, webm). No upload to any server.</p>
                <label className="text-sm flex items-center gap-2 mb-3"><input type="checkbox" checked={verticalExport} onChange={e => setVerticalExport(e.target.checked)} /> Vertical 1080×1920 (Reels / TikTok / Shorts) — unchecked = match source size</label>
                <button onClick={doExportVideo} disabled={exporting || !videoUrl} className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-40">
                  {exporting ? `Exporting… ${exportProgress}%` : 'Export captioned video (.webm)'}
                </button>
                {!videoUrl && <span className="text-xs text-gray-500 ml-2">Upload a video first.</span>}
              </div>
            </div>
          </section>
        )}

        {view === 'styles' && (
          <section>
            <h1 className="text-2xl font-black mb-1">Templates &amp; styles</h1>
            <p className="text-sm text-gray-600 mb-4">Click a template to apply it to the current project (“{project.name}”). Click a style to preview it live below.</p>
            <h2 className="font-bold mb-2">Templates</h2>
            <div className="grid md:grid-cols-3 gap-4 mb-6">
              {TEMPLATES.map(t => (
                <article key={t.id} className="bg-white rounded-xl border p-4">
                  <h3 className="font-bold">{t.name}</h3>
                  <p className="text-sm text-gray-600">{t.desc}</p>
                  <p className="text-xs text-gray-500 mt-1">Style: {t.style} · {t.fontSize}px · {t.position} · {LANGUAGES.find(l => l.id === t.language)?.name}</p>
                  <button onClick={() => { applyTemplate(t); setView('editor'); }} className="mt-3 bg-violet-600 text-white px-3 py-1.5 rounded-lg text-sm font-semibold">Apply to current project</button>
                </article>
              ))}
            </div>
            <h2 className="font-bold mb-2">⭐ Creator styles — the viral looks</h2>
            <p className="text-sm text-gray-600 mb-3">Devin Jatho is the default: Montserrat Black caps, a soft red fluorescent halo (no outline), 3 words per line. Change the glow colour from the Highlight colour in the editor.</p>
            <div className="grid md:grid-cols-2 gap-4 mb-6">
              {STYLES.filter(s => CREATOR_STYLES.includes(s.id)).map(styleCard)}
            </div>
            <h2 className="font-bold mb-2">Classic styles — 8 word animations</h2>
            <div className="grid md:grid-cols-2 gap-4">
              {STYLES.filter(s => !CREATOR_STYLES.includes(s.id)).map(styleCard)}
            </div>
          </section>
        )}

        {view === 'settings' && (
          <section className="max-w-2xl">
            <h1 className="text-2xl font-black mb-4">Settings</h1>
            <div className="bg-white rounded-xl border p-4 mb-4">
              <h2 className="font-bold mb-1">Groq API key</h2>
              <p className="text-sm text-gray-600 mb-3">Your key powers Whisper transcription (<code>openai/whisper-large-v3</code>) and hook suggestions (<code>openai/gpt-oss-120b</code>). It is stored only in <strong>your browser's localStorage</strong> — never in code, never sent anywhere except api.groq.com. Get a free key at <a className="text-violet-700 underline" href="https://console.groq.com/keys" target="_blank" rel="noreferrer">console.groq.com/keys</a>.</p>
              <div className="flex gap-2">
                <input type="password" value={keyInput} onChange={e => setKeyInput(e.target.value)} placeholder="gsk_…" className="border rounded-lg px-3 py-2 text-sm flex-1" />
                <button onClick={() => { setSettings(s => ({ ...s, groqKey: keyInput.trim() })); setStatus('Groq API key saved in this browser only.'); }} className="bg-violet-600 text-white px-4 py-2 rounded-lg text-sm font-semibold">Save key</button>
                <button onClick={() => { setKeyInput(''); setSettings(s => ({ ...s, groqKey: '' })); setStatus('Groq API key removed.'); }} className="bg-gray-100 px-4 py-2 rounded-lg text-sm font-semibold">Clear</button>
              </div>
              <div className="flex gap-2 mt-3 items-center">
                <button onClick={async () => { try { const models = await groqTestKey(settings.groqKey || keyInput); setKeyTest(`Key works ✓ — ${models.length} models available, including ${models.includes('openai/whisper-large-v3') ? 'whisper-large-v3 ✓' : 'whisper-large-v3 not listed'}.`); } catch (e) { setKeyTest(`Key check failed: ${e.message}`); } }} className="bg-gray-100 px-3 py-1.5 rounded-lg text-sm font-semibold">Test key</button>
                {keyTest && <span className="text-sm text-gray-700">{keyTest}</span>}
              </div>
              <p className="text-xs text-gray-500 mt-3">Status: {settings.groqKey ? 'key saved in this browser ✓' : 'no key saved — transcription falls back to manual captions / SRT import, hooks use offline templates.'}</p>
            </div>
            <div className="bg-white rounded-xl border p-4 mb-4">
              <h2 className="font-bold mb-1">Your data</h2>
              <p className="text-sm text-gray-600">Projects live in localStorage key <code>{PROJECTS_KEY}</code>; settings in <code>{SETTINGS_KEY}</code>. Nothing is uploaded to a server. <button onClick={() => { localStorage.removeItem(PROJECTS_KEY); localStorage.removeItem(SETTINGS_KEY); setProjects(demoProjects()); setStatus('Local data cleared — demo projects restored.'); }} className="text-red-600 underline font-semibold">Clear all local data</button></p>
            </div>
            <div className="bg-white rounded-xl border p-4">
              <h2 className="font-bold mb-1">About</h2>
              <p className="text-sm text-gray-600">CaptionWave v1.0 — word-by-word animated captions for talking-head videos, with an Urdu / Roman Urdu edge. Local-only single-user app: no accounts, no server, no tracking.</p>
            </div>
          </section>
        )}
      </main>
      <footer className="text-center text-xs text-gray-400 pb-6">CaptionWave — local only · your videos never leave your browser · demo captions are invented sample text</footer>
    </div>
  );
}
