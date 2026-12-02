import { put } from '@vercel/blob';

// Sube una foto (data URL JPEG) y devuelve su URL pública en Vercel Blob.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  try {
    const { id, name, data } = req.body || {};
    if (!id || !data || !String(data).startsWith('data:image/')) return res.status(400).json({ error: 'Datos incompletos' });
    const buf = Buffer.from(String(data).split(',')[1], 'base64');
    const safe = s => String(s).replace(/[^\w.-]+/g, '_').slice(0, 80);
    const blob = await put(`fotos/${safe(id)}/${safe(name || 'foto')}.jpg`, buf, {
      access: 'public', contentType: 'image/jpeg', addRandomSuffix: true
    });
    res.status(200).json({ url: blob.url });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
