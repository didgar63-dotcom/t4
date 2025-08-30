const fetch = global.fetch || require('node-fetch');
const FormData = require('form-data');
module.exports = async (req, res) => {
  try {
    const OPENAI = process.env.OPENAI_API_KEY;
    if(!OPENAI) return res.status(501).json({ error: 'OPENAI_API_KEY not configured' });
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const buffer = Buffer.concat(chunks);
    const form = new FormData();
    form.append('file', buffer, { filename: 'upload.webm' });
    form.append('model', 'whisper-1');
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + OPENAI },
      body: form
    });
    const j = await r.json();
    if(j && j.text) return res.json({ text: j.text });
    return res.status(500).json({ error: 'no_transcript', detail: j });
  } catch(err){
    return res.status(500).json({ error: String(err) });
  }
};
