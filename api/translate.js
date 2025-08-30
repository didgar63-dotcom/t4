const fetch = global.fetch || require('node-fetch');
module.exports = async (req, res) => {
  try {
    const { text, target } = req.body || {};
    if(!text) return res.status(400).json({ error: 'missing text' });
    const OPENAI = process.env.OPENAI_API_KEY;
    const DEEPL = process.env.DEEPL_API_KEY;
    if(OPENAI){
      const messages = [
        { role:'system', content: 'You are a precise translator. Translate the user text to the target language.' },
        { role:'user', content: `Translate to ${target}: ${text}` }
      ];
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method:'POST', headers:{ 'Authorization':'Bearer '+OPENAI, 'Content-Type':'application/json' },
        body: JSON.stringify({ model:'gpt-4o-mini', messages, max_tokens:2000 })
      });
      const j = await r.json();
      const translated = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content ? j.choices[0].message.content.trim() : null;
      if(!translated) return res.status(500).json({ error:'openai_no_translation', detail: j });
      return res.json({ translated });
    } else if (DEEPL){
      const params = new URLSearchParams(); params.append('auth_key', DEEPL); params.append('text', text); params.append('target_lang', (target||'EN').toUpperCase());
      const r = await fetch('https://api-free.deepl.com/v2/translate', { method:'POST', body: params });
      const j = await r.json();
      if(j && j.translations && j.translations[0] && j.translations[0].text) return res.json({ translated: j.translations[0].text });
      return res.status(500).json({ error:'deepl_failed', detail: j });
    } else {
      return res.status(501).json({ error: 'no_translation_provider_configured' });
    }
  } catch(err){
    return res.status(500).json({ error: String(err) });
  }
};
