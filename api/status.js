module.exports = async (req, res) => {
  try{
    const s = { openai: !!process.env.OPENAI_API_KEY, deepl: !!process.env.DEEPL_API_KEY, eleven: !!process.env.ELEVENLABS_API_KEY };
    return res.json(s);
  }catch(err){ return res.status(500).json({ error: String(err) }); }
};
