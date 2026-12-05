const express = require('express');
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '20kb' }));
app.use(express.static('public'));

const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.MODEL || 'gemini-2.5-flash';
const LIMIT = 20;
const hits = new Map();

app.post('/api/ask', async (req, res) => {
  if (!KEY) return res.status(500).json({ error: 'Server missing GEMINI_API_KEY' });
  const now = Date.now();
  const list = (hits.get(req.ip) || []).filter(t => now - t < 3600e3);
  if (list.length >= LIMIT) return res.status(429).json({ error: 'Rate limit: try again later' });
  list.push(now); hits.set(req.ip, list);

  const prompt = String(req.body.prompt || '').slice(0, 6000);
  if (!prompt) return res.status(400).json({ error: 'Empty prompt' });
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${KEY}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 4000 }
      })
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: data.error?.message || 'API error' });
    const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('')
      .replace(/```json|```/g, '').trim();
    res.json(JSON.parse(text));
  } catch (e) {
    res.status(500).json({ error: 'AI returned an unreadable answer. Try again.' });
  }
});

app.listen(process.env.PORT || 3000, () => console.log('MUN War Room live'));
