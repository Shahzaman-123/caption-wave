// Groq API calls — key is supplied by the user in Settings, never hardcoded.
// Endpoints: https://api.groq.com/openai/v1/...
import { wordsToSegments, HOOK_FALLBACKS } from './captions.js';

const BASE = 'https://api.groq.com/openai/v1';

export async function groqTranscribe(file, apiKey, onProgress) {
  if (!apiKey) throw new Error('No Groq API key — add one in Settings, or use manual captions / SRT import.');
  const form = new FormData();
  form.append('file', file, file.name || 'audio.mp4');
  form.append('model', 'openai/whisper-large-v3');
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'word');
  if (onProgress) onProgress('Uploading to Groq Whisper…');
  const res = await fetch(`${BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Groq Whisper failed (${res.status}): ${txt.slice(0, 200) || res.statusText}`);
  }
  const data = await res.json();
  const words = (data.words || []).map(w => ({ word: w.word, start: w.start, end: w.end }));
  if (!words.length && data.text) {
    // Fallback: plain text without word timings — spread evenly over duration
    const parts = data.text.split(/\s+/).filter(Boolean);
    const dur = data.duration || parts.length * 0.45;
    const per = dur / Math.max(1, parts.length);
    return { segments: wordsToSegments(parts.map((t, i) => ({ word: t, start: i * per, end: (i + 1) * per }))), text: data.text, language: data.language || 'en' };
  }
  return { segments: wordsToSegments(words), text: data.text || '', language: data.language || 'en' };
}

export async function groqSuggestHook(apiKey, topic, language = 'en') {
  const fallback = HOOK_FALLBACKS[Math.floor(Math.random() * HOOK_FALLBACKS.length)].replaceAll('{topic}', topic || 'your video');
  if (!apiKey) return { hook: fallback, source: 'offline template (no API key)' };
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'openai/gpt-oss-120b',
      messages: [
        { role: 'system', content: 'You write short punchy hook captions for short-form video. Reply with ONE hook caption only, under 12 words.' },
        { role: 'user', content: `Write a hook caption for a video about: ${topic || 'captions'}. Language: ${language === 'ur' ? 'Urdu (Nastaliq script)' : language === 'roman-ur' ? 'Roman Urdu' : 'English'}.` },
      ],
      temperature: 0.8, max_tokens: 80,
    }),
  });
  if (!res.ok) return { hook: fallback, source: `offline template (Groq ${res.status})` };
  const data = await res.json();
  const hook = data?.choices?.[0]?.message?.content?.trim();
  return { hook: hook || fallback, source: hook ? 'Groq gpt-oss-120b' : 'offline template' };
}

export async function groqTestKey(apiKey) {
  const res = await fetch(`${BASE}/models`, { headers: { Authorization: `Bearer ${apiKey}` } });
  if (!res.ok) throw new Error(`Groq key check failed (${res.status})`);
  const data = await res.json();
  return (data?.data || []).map(m => m.id);
}
