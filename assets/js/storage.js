(function(){
  const MV = (window.MV = window.MV || {});
  const { uid } = MV.utils;

  const LS_KEY = 'mediavault_v4';
  const DB_NAME = 'mediavault_db_v4';
  const DB_VERSION = 1;
  const IMG_STORE = 'images';

  function defaultData(){ return { films: [], games: [], schema: 4, updatedAt: new Date().toISOString() }; }

  function loadAll(){
    try{
      const raw = localStorage.getItem(LS_KEY);
      if(!raw) return defaultData();
      const parsed = JSON.parse(raw);
      return {
        films: Array.isArray(parsed.films) ? parsed.films : [],
        games: Array.isArray(parsed.games) ? parsed.games : [],
        schema: parsed.schema ?? 4,
        updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      };
    }catch{ return defaultData(); }
  }

  function saveAll(data){
    const payload = { ...defaultData(), ...data, updatedAt: new Date().toISOString() };
    localStorage.setItem(LS_KEY, JSON.stringify(payload));
    return payload;
  }

  function getList(type){ const data=loadAll(); return type==='games'?data.games:data.films; }
  function setList(type, list){ const data=loadAll(); if(type==='games') data.games=list; else data.films=list; return saveAll(data); }

  function exportBackup(){ const data=loadAll(); return JSON.stringify({ app:'MediaVault', version:4, exportedAt:new Date().toISOString(), data }, null, 2); }

  async function importBackup(jsonText, strategy='merge'){
    const parsed = JSON.parse(jsonText);
    const payload = parsed.data ?? parsed;
    if(!payload || (!payload.films && !payload.games)) throw new Error('Arquivo inválido: não contém filmes/jogos.');

    const current = loadAll();
    const incoming = { films: Array.isArray(payload.films)?payload.films:[], games: Array.isArray(payload.games)?payload.games:[] };

    if(strategy==='replace'){ saveAll({ ...current, ...incoming }); return; }

    const mergeList = (a,b)=>{
      const map=new Map();
      for(const x of a) map.set(x.id,x);
      for(const x of b){
        const prev=map.get(x.id);
        if(!prev) map.set(x.id,x);
        else {
          const pu=prev.updatedAt||prev.createdAt||'';
          const xu=x.updatedAt||x.createdAt||'';
          map.set(x.id, (xu>pu)?x:prev);
        }
      }
      return Array.from(map.values());
    };

    saveAll({ ...current, films: mergeList(current.films, incoming.films), games: mergeList(current.games, incoming.games) });
  }

  function idbSupported(){ return typeof indexedDB !== 'undefined'; }

  function openDB(){
    return new Promise((resolve, reject)=>{
      if(!idbSupported()) return reject(new Error('IndexedDB não suportado.'));
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = ()=>{ const db=req.result; if(!db.objectStoreNames.contains(IMG_STORE)) db.createObjectStore(IMG_STORE); };
      req.onsuccess = ()=> resolve(req.result);
      req.onerror = ()=> reject(req.error);
    });
  }

  async function tx(storeName, mode, fn){
    const db = await openDB();
    return new Promise((resolve, reject)=>{
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const out = fn(store);
      transaction.oncomplete = ()=>{ db.close(); resolve(out); };
      transaction.onerror = ()=>{ db.close(); reject(transaction.error); };
    });
  }

  function fileToDataURL(file){
    return new Promise((resolve, reject)=>{
      const reader = new FileReader();
      reader.onload = ()=> resolve(reader.result);
      reader.onerror = ()=> reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  async function normalizeCover(file, opts={}){
    const quality = (typeof opts.quality === 'number') ? opts.quality : 0.82;
    const TW = opts.templateW || 600;
    const TH = opts.templateH || 900;

    const bmp = (window.createImageBitmap) ? await createImageBitmap(file).catch(()=>null) : null;
    if(!bmp) return file;

    const w0=bmp.width, h0=bmp.height;
    const canvas=document.createElement('canvas'); canvas.width=TW; canvas.height=TH;
    const ctx=canvas.getContext('2d', {alpha:false});

    const coverScale=Math.max(TW/w0, TH/h0);
    const bgW=w0*coverScale, bgH=h0*coverScale;
    const bgX=(TW-bgW)/2, bgY=(TH-bgH)/2;

    ctx.filter='blur(18px)';
    ctx.drawImage(bmp, bgX, bgY, bgW, bgH);
    ctx.filter='none';

    ctx.fillStyle='rgba(0,0,0,0.22)';
    ctx.fillRect(0,0,TW,TH);

    const pad=Math.round(Math.min(TW,TH)*0.06);
    const maxW=TW-pad*2, maxH=TH-pad*2;
    const containScale=Math.min(maxW/w0, maxH/h0);
    const fgW=Math.max(1, Math.round(w0*containScale));
    const fgH=Math.max(1, Math.round(h0*containScale));
    const fgX=Math.round((TW-fgW)/2); const fgY=Math.round((TH-fgH)/2);

    ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high';
    ctx.shadowColor='rgba(0,0,0,0.55)';
    ctx.shadowBlur=18; ctx.shadowOffsetY=10;
    ctx.drawImage(bmp, fgX, fgY, fgW, fgH);
    ctx.shadowColor='transparent'; ctx.shadowBlur=0; ctx.shadowOffsetY=0;

    const toBlob = (type)=> new Promise((resolve)=> canvas.toBlob(resolve, type, quality));
    let blob = await toBlob('image/webp');
    if(!blob) blob = await toBlob('image/jpeg');
    if(!blob) return file;
    return new File([blob], 'cover', {type: blob.type || 'image/jpeg'});
  }

  async function saveImageFile(file, opts={}){
    if(!file) return { imageId:null, imageData:null };
    const normalized = await normalizeCover(file, { quality: opts.quality ?? 0.82, templateW:600, templateH:900 }).catch(()=>file);

    if(idbSupported()){
      const imageId = uid('img');
      await tx(IMG_STORE,'readwrite', store=>store.put(normalized, imageId));
      return { imageId, imageData:null };
    }

    const imageData = await fileToDataURL(normalized);
    return { imageId:null, imageData };
  }

  async function getImageURL(item){
    if(item?.imageData) return { url:item.imageData, revoke:null };
    if(!item?.imageId) return { url:null, revoke:null };

    try{
      const blob = await tx(IMG_STORE,'readonly', (store)=> new Promise((resolve,reject)=>{
        const req = store.get(item.imageId);
        req.onsuccess = ()=> resolve(req.result||null);
        req.onerror = ()=> reject(req.error);
      }));
      if(!blob) return { url:null, revoke:null };
      const url = URL.createObjectURL(blob);
      return { url, revoke: ()=>URL.revokeObjectURL(url) };
    }catch{ return { url:null, revoke:null }; }
  }

  async function deleteImage(item){
    if(item?.imageData) return;
    if(!item?.imageId) return;
    try{ await tx(IMG_STORE,'readwrite', store=>store.delete(item.imageId)); }catch{}
  }

  MV.storage = { loadAll, saveAll, getList, setList, exportBackup, importBackup, saveImageFile, getImageURL, deleteImage };
})();
