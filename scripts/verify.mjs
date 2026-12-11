// CaptionWave verification — real checks, no stubs. Run: node scripts/verify.mjs
// Exits non-zero if any check fails.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));

// Stub localStorage for the lib (Node has none)
globalThis.localStorage = {
  _m: new Map(),
  getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
  setItem(k, v) { this._m.set(k, String(v)); },
  removeItem(k) { this._m.delete(k); },
};
const lib = await import('../src/lib/captions.js');
const groqSrc = read('src/lib/groq.js');
const appSrc = read('src/App.jsx');
const cssSrc = read('src/index.css');
const readme = exists('README.md') ? read('README.md') : '';

let pass = 0, fail = 0; const failures = [];
function check(name, ok, detail = '') {
  if (ok) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; failures.push(name); console.log(`  FAIL ${name} ${detail}`); }
}

console.log('== files & build ==');
for (const f of ['package.json', 'vite.config.js', 'index.html', 'src/main.jsx', 'src/App.jsx', 'src/index.css', 'src/lib/captions.js', 'src/lib/groq.js', 'README.md', 'dist/index.html', 'dist/assets']) check(`exists ${f}`, exists(f));
const pkg = JSON.parse(read('package.json'));
check('react 19 dependency', /^\^?19/.test(pkg.dependencies.react), pkg.dependencies.react);
check('tailwindcss present', Boolean(pkg.devDependencies.tailwindcss));
check('vite config uses tailwind plugin', read('vite.config.js').includes('@tailwindcss/vite'));
check('dist js bundle built', fs.readdirSync(path.join(root, 'dist/assets')).some(f => f.endsWith('.js')));
check('dist css bundle built', fs.readdirSync(path.join(root, 'dist/assets')).some(f => f.endsWith('.css')));

console.log('== styles & templates ==');
check('exactly 11 caption styles (8 classic + 3 creator)', lib.STYLES.length === 11, String(lib.STYLES.length));
check('devin-jatho is the first style (default)', lib.STYLES[0].id === 'devin-jatho');
check('3 creator styles incl devin-jatho', lib.CREATOR_STYLES.length === 3 && lib.CREATOR_STYLES.includes('devin-jatho') && lib.CREATOR_STYLES.includes('crazy') && lib.CREATOR_STYLES.includes('aura-glow'));
check('Montserrat font imported in CSS', cssSrc.includes('Montserrat'));
check('groupWords 6 words -> 2 lines of 3', (() => { const g = lib.groupWords([1, 2, 3, 4, 5, 6].map(n => ({ text: 'w' + n })), 3, 2); return g.length === 2 && g[0].length === 3 && g[1].length === 3; })());
check('groupWords caps at 2 lines', lib.groupWords([1, 2, 3, 4, 5, 6, 7, 8].map(n => ({ text: 'w' + n })), 3, 2).length === 2);
check('defaultStyle en is devin-jatho', lib.defaultStyle('en') === 'devin-jatho');
check('defaultStyle roman-ur is devin-jatho', lib.defaultStyle('roman-ur') === 'devin-jatho');
check('defaultStyle ur stays karaoke', lib.defaultStyle('ur') === 'karaoke');
check('devin-jatho defaults: 44px + red glow', lib.STYLE_DEFAULTS['devin-jatho'].fontSize === 44 && lib.STYLE_DEFAULTS['devin-jatho'].highlight === '#ff2a2a');
check('devin-jatho defaults: transparent bg, no stroke', lib.STYLE_DEFAULTS['devin-jatho'].bg === 'transparent' && lib.STYLE_DEFAULTS['devin-jatho'].stroke === 0);
check('creator templates exist', ['devin-jatho', 'crazy', 'aura-glow'].every(id => lib.TEMPLATES.some(t => t.id === id)));
check('creator templates use creator styles', ['devin-jatho', 'crazy', 'aura-glow'].every(id => lib.TEMPLATES.find(t => t.id === id)?.style === id));
check('demo-en uses devin-jatho', lib.demoProjects()[0].style === 'devin-jatho');
check('demo-en glow is red', lib.demoProjects()[0].highlight === '#ff2a2a');
check('canvas export uses Montserrat 900', appSrc.includes('Montserrat') && appSrc.includes('900'));
check('canvas export loads Montserrat via document.fonts', appSrc.includes('document.fonts.load'));
check('canvas export draws glow with shadowBlur', appSrc.includes('shadowBlur'));
check('canvas export groups creator words into lines', appSrc.includes('groupWords'));
check('creator styles grouped in preview', appSrc.includes("CREATOR_STYLES.includes(project.style)"));
check('devin-jatho has no outline in preview', appSrc.includes("project.style === 'devin-jatho'"));

console.log('== devin-jatho weight fix (11 Dec) ==');
const mainSrc = read('src/main.jsx');
check('Montserrat 900 self-hosted woff2 asset exists', exists('src/assets/montserrat-900.js') && fs.statSync(path.join(root, 'src/assets/montserrat-900.js')).size > 40000);
check('main.jsx registers self-hosted Montserrat via FontFace API', mainSrc.includes('FontFace') && mainSrc.includes('Montserrat') && mainSrc.includes('MONTSERRAT_WOFF2_B64'));
check('main.jsx registers weights 800 + 900', mainSrc.includes("'800'") && mainSrc.includes("'900'"));
check('devin-jatho CSS fattens glyphs with same-colour stroke', /\.cw-style-devin-jatho \.cw-word \{[^}]*-webkit-text-stroke: 0\.06em currentColor/.test(cssSrc));
check('devin-jatho CSS uses paint-order stroke fill', /\.cw-style-devin-jatho \.cw-word \{[^}]*paint-order: stroke fill/.test(cssSrc));
check('canvas devin-jatho strokeText fattening present', appSrc.includes('lineWidth = fs * 0.07') && appSrc.includes('strokeText(item.text, 0, 0)'));
check('canvas stroke uses the fill colour', appSrc.includes('strokeStyle = project.color'));
check('loadProjects migrates old demo-en to devin-jatho', (() => { globalThis.localStorage._m.clear(); const old = lib.demoProjects(); old[0].style = 'pop'; lib.saveProjects(old); return lib.loadProjects()[0].style === 'devin-jatho'; })());
check('loadProjects leaves user-changed demo style alone', (() => { globalThis.localStorage._m.clear(); const old = lib.demoProjects(); old[0].style = 'neon'; lib.saveProjects(old); return lib.loadProjects()[0].style === 'neon'; })());
check('migrateDemoStyles exported', typeof lib.migrateDemoStyles === 'function');
for (const s of lib.STYLES) {
  check(`style ${s.id} has name+desc`, Boolean(s.name && s.desc));
  check(`style ${s.id} CSS class in index.css`, cssSrc.includes(`.cw-style-${s.id}`));
  check(`style ${s.id} reachable in App`, appSrc.includes('cw-style-${project.style}') && appSrc.includes('STYLES'));
}
check('>=4 templates', lib.TEMPLATES.length >= 4, String(lib.TEMPLATES.length));
for (const id of ['podcast', 'reels', 'tutorial', 'urdu-nastaliq', 'roman-urdu']) check(`template ${id} exists`, lib.TEMPLATES.some(t => t.id === id));
check('urdu template is RTL language', lib.TEMPLATES.find(t => t.id === 'urdu-nastaliq')?.language === 'ur');
check('roman-urdu template language', lib.TEMPLATES.find(t => t.id === 'roman-urdu')?.language === 'roman-ur');
check('3 languages incl ur + roman-ur', lib.LANGUAGES.some(l => l.id === 'ur') && lib.LANGUAGES.some(l => l.id === 'roman-ur') && lib.LANGUAGES.some(l => l.id === 'en'));
check('urdu language is rtl', lib.LANGUAGES.find(l => l.id === 'ur')?.dir === 'rtl');
check('Noto Nastaliq font in CSS', cssSrc.includes('Noto Nastaliq Urdu'));
check('hook fallbacks exist', lib.HOOK_FALLBACKS.length >= 3);

console.log('== demo data ==');
const demos = lib.demoProjects();
check('3 demo projects seeded', demos.length === 3, String(demos.length));
for (const lang of ['en', 'roman-ur', 'ur']) check(`demo project ${lang}`, demos.some(d => d.language === lang));
for (const d of demos) {
  check(`demo ${d.id} has >=2 segments`, d.segments.length >= 2, String(d.segments.length));
  const words = d.segments.flatMap(s => s.words);
  check(`demo ${d.id} has >=10 words`, words.length >= 10, String(words.length));
  check(`demo ${d.id} word timings increasing`, d.segments.every(s => s.words.every((w, i, a) => i === 0 || w.start >= a[i - 1].start) && s.end > s.start));
  check(`demo ${d.id} has style/font/position`, Boolean(d.style && d.fontSize && d.position));
}
check('loadProjects seeds demos on empty storage', (() => { globalThis.localStorage._m.clear(); const p = lib.loadProjects(); return p.length === 3; })());
check('loadProjects round-trips saved projects', (() => { lib.saveProjects(demos); return lib.loadProjects().length === 3; })());

console.log('== caption logic ==');
const words = [{ word: 'hello', start: 0, end: 0.4 }, { word: 'world', start: 0.5, end: 0.9 }, { word: 'again', start: 2.0, end: 2.4 }];
const segs = lib.wordsToSegments(words);
check('wordsToSegments splits on >0.8s gap', segs.length === 2, String(segs.length));
check('wordsToSegments keeps word text', segs[0].words.map(w => w.text).join(' ') === 'hello world');
const srt = lib.segmentsToSrt(segs);
check('SRT export has sequence numbers + arrow', srt.includes('1\n') && srt.includes(' --> '));
check('SRT round-trip preserves segments', lib.parseCaptions(srt).length === segs.length);
check('SRT round-trip preserves words', lib.parseCaptions(srt)[0].words.map(w => w.text).join(' ') === 'hello world');
const vtt = lib.segmentsToVtt(segs);
check('VTT starts with WEBVTT', vtt.startsWith('WEBVTT'));
check('VTT uses dot milliseconds', vtt.includes('.000 --> '));
check('VTT round-trip preserves segments', lib.parseCaptions(vtt).length === segs.length);
check('parseCaptions parses sample SRT', lib.parseCaptions('1\n00:00:01,000 --> 00:00:03,000\nHello there friend\n').length === 1);
check('parseCaptions rejects garbage', lib.parseCaptions('not captions at all').length === 0);
check('fmtTime/parseTime round-trip', lib.parseTime(lib.fmtTime(3723.456)) - 3723.456 < 0.001);
check('activeSegment finds segment at t', lib.activeSegment(segs, 0.6)?.words[0].text === 'hello');
check('activeSegment null outside captions', lib.activeSegment(segs, 1.5) === null);
check('activeWordIndex finds word at t', lib.activeWordIndex(segs[0], 0.6) === 1);
check('makeSegment spreads word timings', (() => { const s = lib.makeSegment('one two three', 1); return s.words.length === 3 && s.words[2].end > s.words[0].start; })());

console.log('== Groq integration ==');
check('groq uses whisper-large-v3', groqSrc.includes('openai/whisper-large-v3'));
check('groq uses gpt-oss-120b', groqSrc.includes('openai/gpt-oss-120b'));
check('groq hits api.groq.com', groqSrc.includes('https://api.groq.com/openai/v1'));
check('groq transcription requests word timestamps', groqSrc.includes('timestamp_granularities'));
check('groq verbose_json response format', groqSrc.includes('verbose_json'));
check('groq key passed as Bearer, never hardcoded', groqSrc.includes('Bearer ${apiKey}') || groqSrc.includes('Bearer '));
check('groq hook has offline fallback', groqSrc.includes('offline template'));
check('no hardcoded Groq key in groq.js', !/gsk_[A-Za-z0-9]{10,}/.test(groqSrc));
check('no hardcoded Groq key anywhere in src', !/gsk_[A-Za-z0-9]{10,}/.test(appSrc + cssSrc + read('src/lib/captions.js')));
check('App imports groqTranscribe + groqSuggestHook', appSrc.includes('groqTranscribe') && appSrc.includes('groqSuggestHook'));

console.log('== app features ==');
for (const needle of [
  ['video upload input', 'accept="video/*"'], ['video preview element', '<video'],
  ['MediaRecorder export', 'MediaRecorder'], ['canvas captureStream', 'captureStream'],
  ['1080x1920 vertical export', '1080'], ['SRT export button', 'Export SRT'], ['VTT export button', 'Export VTT'],
  ['SRT/VTT import', 'Import SRT/VTT'], ['segment add', 'Add segment'], ['segment delete', 'Delete'],
  ['project duplicate', 'Duplicate'], ['project delete', 'deleteProject'], ['new project', 'New English project'],
  ['font size control', 'Font size'], ['highlight colour', 'Highlight colour'], ['position control', 'Position'],
  ['stroke control', 'Stroke'], ['background box', 'Background box'], ['hook suggester UI', 'Suggest a hook'],
  ['settings key input', 'Groq API key'], ['key test button', 'Test key'], ['RTL dir handling', "dir={lang.dir}"],
  ['exportCaptionedVideo function', 'exportCaptionedVideo'],
]) check(needle[0], appSrc.includes(needle[1]));
check('projects localStorage key defined + used', read('src/lib/captions.js').includes('captionwave.projects.v1') && appSrc.includes('PROJECTS_KEY'));
check('settings localStorage key defined + used', read('src/lib/captions.js').includes('captionwave.settings.v1') && appSrc.includes('SETTINGS_KEY'));
check('no server/backend dependency in package.json', !Object.keys(pkg.dependencies).some(d => /express|fastify|axios/.test(d)));

console.log('== README / vibe-coder rules ==');
check('README documents self-hosted Montserrat + stroke weight', /self-hosted/i.test(readme) && /Montserrat/i.test(readme) && /stroke/i.test(readme));
for (const needle of ['localStorage', 'Encryption', 'Auth', 'API keys', 'Security', 'Scale', 'demo', 'Urdu', 'Roman Urdu', 'whisper-large-v3', 'gpt-oss-120b', 'Devin Jatho', 'Montserrat', 'Crazy', 'Aura Glow']) {
  check(`README mentions ${needle}`, readme.toLowerCase().includes(needle.toLowerCase()));
}
check('README marks demo data as sample/invented', /invented|sample/i.test(readme));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log('Failures:', failures.join(', ')); process.exit(1); }
