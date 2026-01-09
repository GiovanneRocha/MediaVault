(function(){
  const U = window.MV.utils;
  const S = window.MV.storage;
  U.registerSW();
  U.attachRipples();

  const TYPE = 'films';

  const viewLibrary = document.getElementById('viewLibrary');
  const viewCollections = document.getElementById('viewCollections');
  const viewAnalytics = document.getElementById('viewAnalytics');

  const btnViewLibrary = document.getElementById('btnViewLibrary');
  const btnViewCollections = document.getElementById('btnViewCollections');
  const btnViewAnalytics = document.getElementById('btnViewAnalytics');
  const btnDetails = document.getElementById('btnDetails');

  const LAST_KEY = 'mv_last_films';
  function updateDetailsButton(){
    const last = sessionStorage.getItem(LAST_KEY);
    if(btnDetails) btnDetails.disabled = !last;
  }

  function setView(name){
    const show = (v, yes)=>{ if(v) v.hidden = !yes; };
    show(viewLibrary, name==='library');
    show(viewCollections, name==='collections');
    show(viewAnalytics, name==='analytics');

    [btnViewLibrary, btnViewCollections, btnViewAnalytics].forEach(b=>b?.classList.remove('active'));
    if(name==='library') btnViewLibrary?.classList.add('active');
    if(name==='collections') btnViewCollections?.classList.add('active');
    if(name==='analytics') btnViewAnalytics?.classList.add('active');

    if(name==='collections') setTimeout(renderCollections, 50);
    if(name==='analytics') setTimeout(renderCharts, 80);
  }

  btnViewLibrary?.addEventListener('click', ()=>setView('library'));
  btnViewCollections?.addEventListener('click', ()=>setView('collections'));
  btnViewAnalytics?.addEventListener('click', ()=>setView('analytics'));
  btnDetails?.addEventListener('click', ()=>{
    const last = sessionStorage.getItem(LAST_KEY);
    if(!last) return;
    window.location.href = `details.html?type=films&id=${encodeURIComponent(last)}`;
  });

  const grid = document.getElementById('grid');
  const empty = document.getElementById('empty');
  const q = document.getElementById('q');
  const sort = document.getElementById('sort');
  const minRating = document.getElementById('minRating');
  const mediaTypeFilter = document.getElementById('mediaTypeFilter');
  const genreFilter = document.getElementById('genreFilter');
  const collectionFilter = document.getElementById('collectionFilter');
  const genresList = document.getElementById('genresList');

  const statCount = document.getElementById('statCount');
  const statAvg = document.getElementById('statAvg');
  const statLast = document.getElementById('statLast');

  const gridTop10 = document.getElementById('gridTop10');
  const gridRewatch = document.getElementById('gridRewatch');

  const chartRatings = document.getElementById('chartRatings');
  const chartGenres = document.getElementById('chartGenres');

  const modal = document.getElementById('modal');
  const form = document.getElementById('form');
  const modalTitle = document.getElementById('modalTitle');
  const btnAdd = document.getElementById('btnAdd');
  const btnClose = document.getElementById('btnClose');
  const btnCancel = document.getElementById('btnCancel');
  const btnDelete = document.getElementById('btnDelete');
  const seasonsWrap = document.getElementById('seasonsWrap');

  const btnExport = document.getElementById('btnExport');
  const importFile = document.getElementById('importFile');

  let list = S.getList(TYPE);
  let view = [];
  let blobRevokers = [];
  let selectedId = null;

  function parseGenres(text){
    if(!text) return [];
    return String(text).split(',').map(s=>s.trim()).filter(Boolean).slice(0,12);
  }

  function migrate(){
    let changed = false;
    for(const it of list){
      if(!it.mediaType) { it.mediaType = 'film'; changed = true; }
      if(it.mediaType === 'series' && (typeof it.seasons !== 'number')) { it.seasons = 1; changed = true; }
      if(!Array.isArray(it.genres)) { it.genres = (typeof it.genres === 'string') ? parseGenres(it.genres) : []; changed = true; }
      if(!it.collection) { it.collection = 'none'; changed = true; }
    }
    if(changed) S.setList(TYPE, list);
  }
  migrate();

  form.date.value = U.toISODateInputValue(new Date());

  function normalizeItem(item){
    const mediaType = item.mediaType || 'film';
    return {
      id: item.id || U.uid('media'),
      mediaType,
      seasons: mediaType === 'series' ? U.clamp(item.seasons ?? 1, 1, 99) : null,
      title: (item.title || '').trim(),
      rating: U.clamp(item.rating ?? 1, 1, 10),
      date: item.date || U.toISODateInputValue(new Date()),
      where: (item.where || '').trim(),
      when: (item.when || '').trim(),
      desc: (item.desc || '').trim(),
      opinion: (item.opinion || '').trim(),
      genres: Array.isArray(item.genres) ? item.genres : parseGenres(item.genres),
      collection: item.collection || 'none',
      imageId: item.imageId ?? null,
      imageData: item.imageData ?? null,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function computeGenresUniverse(){
    const set = new Set();
    for(const it of list) (it.genres||[]).forEach(g=>set.add(g));
    const arr = Array.from(set).sort((a,b)=>a.localeCompare(b,'pt-BR'));
    if(genresList) genresList.innerHTML = arr.map(g=>`<option value="${U.escapeHtml(g)}"></option>`).join('');
  }

  function cleanupBlobURLs(){ blobRevokers.forEach(fn=>{ try{ fn && fn(); }catch{} }); blobRevokers=[]; }

  function computeView(){
    const query = (q.value || '').trim().toLowerCase();
    const min = U.clamp(minRating.value || 1, 1, 10);
    const typeF = mediaTypeFilter.value || 'all';
    const genre = (genreFilter.value || '').trim().toLowerCase();
    const col = collectionFilter.value || 'all';

    let arr = [...list];
    if(query) arr = arr.filter(it => (it.title||'').toLowerCase().includes(query) || (it.desc||'').toLowerCase().includes(query) || (it.opinion||'').toLowerCase().includes(query));
    if(typeF !== 'all') arr = arr.filter(it => (it.mediaType||'film')===typeF);
    if(col !== 'all') arr = arr.filter(it => (it.collection||'none')===col);
    if(genre) arr = arr.filter(it => (it.genres||[]).some(g => g.toLowerCase()===genre));
    arr = arr.filter(it => U.clamp(it.rating,1,10) >= min);

    const s = sort.value;
    const byTitle = (a,b)=> (a.title||'').localeCompare((b.title||''), 'pt-BR');
    const byRating = (a,b)=> (a.rating||0)-(b.rating||0);
    const byDate = (a,b)=> (a.date||'').localeCompare((b.date||''));
    if(s==='title_asc') arr.sort(byTitle);
    else if(s==='title_desc') arr.sort((a,b)=>byTitle(b,a));
    else if(s==='rating_asc') arr.sort(byRating);
    else if(s==='rating_desc') arr.sort((a,b)=>byRating(b,a));
    else if(s==='date_asc') arr.sort(byDate);
    else arr.sort((a,b)=>byDate(b,a));

    view = arr;
  }

  async function renderGrid(targetEl, items){
    if(!targetEl) return;
    cleanupBlobURLs();
    const frag = document.createDocumentFragment();
    for(const it of items){
      const card=document.createElement('article');
      card.className='card'; card.tabIndex=0; card.dataset.id=it.id;
      const badge=document.createElement('div'); badge.className='badge';
      badge.textContent = `${(it.mediaType==='series'?'📺':'🎬')} ⭐ ${U.clamp(it.rating,1,10)}`;
      card.appendChild(badge);

      const wrap=document.createElement('div'); wrap.className='poster-wrap';
      const bg=document.createElement('div'); bg.className='poster-bg'; wrap.appendChild(bg);
      const img=document.createElement('img'); img.className='poster'; img.alt=`Capa de ${it.title}`;
      const {url, revoke} = await S.getImageURL(it);
      if(url){ img.src=url; bg.style.backgroundImage=`url(${url})`; if(revoke) blobRevokers.push(revoke); }
      else { const ph='data:image/svg+xml;utf8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#0d0d12"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="rgba(255,255,255,.65)" font-size="22" font-family="Arial">Sem imagem</text></svg>`); img.src=ph; bg.style.backgroundImage=`url(${ph})`; }
      wrap.appendChild(img); card.appendChild(wrap);

      const body=document.createElement('div'); body.className='card-body';
      const seasons = it.mediaType==='series' ? ` • ${it.seasons||1} temp.` : '';
      const g1=(it.genres||[])[0]||'';
      body.innerHTML = `<h3 class="card-title">${U.escapeHtml(it.title)}</h3><div class="card-meta"><span>${U.formatDateBR(it.date)}${seasons}</span><span>${U.escapeHtml(g1)}</span></div>`;
      card.appendChild(body);
      frag.appendChild(card);
    }
    targetEl.replaceChildren(frag);
  }

  async function render(){
    computeGenresUniverse();
    computeView();
    if(!view.length){ if(grid) grid.innerHTML=''; if(empty) empty.hidden=false; }
    else { if(empty) empty.hidden=true; await renderGrid(grid, view); }
    statCount.textContent = String(list.length);
    const avg = U.average(list, x=>Number(x.rating));
    statAvg.textContent = avg ? avg.toFixed(1) : '–';
    const last=[...list].sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0];
    statLast.textContent = last?.title ? last.title : '–';
    updateDetailsButton();
  }

  function openAdd(){
    selectedId=null;
    modalTitle.textContent='Adicionar';
    btnDelete.hidden=true;
    form.reset();
    form.mediaType.value='film';
    seasonsWrap.hidden=true;
    form.seasons.value=1;
    form.date.value=U.toISODateInputValue(new Date());
    form.collection.value='none';
    form.id.value='';
    U.dialogSafeShow(modal);
    U.attachRipples(modal);
    form.title.focus();
  }

  function openEdit(item){
    selectedId=item.id;
    modalTitle.textContent='Editar';
    btnDelete.hidden=false;
    form.id.value=item.id;
    form.mediaType.value=item.mediaType||'film';
    seasonsWrap.hidden = (form.mediaType.value!=='series');
    form.seasons.value=item.seasons||1;
    form.title.value=item.title||'';
    form.rating.value=item.rating??1;
    form.date.value=item.date||U.toISODateInputValue(new Date());
    form.where.value=item.where||'';
    form.when.value=item.when||'';
    form.collection.value=item.collection||'none';
    form.genres.value=(item.genres||[]).join(', ');
    form.desc.value=item.desc||'';
    form.opinion.value=item.opinion||'';
    form.image.value='';
    U.dialogSafeShow(modal);
    U.attachRipples(modal);
  }

  function closeModal(){ U.dialogSafeClose(modal); }
  function persist(){ S.setList(TYPE, list); }

  form.mediaType?.addEventListener('change', ()=>{ seasonsWrap.hidden = (form.mediaType.value!=='series'); });

  async function onSave(e){
    e.preventDefault();
    const mediaType=form.mediaType.value;
    const seasons=(mediaType==='series') ? U.clamp(form.seasons.value||1,1,99) : null;
    const payload={
      id: form.id.value || U.uid('media'),
      mediaType,
      seasons,
      title: form.title.value,
      rating: U.clamp(form.rating.value,1,10),
      date: form.date.value,
      where: form.where.value,
      when: form.when.value,
      desc: form.desc.value,
      opinion: form.opinion.value,
      genres: parseGenres(form.genres.value),
      collection: form.collection.value||'none'
    };
    if(!payload.title.trim()) return alert('⚠️ Nome é obrigatório.');
    if(payload.mediaType==='series' && (!payload.seasons || payload.seasons<1)) return alert('⚠️ Informe temporadas.');

    const file=form.image.files?.[0]||null;
    const idx=list.findIndex(x=>x.id===payload.id);
    if(idx>=0){
      const prev=list[idx];
      let img={ imageId: prev.imageId??null, imageData: prev.imageData??null };
      if(file){ await S.deleteImage(prev); img = await S.saveImageFile(file, {quality:0.82}); }
      list[idx]=normalizeItem({...prev, ...payload, ...img, createdAt: prev.createdAt, updatedAt: new Date().toISOString()});
    } else {
      const img=file ? await S.saveImageFile(file, {quality:0.82}) : {imageId:null, imageData:null};
      list.push(normalizeItem({...payload, ...img, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()}));
    }

    persist();
    closeModal();
    await render();
  }

  async function onDelete(){
    if(!selectedId) return;
    const idx=list.findIndex(x=>x.id===selectedId);
    if(idx<0) return;
    const item=list[idx];
    if(!confirm(`🗑️ Excluir "${item.title}"?`)) return;
    await S.deleteImage(item);
    list.splice(idx,1);
    persist();
    closeModal();
    await render();
  }

  async function renderCollections(){
    const top10=list.filter(x=>x.collection==='top10').sort((a,b)=>(b.rating||0)-(a.rating||0)).slice(0,10);
    const rewatch=list.filter(x=>x.collection==='rewatch').sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    await renderGrid(gridTop10, top10);
    await renderGrid(gridRewatch, rewatch);
  }


  function drawAxes(ctx, w, h, pad){
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, pad);
    ctx.lineTo(pad, h-pad);
    ctx.lineTo(w-pad, h-pad);
    ctx.stroke();
  }
  function drawLineChart(canvas, points, color){
    if(!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0,0,w,h);
    const pad = 34;
    drawAxes(ctx,w,h,pad);
    if(points.length < 2){
      ctx.fillStyle = 'rgba(233,233,240,0.65)';
      ctx.fillText('Sem dados suficientes', pad, pad+14);
      return;
    }
    const xs = points.map(p=>p.x);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = 1, maxY = 10;
    const X = (x)=> pad + ((x-minX)/(maxX-minX||1))*(w-pad*2);
    const Y = (y)=> (h-pad) - ((y-minY)/(maxY-minY))*(h-pad*2);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    for(let i=1;i<=4;i++){
      const yy = pad + i*(h-pad*2)/5;
      ctx.beginPath(); ctx.moveTo(pad, yy); ctx.lineTo(w-pad, yy); ctx.stroke();
    }
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p,i)=>{ const x=X(p.x), y=Y(p.y); if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y); });
    ctx.stroke();
    ctx.fillStyle = color;
    points.forEach(p=>{ const x=X(p.x), y=Y(p.y); ctx.beginPath(); ctx.arc(x,y,3.3,0,Math.PI*2); ctx.fill(); });
  }
  function drawBarChart(canvas, bars, color){
    if(!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0,0,w,h);
    const pad = 34;
    drawAxes(ctx,w,h,pad);
    if(!bars.length){
      ctx.fillStyle = 'rgba(233,233,240,0.65)';
      ctx.fillText('Sem dados', pad, pad+14);
      return;
    }
    const maxV = Math.max(...bars.map(b=>b.value), 1);
    const bw = (w - pad*2) / bars.length;
    bars.forEach((b,i)=>{
      const x = pad + i*bw + 6;
      const barW = Math.max(10, bw-12);
      const barH = (b.value/maxV) * (h-pad*2);
      const y = (h-pad) - barH;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, barW, barH);
      ctx.fillStyle = 'rgba(233,233,240,0.72)';
      ctx.font = '11px system-ui';
      const label = b.label.length>10 ? b.label.slice(0,10)+'…' : b.label;
      ctx.fillText(label, x, h-pad+16);
    });
  }


  function renderCharts(){
    const sorted=[...list].filter(x=>x.date).sort((a,b)=>(a.date||'').localeCompare(b.date||''));
    const points=sorted.map((it,i)=>({x:i, y:Number(it.rating)||0}));
    drawLineChart(chartRatings, points, 'rgba(229,9,20,0.85)');
    const counts=new Map();
    for(const it of list) for(const g of (it.genres||[])) counts.set(g,(counts.get(g)||0)+1);
    const bars=Array.from(counts.entries()).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([label,value])=>({label,value}));
    drawBarChart(chartGenres, bars, 'rgba(229,9,20,0.75)');
  }

  btnAdd?.addEventListener('click', openAdd);
  btnClose?.addEventListener('click', closeModal);
  btnCancel?.addEventListener('click', closeModal);
  btnDelete?.addEventListener('click', onDelete);
  form?.addEventListener('submit', onSave);

  grid?.addEventListener('click', (e)=>{
    const card=e.target.closest('.card'); if(!card) return;
    const id=card.dataset.id;
    sessionStorage.setItem(LAST_KEY, id);
    updateDetailsButton();
    window.location.href = `details.html?type=films&id=${encodeURIComponent(id)}`;
  });

  const rerender = U.debounce(render, 120);
  q?.addEventListener('input', rerender);
  sort?.addEventListener('change', rerender);
  minRating?.addEventListener('input', rerender);
  mediaTypeFilter?.addEventListener('change', rerender);
  genreFilter?.addEventListener('input', rerender);
  collectionFilter?.addEventListener('change', rerender);

  btnExport?.addEventListener('click', ()=>{
    const json=S.exportBackup();
    U.downloadText(`mediavault_filmes_series_${new Date().toISOString().slice(0,10)}.json`, json);
  });

  importFile?.addEventListener('change', async ()=>{
    const file=importFile.files?.[0]; if(!file) return;
    try{
      const text=await file.text();
      await S.importBackup(text,'merge');
      list=S.getList(TYPE);
      migrate();
      alert('✅ Importado!');
      await render();
    }catch(err){
      alert('❌ Falha ao importar: ' + (err?.message || err));
    }finally{ importFile.value=''; }
  });

  const params=new URLSearchParams(location.search);
  if(params.get('new')==='1') setTimeout(openAdd,80);
  const editId=params.get('edit');
  if(editId){ const it=list.find(x=>x.id===editId); if(it) setTimeout(()=>openEdit(it),80); }
  const viewParam=params.get('view');
  if(viewParam==='analytics') setTimeout(()=>setView('analytics'),30);

  updateDetailsButton();
  setView('library');
  render();
})();
