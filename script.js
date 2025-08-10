
  

  const API_BASE = 'https://api.alquran.cloud/v1'; // public alquran.cloud API — no key


  const surahListEl = document.getElementById('surahList');
  const viewerEl = document.getElementById('viewer');
  const currentTitle = document.getElementById('currentTitle');
  const currentMeta = document.getElementById('currentMeta');
  const audioPlayer = document.getElementById('audioPlayer');
  const searchInput = document.getElementById('searchInput');
  const editionSelect = document.getElementById('editionSelect');
  const apiBaseLabel = document.getElementById('apiBase');

  apiBaseLabel.textContent = new URL(API_BASE).host;

  let surahIndex = [];
  let currentSurah = null;
  let currentAudioQueue = [];
  let isPlayingQueue = false;


  function el(tag, attrs = {}, children = []) {
    const e = document.createElement(tag);


    if (attrs && typeof attrs === 'object') {
      Object.entries(attrs).forEach(([k, v]) => {
        try {
          if (k === 'class') e.className = v;
          else if (v === null || v === undefined) e.setAttribute(k, '');
          else e.setAttribute(k, String(v));
        } catch (err) {
         

          console.warn('Failed to set attribute', k, v, err);
        }
      });
    }

    const appendChildContent = (parent, child) => {
      if (child === null || child === undefined) return;
      if (Array.isArray(child)) {
        child.forEach(c => appendChildContent(parent, c));
        return;
      }
      
      if (typeof Node !== 'undefined' && child instanceof Node) {
        parent.appendChild(child);
        return;
      }
      
      parent.appendChild(document.createTextNode(String(child)));
    };

    appendChildContent(e, children);
    return e;
  }

  async function fetchJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status + ' - ' + url);
    return res.json();
  }

  // Loading surah list
  async function loadSurahList(){
    surahListEl.innerHTML = 'Loading...';
    try{
      const data = await fetchJson(API_BASE + '/surah');
      if(data && data.data && Array.isArray(data.data)){
        surahIndex = data.data;
        renderSurahList(surahIndex);
      } else throw new Error('Invalid response');
    }catch(err){
      surahListEl.innerHTML = '<div style="color:#f88">Gagal load daftar surah — cek koneksi atau endpoint. '+(err && err.message ? err.message : '')+' </div>';
      console.error(err);
    }
  }

  function renderSurahList(list){
    surahListEl.innerHTML='';
    if(!Array.isArray(list) || list.length === 0){
      surahListEl.innerHTML = '<div class="surah-meta">No surah found.</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    list.forEach(s=>{
     
      const left = el('div',{},[
        el('div',{}, s.englishName + ' — ' + s.name),
        el('div',{class:'surah-meta'}, s.number + ' • ' + (s.englishNameTranslation || '') + ' • ' + (s.revelationType || ''))
      ]);

      const right = el('div',{class:'surah-meta'}, s.number);

      const item = el('div',{class:'surah-item'}, [ left, right ]);
      item.addEventListener('click', ()=>selectSurah(s.number));
      frag.appendChild(item);
    });
    surahListEl.appendChild(frag);
  }

  
  async function selectSurah(id){
    viewerEl.innerHTML = 'Loading surah...';
    currentTitle.textContent = 'Loading...';
    try{
      const chosenEdition = editionSelect.value;
      const endpoints = [
        API_BASE + '/surah/' + id + '/quran-uthmani',
        API_BASE + '/surah/' + id + '/' + chosenEdition,
        API_BASE + '/surah/' + id + '/ar.alafasy'
      ];

      const results = await Promise.allSettled(endpoints.map(u=>fetchJson(u)));
      const [arabRes, transRes, audioRes] = results;

      const arab = arabRes.status === 'fulfilled' && arabRes.value && arabRes.value.data ? arabRes.value.data : null;
      const trans = transRes.status === 'fulfilled' && transRes.value && transRes.value.data ? transRes.value.data : null;
      const audio = audioRes.status === 'fulfilled' && audioRes.value && audioRes.value.data ? audioRes.value.data : null;

      currentSurah = {arab, trans, audio};

      currentTitle.textContent = (arab ? arab.englishName + ' — ' + arab.name : 'Surah ' + id);
      currentMeta.textContent = (arab ? (arab.englishNameTranslation + ' • ' + arab.revelationType + ' • Ayat: ' + arab.numberOfAyahs) : '');

      if(!arab && !trans) throw new Error('Both Arabic and translation failed to load.');

      // prefer arab for ayah count - fallback to translation ayahs if needed
      const ayahs = (arab && Array.isArray(arab.ayahs) && arab.ayahs.length) ? arab.ayahs : (trans && Array.isArray(trans.ayahs) ? trans.ayahs : []);

      viewerEl.innerHTML = '';

      // Use fragment to minimize reflows
      const frag = document.createDocumentFragment();
      ayahs.forEach((ayah, i) => {
        const arabText = (arab && arab.ayahs && arab.ayahs[i] && arab.ayahs[i].text) ? arab.ayahs[i].text : '';
        const transText = (trans && trans.ayahs && trans.ayahs[i] && trans.ayahs[i].text) ? trans.ayahs[i].text : '';
        const audioUrl = (audio && audio.ayahs && audio.ayahs[i] && audio.ayahs[i].audio) ? audio.ayahs[i].audio : null;

        const ayaEl = el('div',{class:'aya'}, [
          el('div',{class:'arab'}, arabText || ''),
          el('div',{class:'trans'}, transText || '')
        ]);

        if(audioUrl){
          const pbtn = el('button',{class:'small btn-ghost'}, '▶️ Play ayat');
          pbtn.addEventListener('click', ()=>{ playUrl(audioUrl); });
          ayaEl.appendChild(pbtn);
        }
        frag.appendChild(ayaEl);
      });

      viewerEl.appendChild(frag);

     
      if(audio && Array.isArray(audio.ayahs) && audio.ayahs.length){
        currentAudioQueue = audio.ayahs.map(a => a.audio).filter(Boolean);
      } else {
        currentAudioQueue = [];
      }

     
      try { localStorage.setItem('lastSurah', String(id)); } catch(e){/* ignore */}

    }catch(err){
      viewerEl.innerHTML = '<div style="color:#f88">Gagal memuat surah: ' + (err && err.message ? err.message : String(err)) + '</div>';
      console.error(err);
      currentTitle.textContent = 'Error';
      currentMeta.textContent = '';
    }
  }

  function playUrl(url){
    try{
      audioPlayer.src = url;
      audioPlayer.play().catch(e=>console.warn('play failed',e));
    }catch(e){
      console.warn('Audio play error', e);
    }
  }

  async function playQueue(){
    if(!currentAudioQueue || currentAudioQueue.length === 0) return alert('Audio reciter for this surah not available.');
    isPlayingQueue = true;
    let idx = 0;
    audioPlayer.src = currentAudioQueue[idx];
    audioPlayer.play().catch(()=>{});
    audioPlayer.onended = ()=>{
      idx++;
      if(idx < currentAudioQueue.length && isPlayingQueue){
        audioPlayer.src = currentAudioQueue[idx];
        audioPlayer.play().catch(()=>{});
      } else {
        isPlayingQueue = false;
        audioPlayer.onended = null;
      }
    }
  }

  
  function doSearch(q){
    q = (q||'').trim().toLowerCase();
    if(!q) return renderSurahList(surahIndex);
    const filtered = surahIndex.filter(s => ((s.name || '') + ' ' + (s.englishName || '') + ' ' + (s.englishNameTranslation || '') ).toLowerCase().includes(q));
    renderSurahList(filtered);
  }

  // restore last
  function restoreLast(){
    try{
      const last = localStorage.getItem('lastSurah');
      if(last) selectSurah(last);
    }catch(e){/* ignore */}
  }


  document.getElementById('playSurah').addEventListener('click', ()=>playQueue());
  document.getElementById('pause').addEventListener('click', ()=>{ isPlayingQueue=false; audioPlayer.pause(); });
  document.getElementById('refreshBtn').addEventListener('click', ()=>{ loadSurahList(); viewerEl.innerHTML=''; currentTitle.textContent='Pilih Surah'; currentMeta.textContent='—'; });
  document.getElementById('bookmark').addEventListener('click', ()=>{ try{ localStorage.setItem('bookmark', JSON.stringify({surah: currentTitle.textContent, time: new Date().toISOString()})); alert('Disimpan ke bookmark.'); }catch(e){alert('Bookmark gagal.')} });

  searchInput.addEventListener('input', (e)=>{ doSearch(e.target.value); });
  editionSelect.addEventListener('change', ()=>{ if(currentSurah) { const id = currentSurah.arab? currentSurah.arab.number : null; if(id) selectSurah(id); } });


  loadSurahList().then(restoreLast).catch(()=>{});


  window.addEventListener('error', (ev)=>{
    console.error('Global error', ev.error || ev.message || ev);
  });
  window.addEventListener('unhandledrejection', (ev)=>{
    console.error('Unhandled rejection', ev.reason || ev);
  });

