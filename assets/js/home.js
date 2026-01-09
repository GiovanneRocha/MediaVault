(function(){
  const U = window.MV.utils;
  const S = window.MV.storage;
  U.registerSW();
  U.attachRipples();

  for (const el of document.querySelectorAll('[data-go]')) {
    const go = () => (window.location.href = el.getAttribute('data-go'));
    el.addEventListener('click', go);
    el.addEventListener('keydown', (e)=>{
      if(e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
    });
  }

  const btnExport = document.getElementById('btnExport');
  const importFile = document.getElementById('importFile');

  btnExport?.addEventListener('click', ()=>{
    const json = S.exportBackup();
    const name = `mediavault-backup_${new Date().toISOString().slice(0,10)}.json`;
    U.downloadText(name, json);
  });

  importFile?.addEventListener('change', async ()=>{
    const file = importFile.files?.[0];
    if(!file) return;
    try{
      const text = await file.text();
      await S.importBackup(text, 'merge');
      alert('✅ Backup importado com sucesso!');
      renderHome();
    }catch(err){
      alert('❌ Falha ao importar: ' + (err?.message || err));
    }finally{ importFile.value = ''; }
  });

  async function renderThumbs(containerId, items){
    const el = document.getElementById(containerId);
    if(!el) return;
    el.innerHTML = '';

    const top3 = [...items].sort((a,b)=> (b.date||'').localeCompare(a.date||'')).slice(0,3);
    for(const it of top3){
      const t = document.createElement('div');
      t.className = 'thumb';
      const img = document.createElement('img');
      img.alt = it.title ? `Capa de ${it.title}` : 'Capa';
      const { url } = await S.getImageURL(it);
      img.src = url || ('data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#0d0d12"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="rgba(255,255,255,.65)" font-size="22" font-family="Arial">Sem imagem</text></svg>`));
      t.appendChild(img);
      el.appendChild(t);
    }
  }

  async function renderHome(){
    const data = S.loadAll();
    const films = data.films || [];
    const games = data.games || [];

    document.getElementById('kpiFilms').textContent = String(films.length);
    document.getElementById('kpiGames').textContent = String(games.length);

    const avgF = U.average(films, x=>Number(x.rating));
    const avgG = U.average(games, x=>Number(x.rating));
    document.getElementById('kpiFilmsAvg').textContent = avgF ? avgF.toFixed(1) : '–';
    document.getElementById('kpiGamesAvg').textContent = avgG ? avgG.toFixed(1) : '–';

    await renderThumbs('recentFilms', films);
    await renderThumbs('recentGames', games);
  }

  renderHome();
})();
