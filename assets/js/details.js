(function(){
  const U = window.MV.utils;
  const S = window.MV.storage;
  U.registerSW();
  U.attachRipples();

  const params = new URLSearchParams(location.search);
  const type = params.get('type');
  const id = params.get('id');

  const el = document.getElementById('detailsContainer');
  const pageTitle = document.getElementById('pageTitle');
  const pageSubtitle = document.getElementById('pageSubtitle');

  const btnBack = document.getElementById('btnBack');
  const btnToggleTop = document.getElementById('btnToggleTop');
  const btnToggleAlt = document.getElementById('btnToggleAlt');
  const btnEdit = document.getElementById('btnEdit');
  const btnDelete = document.getElementById('btnDelete');

  const btnGoAnalytics = document.getElementById('btnGoAnalytics');
  const btnGoLibrary = document.getElementById('btnGoLibrary');

  if(!type || !id){
    pageTitle.textContent = '🧾 Detalhes';
    pageSubtitle.textContent = 'Parâmetros inválidos.';
    if(el) el.innerHTML = '<p class="muted">Nada para exibir.</p>';
    return;
  }

  const listName = (type === 'games') ? 'games' : 'films';
  const isFilms = (type !== 'games');

  btnBack.href = isFilms ? './films.html' : './games.html';
  btnGoLibrary.href = isFilms ? './films.html' : './games.html';
  btnGoAnalytics.href = isFilms ? './films.html?view=analytics' : './games.html?view=analytics';

  function colLabels(){
    if(isFilms) return { alt: 'Reassistir', altKey: 'rewatch' };
    return { alt: 'Rejogar', altKey: 'replay' };
  }

  function persist(list){ S.setList(listName, list); }

  async function render(){
    const list = S.getList(listName);
    const item = list.find(x=>x.id === id);

    if(!item){
      pageTitle.textContent = '❓ Não encontrado';
      pageSubtitle.textContent = 'Esse item não existe mais.';
      if(el) el.innerHTML = '<p class="muted">Item removido.</p>';
      return;
    }

    pageTitle.textContent = item.title || '🧾 Detalhes';

    const { alt, altKey } = colLabels();
    btnToggleAlt.querySelector?.('.label') && (btnToggleAlt.querySelector('.label').textContent = alt);

    if(isFilms){
      const mt = item.mediaType === 'series' ? `📺 Série • ${item.seasons||1} temporadas` : '🎬 Filme';
      pageSubtitle.textContent = mt;
    } else {
      pageSubtitle.textContent = `🎮 Jogo • ${item.playState || ''}`;
    }

    btnToggleTop.classList.toggle('active', item.collection === 'top10');
    btnToggleAlt.classList.toggle('active', item.collection === altKey);

    const { url, revoke } = await S.getImageURL(item);
    if(revoke) window.addEventListener('beforeunload', revoke, { once: true });

    const genres = (item.genres||[]);

    const extraTag = isFilms
      ? (item.mediaType === 'series' ? `📺 ${item.seasons||1} temporadas` : '🎬 Filme')
      : `🎮 ${U.escapeHtml(item.playState || '')}`;

    const where = item.where ? `<span class="tag">📍 ${U.escapeHtml(item.where)}</span>` : '';
    const when = item.when ? `<span class="tag">⏱️ ${U.escapeHtml(item.when)}</span>` : '';
    const date = item.date ? `<span class="tag">📅 ${U.formatDateBR(item.date)}</span>` : '';
    const rating = `<span class="tag">⭐ ${U.clamp(item.rating,1,10)}</span>`;

    if(el){
      el.innerHTML = `
        <div class="posterbox">
          <img src="${url || ''}" alt="Capa" onerror="this.style.display='none'" />
        </div>
        <div>
          <h2 class="glitch" data-text="${U.escapeHtml(item.title || '')}">${U.escapeHtml(item.title || '')}</h2>
          <div class="meta">
            <span class="tag">${extraTag}</span>
            ${rating}
            ${date}
            ${where}
            ${when}
          </div>

          ${genres.length ? `<div class="section"><h3>🏷️ Gêneros</h3><p>${genres.map(U.escapeHtml).join(' • ')}</p></div>` : ''}
          ${item.desc ? `<div class="section"><h3>📝 Descrição</h3><p>${U.escapeHtml(item.desc).replaceAll('\n','<br>')}</p></div>` : ''}
          ${item.opinion ? `<div class="section"><h3>💬 Opinião</h3><p>${U.escapeHtml(item.opinion).replaceAll('\n','<br>')}</p></div>` : ''}
        </div>
      `;
    }

    btnEdit.onclick = () => {
      window.location.href = isFilms ? `./films.html?edit=${encodeURIComponent(id)}` : `./games.html?edit=${encodeURIComponent(id)}`;
    };

    btnDelete.onclick = async () => {
      const again = S.getList(listName);
      const idx = again.findIndex(x=>x.id === id);
      if(idx < 0) return;
      const it = again[idx];
      if(!confirm(`🗑️ Excluir "${it.title}"?`)) return;
      await S.deleteImage(it);
      again.splice(idx,1);
      persist(again);
      window.location.href = isFilms ? './films.html' : './games.html';
    };

    btnToggleTop.onclick = () => toggleCollection('top10');
    btnToggleAlt.onclick = () => toggleCollection(altKey);

    function toggleCollection(kind){
      const again = S.getList(listName);
      const idx = again.findIndex(x=>x.id === id);
      if(idx < 0) return;
      const it = again[idx];
      it.collection = (it.collection === kind) ? 'none' : kind;
      it.updatedAt = new Date().toISOString();
      again[idx] = it;
      persist(again);
      render();
    }
  }

  render();
})();
