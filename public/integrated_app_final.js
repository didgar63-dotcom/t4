(async function(){
  const byId = id => document.getElementById(id);
  const show = (m)=>console.log('[didgar]',m);

  function escapeHtml(s){ return s? String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') : ''; }

  async function postJson(url, body){
    const res = await fetch(url, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
    return await res.json();
  }

  async function checkProviders(){
    try{
      const r = await fetch('/api/status');
      const j = await r.json();
      const el = byId('provider-status');
      if(j.openai || j.deepl) {
        el.innerHTML = '<div>پیکربندی:' + (j.openai? ' OpenAI ' : '') + (j.deepl? ' DeepL ' : '') + '</div>';
      } else {
        el.innerHTML = '<div style="color:#f99">هیچ سرویس ترجمه‌ای پیکربندی نشده — برای ترجمه، OPENAI_API_KEY یا DEEPL_API_KEY را در Vercel اضافه کنید.</div>';
      }
    }catch(e){
      console.warn('status check failed', e);
      const el = byId('provider-status'); if(el) el.textContent = 'خطا در بررسی وضعیت provider';
    }
  }

  // Robust OCR with fallback for different Tesseract versions
  async function doOcr(imageSrc){
    const out = byId('extracted-text');
    if(!imageSrc) { out.textContent = 'ابتدا تصویر انتخاب شود'; return ''; }
    out.textContent = 'در حال OCR...';
    try{
      if(window.Tesseract && window.Tesseract.createWorker){
        const { createWorker } = Tesseract;
        const worker = createWorker();
        await worker.load();
        await worker.loadLanguage('eng+fas+ara');
        await worker.initialize('eng+fas+ara');
        const { data } = await worker.recognize(imageSrc);
        await worker.terminate();
        const text = data && data.text ? data.text.trim() : '';
        out.innerHTML = text ? '<pre>'+escapeHtml(text)+'</pre>' : '<div>متنی یافت نشد</div>';
        return text;
      } else if(window.Tesseract && window.Tesseract.recognize){
        const res = await Tesseract.recognize(imageSrc, 'eng+fas+ara');
        const text = res && res.data && res.data.text ? res.data.text.trim() : '';
        out.innerHTML = text ? '<pre>'+escapeHtml(text)+'</pre>' : '<div>متنی یافت نشد</div>';
        return text;
      } else {
        out.innerHTML = '<div style="color:#f99">Tesseract.js بارگذاری نشده است.</div>';
        return '';
      }
    }catch(err){
      console.error('OCR error', err);
      out.innerHTML = '<div style="color:#f99">خطا در OCR: '+escapeHtml(String(err))+'</div>';
      return '';
    }
  }

  // image input wiring
  const imageInput = byId('image-input');
  const originalImageContainer = byId('original-image-container');
  let currentImageSrc = null;
  imageInput && imageInput.addEventListener('change', ()=>{
    const f = imageInput.files && imageInput.files[0];
    if(!f) return;
    const url = URL.createObjectURL(f);
    originalImageContainer.innerHTML = '<img id="original-image" src="'+url+'" style="max-width:100%;border-radius:8px" />';
    currentImageSrc = url;
  });

  async function doOcrAndTranslate(){
    if(!currentImageSrc) { alert('ابتدا یک تصویر انتخاب کنید'); return; }
    const extractedDiv = byId('extracted-text');
    const text = await doOcr(currentImageSrc);
    if(!text) return;
    try{
      const target = byId('target-lang') ? byId('target-lang').value : 'en';
      const resp = await postJson('/api/translate', { text, target });
      if(resp.error){
        extractedDiv.innerHTML += '<div style="color:#f99">خطا در ترجمه: '+escapeHtml(resp.error)+'</div>';
      } else {
        extractedDiv.innerHTML += '<div style="margin-top:8px;background:rgba(0,0,0,0.25);padding:8px;border-radius:8px"><strong>ترجمه:</strong><div>'+escapeHtml(resp.translated||resp.translation||'')+'</div></div>';
      }
    }catch(e){
      extractedDiv.innerHTML += '<div style="color:#f99">خطای شبکه در ترجمه</div>';
    }
  }
  byId('ocr-run') && byId('ocr-run').addEventListener('click', doOcrAndTranslate);

  // text translation
  byId('translate-btn') && byId('translate-btn').addEventListener('click', async ()=>{
    const src = byId('source-text').value.trim();
    if(!src) return alert('متن وارد نشده');
    const target = byId('target-lang').value;
    const resBox = byId('translation-result');
    resBox.textContent = 'در حال ترجمه...';
    try{
      const resp = await postJson('/api/translate', { text: src, target });
      if(resp.error) resBox.innerHTML = '<div style="color:#f99">خطا: '+escapeHtml(resp.error)+'</div>';
      else resBox.innerHTML = '<div>'+escapeHtml(resp.translated||resp.translation||'')+'</div>';
    }catch(e){
      resBox.innerHTML = 'خطا: '+String(e);
    }
  });

  // audio record & ASR
  byId('record-btn') && byId('record-btn').addEventListener('click', async ()=>{
    const recBtn = byId('record-btn'); recBtn.disabled = true;
    const status = byId('speech-status'); status.textContent = 'در حال ضبط 6 ثانیه...';
    try{
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRec = new MediaRecorder(stream);
      const chunks = [];
      mediaRec.ondataavailable = e=>chunks.push(e.data);
      mediaRec.start();
      await new Promise(r=>setTimeout(r, 6000));
      mediaRec.stop();
      await new Promise(resolve=> mediaRec.onstop = resolve);
      stream.getTracks().forEach(t=>t.stop());
      const blob = new Blob(chunks, { type: 'audio/webm' });
      const fd = new FormData(); fd.append('file', blob, 'rec.webm');
      const asrResp = await fetch('/api/asr', { method:'POST', body: fd });
      const asrJson = await asrResp.json();
      if(asrJson.error){ byId('recognized-text').textContent = 'ASR error: '+asrJson.error; }
      else {
        byId('recognized-text').textContent = asrJson.text || asrJson.transcript || '';
        const target = byId('speech-target-lang') ? byId('speech-target-lang').value : 'en';
        const tr = await postJson('/api/translate', { text: asrJson.text || asrJson.transcript || '', target });
        if(tr.error) byId('translated-speech').textContent = 'Translate error: '+tr.error;
        else byId('translated-speech').textContent = tr.translated || tr.translation || '';
      }
    }catch(e){
      byId('recognized-text').textContent = 'Error: '+String(e);
    } finally {
      recBtn.disabled = false; byId('speech-status').textContent = 'آماده';
    }
  });

  // play translation
  byId('play-translation') && byId('play-translation').addEventListener('click', async ()=>{
    const t = (byId('translated-speech')||byId('translation-result')).textContent.trim();
    if(!t) return alert('متن ترجمه‌ای وجود ندارد');
    try{
      const r = await fetch('/api/tts', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text: t }) });
      if(r.ok){ const blob = await r.blob(); const url = URL.createObjectURL(blob); new Audio(url).play(); return; }
    }catch(e){ console.warn('server tts failed', e); }
    const u = new SpeechSynthesisUtterance(t); speechSynthesis.speak(u);
  });

  checkProviders();
  console.log('Didgar client (final) loaded');
})();