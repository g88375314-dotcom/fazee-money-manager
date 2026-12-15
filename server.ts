import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';

const app = express();
app.use(express.json({ limit: '1mb' }));

const MODEL = 'gemini-4-hydrogen';

function getAi() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.post('/api/ai', async (req, res) => {
  const ai = getAi();
  if (!ai) {
    return res.status(503).json({ error: 'AI key is not configured in Settings > Secrets.' });
  }

  const { mode, text, today, categories = [], accounts = [] } = req.body ?? {};
  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Missing message text.' });
  }

  try {
    if (mode === 'question') {
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: text,
        config: {
          systemInstruction: `Turn a spending question into JSON with "term" (category or keyword or empty string), "from" (YYYY-MM-DD), and "to" (YYYY-MM-DD). Today is ${today}. Available categories: ${categories.join(', ')}.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              term: { type: Type.STRING },
              from: { type: Type.STRING },
              to: { type: Type.STRING },
            },
            required: ['term', 'from', 'to'],
          },
        },
      });
      const data = JSON.parse((response.text ?? '{}').trim());
      return res.json(data);
    }

    const accountList = Array.isArray(accounts) && accounts.length
      ? accounts.map((a: { id: number; name: string }) => `${a.id} ${a.name}`).join(', ')
      : '1 Bank (default), 2 Cash, 3 Emergency Fund';

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: text,
      config: {
        systemInstruction: `Read a personal finance note in English or Roman Urdu and extract transaction items. Accounts: ${accountList}. "to" is only for transfers. Udhaar types: lend = I gave a loan, receive = they paid me back, borrow = I took a loan, repay = I paid back. Categories: ${categories.join(', ')}. Never invent an amount; if unsure return {"items":[]}.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  amount: { type: Type.NUMBER },
                  account: { type: Type.INTEGER },
                  to: { type: Type.INTEGER },
                  category: { type: Type.STRING },
                  comment: { type: Type.STRING },
                  person: { type: Type.STRING },
                  days_ago: { type: Type.INTEGER },
                },
                required: ['type', 'amount'],
              },
            },
          },
          required: ['items'],
        },
      },
    });
    const data = JSON.parse((response.text ?? '{"items":[]}').trim());
    return res.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI request failed.';
    return res.status(502).json({ error: message });
  }
});

const port = 3000;
const distDir = path.resolve(process.cwd(), 'dist');

async function start() {
  if (process.env.NODE_ENV === 'production' && fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

start();
