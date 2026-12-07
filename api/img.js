// Sirve una foto del almacenamiento Blob desde el mismo dominio de la app.
export default async function handler(req, res) {
  try {
    const u = new URL(String(req.query.u || ''));
    if (!/\.public\.blob\.vercel-storage\.com$/.test(u.hostname)) return res.status(400).end('URL no permitida');
    const r = await fetch(u.toString());
    if (!r.ok) return res.status(r.status).end();
    res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.status(200).send(Buffer.from(await r.arrayBuffer()));
  } catch (e) { res.status(500).end(String(e.message || e)); }
}
