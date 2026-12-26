// Server-side proxy for the portfolio chatbot (runs as a Vercel Function).
// The Gemini API key stays here, in the GEMINI_API_KEY environment variable,
// and is never sent to the browser.
import { buildSystemPrompt } from '../src/data/portfolioData.js';

const MODEL = 'gemini-2.5-flash';
const MAX_TURNS = 20;          // messages of history forwarded to the model
const MAX_USER_CHARS = 1000;
const MAX_MODEL_CHARS = 6000;
const WINDOW_MS = 60_000;      // best-effort rate limit: per IP, per warm instance
const MAX_PER_WINDOW = 10;

const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

function cleanMessages(body) {
  const list = body && Array.isArray(body.messages) ? body.messages.slice(-MAX_TURNS) : null;
  if (!list) return null;
  while (list.length && list[0]?.role !== 'user') list.shift();
  if (!list.length || list[list.length - 1]?.role !== 'user') return null;
  for (const m of list) {
    if (!m || (m.role !== 'user' && m.role !== 'model')) return null;
    if (typeof m.text !== 'string' || !m.text.trim()) return null;
    if (m.text.length > (m.role === 'user' ? MAX_USER_CHARS : MAX_MODEL_CHARS)) return null;
  }
  return list.map(m => ({ role: m.role, parts: [{ text: m.text }] }));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  // Only accept calls made from the site itself.
  const origin = req.headers.origin;
  if (origin) {
    let originHost = null;
    try { originHost = new URL(origin).host; } catch { /* malformed Origin */ }
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    if (originHost !== host) return res.status(403).json({ error: 'forbidden' });
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'offline' });

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  if (rateLimited(ip)) return res.status(429).json({ error: 'rate_limited' });

  const contents = cleanMessages(req.body);
  if (!contents) return res.status(400).json({ error: 'bad_request' });

  try {
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          // The system prompt is built here, so callers cannot replace it.
          system_instruction: { parts: [{ text: buildSystemPrompt() }] },
          contents,
          generationConfig: { maxOutputTokens: 600, temperature: 0.7 },
        }),
        signal: AbortSignal.timeout(20_000),
      }
    );

    if (!upstream.ok) {
      console.error('Gemini API error, status', upstream.status);
      const busy = upstream.status === 429 || upstream.status === 503;
      return res.status(busy ? 503 : 502).json({ error: busy ? 'busy' : 'upstream_error' });
    }

    const data = await upstream.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!reply) return res.status(502).json({ error: 'upstream_error' });
    return res.status(200).json({ reply });
  } catch (err) {
    console.error('Chat proxy failed:', err?.name || err);
    return res.status(502).json({ error: 'upstream_error' });
  }
}
