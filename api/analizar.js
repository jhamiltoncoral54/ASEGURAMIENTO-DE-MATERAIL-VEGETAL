import { generateText } from 'ai';

const CLAVEL = { 9: 'Número de esquejes por bolsa', 10: 'Baja raíz', 11: 'Torcidos', 12: 'Clasificación según su grado 1 ó A', 13: 'Puntas quemadas', 14: 'Base rajada', 15: 'Trips', 16: 'Bases amarillas', 17: 'Heterosporium', 18: 'Roseum', 19: 'Daño mecánico', 20: 'Babosa' };
const FILLERS = { 6: 'Número de plántulas por bandeja', 7: 'Baja raíz', 8: 'Daño de raíz', 9: 'Daño mecánico', 10: 'Deshidratación', 11: 'Elongación', 12: 'Bacteria', 13: 'Trips', 14: 'Amarillamiento', 15: 'Botrytis', 16: 'Babosa', 17: 'Poco anclaje', 18: 'Desuniformidad' };
const list = o => Object.entries(o).map(([k, v]) => `${k}. ${v}`).join('\n');

const SYSTEM = `Eres un inspector fitosanitario experto (MIPE) de una finca de flores en Colombia. Analizas fotos de material vegetal (esquejes de clavel o plántulas de fillers: Limonium, Sinensis, Statice) y la nota del inspector para diligenciar el formato de aseguramiento.
Formato CLAVEL (esquejes, canastillas y bolsas). Ítems de defecto:
${list(CLAVEL)}
Formato FILLERS (Limonium, Sinensis, Statice y otros; bandejas). Ítems de defecto:
${list(FILLERS)}
Reglas:
- Clavel usa el formato "clavel"; Limonium, Sinensis, Statice u otros fillers usan "fillers".
- La nota del inspector manda: si dice cantidades, úsalas tal cual. Si no hay cantidades, cuenta en las fotos las plantas/esquejes afectados por cada causa (estimación prudente, mínimo 1 si el daño es visible).
- Usa solo números de ítem de defecto del formato elegido (no uses el ítem de cantidad 9 en clavel ni 6 en fillers como defecto).
- Para cada foto revisa con cuidado el ÁREA FOLIAR (hojas, ápices, bordes, envés visible) y también tallo, base y raíz. Localiza cada síntoma visible: punteado o raspado plateado de trips, manchas necróticas o moho gris de botrytis, clorosis o amarillamiento, quemado de puntas, lesiones de bacteria, daño mecánico (rasgados, quiebres), deshidratación, mordeduras de babosa, raíz escasa o dañada.
- Marca CADA síntoma con un círculo ajustado que lo encierre: x e y son el centro como fracción del ancho y alto de la imagen (0 a 1, origen arriba a la izquierda), r es el radio como fracción del ancho (0.03 a 0.15), lo más pequeño posible que encierre la lesión. Máximo 6 marcas por foto. No marques fondo, manos, guantes, papeles ni bandejas.
- Si no ves síntomas en una foto, deja "marcas" vacío.
- Escribe en español, breve y técnico.
Responde SOLO con un JSON válido, sin texto adicional, con esta forma:
{"formato":"clavel|fillers","producto":"Clavel|Limonium|Sinensis|Statice|...","variedad":"","cantidad_recibida":null,"hallazgos":[{"item":0,"cantidad":0}],"fotos":[{"indice":0,"item":0,"descripcion":"","marcas":[{"x":0.5,"y":0.5,"r":0.06,"sintoma":""}]}],"observaciones":""}`;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  try {
    const { nota = '', producto = '', cantidad = '', fotos = [], modo = '' } = req.body || {};
    if (!fotos.length && !nota) return res.status(400).json({ error: 'Agrega fotos o una nota' });
    const content = [{ type: 'text', text: `Producto indicado: ${producto || 'no indicado (dedúcelo)'}\nCantidad recibida indicada: ${cantidad || 'no indicada'}\nNota del inspector: ${nota || '(sin nota)'}\nFotos adjuntas: ${fotos.length} (índices 0 a ${Math.max(0, fotos.length - 1)} en orden).` }];
    fotos.slice(0, 20).forEach((f, i) => {
      content.push({ type: 'text', text: `Foto ${i}:` });
      content.push({ type: 'image', image: Buffer.from(String(f).split(',')[1] || '', 'base64'), mediaType: 'image/jpeg' });
    });
    let text;
    if (process.env.GEMINI_API_KEY) {
      const parts = content.map(c => c.type === 'text' ? { text: c.text } : { inline_data: { mime_type: 'image/jpeg', data: c.image.toString('base64') } });
      const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({ system_instruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.2, maxOutputTokens: 4000, responseMimeType: 'application/json' } })
      });
      const j = await r.json();
      if (!r.ok) throw new Error('Gemini: ' + (j.error?.message || r.status));
      text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    } else {
      try {
        ({ text } = await generateText({
          model: process.env.AI_MODEL || 'anthropic/claude-sonnet-4.5',
          system: SYSTEM,
          messages: [{ role: 'user', content }],
          maxOutputTokens: 2500,
          temperature: 0.2
        }));
      } catch (e) {
        const m = String(e.message || e);
        if (/credit card|credit/i.test(m)) return res.status(503).json({ error: 'El análisis automático aún no está activado: falta activar el servicio de IA en Vercel (tarjeta en AI Gateway o clave GEMINI_API_KEY).', code: 'NO_AI' });
        throw e;
      }
    }
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return res.status(502).json({ error: 'Respuesta no válida del análisis', raw: text.slice(0, 500) });
    res.status(200).json(JSON.parse(m[0]));
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
