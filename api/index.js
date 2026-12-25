// Serverless backend. API keys stay here and never reach the browser.
export const config = { maxDuration: 60 };
const env = process.env;

async function redis(...cmd) {
  if (!env.UPSTASH_REDIS_REST_URL) return null;
  try {
    const r = await fetch(env.UPSTASH_REDIS_REST_URL, { method: 'POST',
      headers: { Authorization: `Bearer ${env.UPSTASH_REDIS_REST_TOKEN}` }, body: JSON.stringify(cmd) });
    return (await r.json()).result;
  } catch { return null; }
}
async function cached(key, seconds, make) {
  const hit = await redis('GET', key);
  if (hit) return JSON.parse(hit);
  const value = await make();
  await redis('SET', key, JSON.stringify(value), 'EX', seconds);
  return value;
}
async function youtube(path, params) {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...params, key: env.YOUTUBE_API_KEY })}`);
  if (!r.ok) throw new Error('YouTube search failed. Check the API key or daily quota.');
  return (await r.json()).items || [];
}
// Only channels whose YouTube country is India are returned.
async function videos(q, exam) {
  const found = await youtube('search', { part: 'snippet', type: 'video', maxResults: 50, regionCode: 'IN',
    relevanceLanguage: 'hi', safeSearch: 'strict', q: `${q} ${exam}` });
  if (!found.length) return { videos: [] };
  const channels = await youtube('channels', { part: 'snippet', maxResults: 50,
    id: [...new Set(found.map(v => v.snippet.channelId))].join(',') });
  const indian = new Set(channels.filter(c => c.snippet.country === 'IN').map(c => c.id));
  return { videos: found.filter(v => indian.has(v.snippet.channelId)).slice(0, 5).map(v => ({
    id: v.id.videoId, title: decode(v.snippet.title), channel: decode(v.snippet.channelTitle), thumb: v.snippet.thumbnails.medium.url })) };
}
const decode = s => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');

async function gemini(parts) {
  const model = env.GEMINI_MODEL || 'gemini-3.8-flash';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: 'application/json' } }) });
  if (!r.ok) throw new Error('AI request failed. Check the key, model name or quota, and that the video is public.');
  const data = await r.json();
  return JSON.parse(data.candidates[0].content.parts.map(p => p.text || '').join(''));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  try {
    const b = req.body || {};
    const ip = String(req.headers['x-forwarded-for'] || 'local').split(',')[0];
    const count = await redis('INCR', `rate:${ip}`);
    if (count === 1) await redis('EXPIRE', `rate:${ip}`, 3600);
    if (count > 40) return res.status(429).json({ error: 'Hourly limit reached. Try again later.' });

    if (b.action === 'videos') {
      const q = String(b.q || '').trim().slice(0, 100), exam = String(b.exam || '').slice(0, 60);
      if (!q) return res.status(400).json({ error: 'Type a topic.' });
      return res.json(await cached(`v:${q}:${exam}`.toLowerCase(), 86400, () => videos(q, exam)));
    }
    if (b.action === 'notes') {
      const id = String(b.url).match(/(?:youtu\.be\/|[?&]v=|shorts\/|live\/)([\w-]{11})/)?.[1];
      if (!id) return res.status(400).json({ error: 'Enter a valid YouTube video link.' });
      const n = Math.min(6, Math.max(1, parseInt(b.pages) || 2));
      return res.json(await cached(`n:${id}:${n}`, 604800, () => gemini([
        { file_data: { file_uri: `https://www.youtube.com/watch?v=${id}` } },
        { text: `Make creative, exam-focused study notes for an Indian student from this video. Return JSON {"pages":[{"title":"","points":[""],"diagram":"","chart":[{"label":"","value":0}]}]} with exactly ${n} pages of 5 to 8 points. diagram: valid Mermaid flowchart or mindmap where useful, else "". chart: only real numbers from the video, else [].` }])));
    }
    if (b.action === 'test') {
      const topics = (Array.isArray(b.topics) ? b.topics : []).slice(0, 10).join('; ').slice(0, 600);
      // Not cached, so each test has fresh questions.
      return res.json(await gemini([{ text: `Write 5 MCQs for the exam "${String(b.exam).slice(0, 60)}" on: ${topics}. Seed ${Number(b.nonce)}. Return JSON {"questions":[{"q":"","options":["","","",""],"answer":0,"why":""}]} where answer is the index of the correct option.` }]));
    }
    res.status(400).json({ error: 'Unknown action.' });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}
