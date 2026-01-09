(function(){
  const MV = (window.MV = window.MV || {});

  function uid(prefix='id'){ return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,9)}`; }
  function clamp(n,min,max){ const x=Number(n); if(Number.isNaN(x)) return min; return Math.min(max, Math.max(min,x)); }
  function toISODateInputValue(date=new Date()){ const tzOffset=date.getTimezoneOffset()*60000; const local=new Date(date.getTime()-tzOffset); return local.toISOString().slice(0,10); }
  function formatDateBR(iso){ if(!iso) return '—'; try{ return new Date(iso+'T00:00:00').toLocaleDateString('pt-BR'); }catch{ return iso; } }
  function average(arr, pick=(x)=>x){ if(!arr||!arr.length) return null; const nums=arr.map(pick).filter(n=>Number.isFinite(n)); if(!nums.length) return null; return nums.reduce((a,b)=>a+b,0)/nums.length; }
  function downloadText(filename, text, mime='application/json'){ const blob=new Blob([text],{type:mime}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),5000); }
  function debounce(fn, ms=200){ let t; return (...args)=>{ clearTimeout(t); t=setTimeout(()=>fn(...args), ms); }; }
  function escapeHtml(str=''){ return String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;'); }
  function canUseServiceWorker(){ const p=location.protocol; const isLocal=(location.hostname==='localhost'||location.hostname==='127.0.0.1'); return ('serviceWorker' in navigator) && (p==='https:'||(p==='http:'&&isLocal)); }
  function registerSW(){ if(!canUseServiceWorker()) return; window.addEventListener('load', ()=>{ navigator.serviceWorker.register('./service-worker.js').catch(()=>{}); }); }
  function dialogSafeShow(dlg){ if(!dlg) return; if(typeof dlg.showModal==='function') dlg.showModal(); else dlg.setAttribute('open',''); }
  function dialogSafeClose(dlg){ if(!dlg) return; if(typeof dlg.close==='function') dlg.close(); else dlg.removeAttribute('open'); }

  function attachRipples(root=document){
    const targets = root.querySelectorAll('.btn');
    targets.forEach((btn)=>{
      if(btn.dataset.rippleBound==='1') return;
      btn.dataset.rippleBound='1';
      btn.addEventListener('pointerdown', (e)=>{
        if(btn.disabled) return;
        const rect=btn.getBoundingClientRect();
        const x=e.clientX-rect.left; const y=e.clientY-rect.top;
        const r=document.createElement('span');
        r.className='ripple'; r.style.left=x+'px'; r.style.top=y+'px';
        btn.appendChild(r);
        r.addEventListener('animationend', ()=>r.remove(), {once:true});
      }, {passive:true});
    });
  }

  MV.utils = { uid, clamp, toISODateInputValue, formatDateBR, average, downloadText, debounce, escapeHtml, canUseServiceWorker, registerSW, dialogSafeShow, dialogSafeClose, attachRipples };
})();
