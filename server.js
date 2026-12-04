const express = require('express');
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '20kb' }));
app.use(express.static('public'));

const KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.MODEL || 'claude-sonnet-5-5';
const LIMIT = 20;                 // requests per IP per hour
const hits = new Map();

app.post('/api/ask', async (req, res) => {
  if (!KEY) return res.status(500).json({ error: 'Server missing ANTHROPIC_API_KEY' });
  const now = Date.now();
  const list = (hits.get(req.ip) || []).filter(t => now - t < 3600e3);
  if (list.length >= LIMIT) return res.status(429).json({ error: 'Rate limit: try again later' });
  list.push(now); hits.set(req.ip, list);

  const prompt = String(req.body.prompt || '').slice(0, 6000);
  if (!prompt) return res.status(400).json({ error: 'Empty prompt' });
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 4000, messages: [{ role: 'user', content: prompt }] })
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: data.error?.message || 'API error' });
    const text = data.content.filter(b => b.type === 'text').map(b => b.text).join('')
      .replace(/```json|```/g, '').trim();
    res.json(JSON.parse(text));
  } catch (e) {
    res.status(500).json({ error: 'AI returned an unreadable answer. Try again.' });
  }
});

app.listen(process.env.PORT || 3000, () => console.log('MUN War Room live'));
