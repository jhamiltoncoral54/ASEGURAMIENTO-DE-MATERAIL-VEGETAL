import { put, list } from '@vercel/blob';

const safe = s => String(s).replace(/[^\w.-]+/g, '_').slice(0, 80);

// POST: guarda/actualiza un aseguramiento (JSON, fotos como URL).
// GET:  sin id -> lista de aseguramientos; con ?id= -> el aseguramiento completo.
export default async function handler(req, res) {
  try {
    if (req.method === 'POST') {
      const rec = req.body;
      if (!rec || !rec.id || !Array.isArray(rec.vs)) return res.status(400).json({ error: 'Registro inválido' });
      rec.syncedAt = new Date().toISOString();
      await put(`registros/${safe(rec.id)}.json`, JSON.stringify(rec), {
        access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true
      });
      return res.status(200).json({ ok: true, syncedAt: rec.syncedAt });
    }
    if (req.method === 'GET') {
      const { id } = req.query || {};
      const out = [];
      let cursor;
      do {
        const r = await list({ prefix: id ? `registros/${safe(id)}.json` : 'registros/', cursor, limit: 1000 });
        out.push(...r.blobs);
        cursor = r.hasMore ? r.cursor : undefined;
      } while (cursor);
      if (id) {
        if (!out.length) return res.status(404).json({ error: 'No encontrado' });
        const data = await (await fetch(out[0].url, { cache: 'no-store' })).json();
        return res.status(200).json(data);
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json(out.map(b => ({ id: b.pathname.replace(/^registros\/|\.json$/g, ''), uploadedAt: b.uploadedAt, size: b.size })));
    }
    res.status(405).json({ error: 'Método no permitido' });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
