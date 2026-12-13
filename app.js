(() => {
  const CATEGORIES = [
    {id:'view',name:'Красивый вид',emoji:'🌅',color:'#e89a38',bg:'#fff4e4'},
    {id:'food',name:'Еда и кофе',emoji:'☕',color:'#b77943',bg:'#f8eee6'},
    {id:'bar',name:'Бары и вечеринки',emoji:'🍸',color:'#9066c7',bg:'#f2edfb'},
    {id:'walk',name:'Прогулки',emoji:'🌳',color:'#35a477',bg:'#e8f7f0'},
    {id:'abandoned',name:'Заброшенные места',emoji:'🏚️',color:'#748196',bg:'#edf0f4'},
    {id:'meet',name:'Места встреч',emoji:'📍',color:'#3478d4',bg:'#eaf1ff'},
    {id:'other',name:'Другое',emoji:'✨',color:'#d17a9a',bg:'#fbedf2'}
  ];
  const $ = id => document.getElementById(id);
  const cfg = window.APP_CONFIG || {};
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_PUBLISHABLE_KEY && !cfg.SUPABASE_URL.includes('ВСТАВЬТЕ') && !cfg.SUPABASE_PUBLISHABLE_KEY.includes('ВСТАВЬТЕ');
  const supabase = configured && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY) : null;
  const localKey = 'nash-voronezh-demo-v1';
  let places = [], activeCategory = 'all', selectedCoords = null, selectedPlace = null, realtime = null, toastTimer;
  const map = L.map('map',{zoomControl:false}).setView([51.6755,39.2089],12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
  L.control.zoom({position:'bottomright'}).addTo(map);
  const markers = L.layerGroup().addTo(map);
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const category = id => CATEGORIES.find(c=>c.id===id) || CATEGORIES.at(-1);
  const notify = msg => { $('toast').textContent=msg; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2800); };
  const dateLabel = value => { try{return new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short'}).format(new Date(value));}catch{return '';} };
  function setConnection(state,text){$('connection').className='connection '+state;$('connection').innerHTML='<i></i> '+text;}
  function loadLocal(){try{return JSON.parse(localStorage.getItem(localKey)||'[]')}catch{return []}}
  function saveLocal(){localStorage.setItem(localKey,JSON.stringify(places));}
  async function loadPlaces(){
    if(!supabase){places=loadLocal();setConnection('offline','Демо-режим');notify('Демо-режим: точки сохраняются только в этом браузере. Подключи Supabase для общей карты.');}
    else {setConnection('','Загрузка…');const {data,error}=await supabase.from('places').select('*').order('created_at',{ascending:false});if(error){setConnection('offline','Ошибка базы');notify('Не удалось загрузить точки: '+error.message);places=[];}else{places=data||[];setConnection('online','Общая карта онлайн');subscribe();}}
    render();
  }
  function subscribe(){if(!supabase)return;realtime=supabase.channel('public-places').on('postgres_changes',{event:'*',schema:'public',table:'places'},payload=>{if(payload.eventType==='INSERT'&&!places.some(p=>p.id===payload.new.id))places.unshift(payload.new);if(payload.eventType==='UPDATE')places=places.map(p=>p.id===payload.new.id?payload.new:p);if(payload.eventType==='DELETE')places=places.filter(p=>p.id!==payload.old.id);render();}).subscribe(status=>{if(status==='SUBSCRIBED')setConnection('online','Общая карта онлайн');});}
  function renderFilters(){ $('filters').innerHTML=[{id:'all',name:'Все места',emoji:'✦',color:'#2463d4',bg:'#eaf1ff'},...CATEGORIES].map(c=>`<button class="filter ${activeCategory===c.id?'active':''}" data-filter="${c.id}"><span class="emoji">${c.emoji}</span>${c.name}</button>`).join('');$('filters').querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{activeCategory=b.dataset.filter;render();})); }
  function filtered(){const q=$('search').value.trim().toLowerCase();let list=places.filter(p=>(activeCategory==='all'||p.category===activeCategory)&&(!q||[p.name,p.description,p.author,category(p.category).name].join(' ').toLowerCase().includes(q)));const sort=$('sort').value;if(sort==='old')list.sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));else if(sort==='name')list.sort((a,b)=>a.name.localeCompare(b.name,'ru'));else list.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));return list;}
  function render(){renderFilters();const list=filtered();$('count').textContent=`${places.length} ${places.length===1?'место':places.length<5?'места':'мест'}`;$('placeList').innerHTML=list.length?list.map(p=>{const c=category(p.category);return `<article class="place-card" data-id="${esc(p.id)}"><div class="place-icon" style="background:${c.bg}">${c.emoji}</div><div><b>${esc(p.name)}</b><small>${c.name}${p.author?' · '+esc(p.author):''}</small>${p.description?`<p>${esc(p.description)}</p>`:''}</div></article>`}).join(''):'<div class="empty-list">Пока ничего не найдено.<br>Добавь первую точку на карту.</div>';
    $('placeList').querySelectorAll('[data-id]').forEach(el=>el.addEventListener('click',()=>{const p=places.find(x=>String(x.id)===el.dataset.id);if(p){map.setView([p.lat,p.lng],16,{animate:true});showInfo(p);}}));
    markers.clearLayers();list.forEach(p=>{if(!Number.isFinite(Number(p.lat))||!Number.isFinite(Number(p.lng)))return;const c=category(p.category);const icon=L.divIcon({className:'custom-pin',html:`<div class="pin-core" style="background:${c.color}"><span>${c.emoji}</span></div>`,iconSize:[34,34],iconAnchor:[17,30],popupAnchor:[0,-28]});const marker=L.marker([p.lat,p.lng],{icon}).addTo(markers);marker.bindPopup(`<div class="popup-title">${esc(p.name)}</div><div class="popup-sub">${c.emoji} ${c.name}</div>`);marker.on('click',()=>showInfo(p));});
  }
  function openAdd(coords){selectedCoords=coords;$('coordsText').textContent=coords?`Координаты: ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`:'Сначала выбери точку на карте';$('placeForm').reset();$('formError').textContent='';$('placeCategory').value='view';$('placeDialog').showModal();setTimeout(()=>$('placeName').focus(),80);}
  function closeAdd(){$('placeDialog').close();selectedCoords=null;}
  function showInfo(p){selectedPlace=p;const c=category(p.category);$('infoTitle').textContent=p.name;$('infoContent').innerHTML=`<div class="info-meta">${c.emoji} ${c.name}${p.author?' · Добавил(а): '+esc(p.author):''}${p.created_at?' · '+dateLabel(p.created_at):''}</div>${p.photo_url?`<img class="info-photo" src="${esc(p.photo_url)}" alt="Фото места" referrerpolicy="no-referrer" onerror="this.style.display='none'">`:''}<p>${esc(p.description||'Описание не добавлено.')}</p><div class="info-meta">${Number(p.lat).toFixed(5)}, ${Number(p.lng).toFixed(5)}</div>`;$('infoDialog').showModal();}
  async function deleteSelected(){if(!selectedPlace||!confirm('Удалить эту точку с общей карты?'))return;if(supabase){const {error}=await supabase.from('places').delete().eq('id',selectedPlace.id);if(error){notify('Не удалось удалить: '+error.message);return;}}else{places=places.filter(p=>p.id!==selectedPlace.id);saveLocal();render();} $('infoDialog').close();notify('Точка удалена.');}
  $('placeForm').addEventListener('submit',async e=>{e.preventDefault();if(!selectedCoords){$('formError').textContent='Выбери место нажатием на карту.';return;}const item={name:$('placeName').value.trim(),category:$('placeCategory').value,author:$('placeAuthor').value.trim(),description:$('placeDescription').value.trim(),photo_url:$('placePhoto').value.trim()||null,lat:selectedCoords.lat,lng:selectedCoords.lng};if(!item.name){$('formError').textContent='Укажи название места.';return;}$('savePlace').disabled=true;$('savePlace').textContent='Сохраняем…';
    if(supabase){const {data,error}=await supabase.from('places').insert(item).select().single();if(error){$('formError').textContent='Ошибка сохранения: '+error.message;$('savePlace').disabled=false;$('savePlace').textContent='Сохранить точку';return;}if(!places.some(p=>p.id===data.id))places.unshift(data);}else{item.id='local-'+Date.now();item.created_at=new Date().toISOString();places.unshift(item);saveLocal();}
    closeAdd();$('savePlace').disabled=false;$('savePlace').textContent='Сохранить точку';render();map.setView([item.lat,item.lng],16);notify(supabase?'Место добавлено для всех участников!':'Сохранено локально. Для общей карты подключи Supabase.');
  });
  map.on('click',e=>openAdd(e.latlng));$('addTop').addEventListener('click',()=>{notify('Нажми на нужное место на карте, чтобы поставить метку.');if(window.innerWidth<=800)map.setView([51.6755,39.2089],12);});$('closeDialog').onclick=closeAdd;$('cancelDialog').onclick=closeAdd;$('closeInfo').onclick=()=>$('infoDialog').close();$('closeInfoBottom').onclick=()=>$('infoDialog').close();$('deletePlace').onclick=deleteSelected;$('search').addEventListener('input',render);$('sort').addEventListener('change',render);$('clearFilter').addEventListener('click',()=>{activeCategory='all';$('search').value='';render();});
  $('locate').addEventListener('click',()=>{if(!navigator.geolocation){notify('Геолокация не поддерживается браузером.');return;}navigator.geolocation.getCurrentPosition(pos=>map.flyTo([pos.coords.latitude,pos.coords.longitude],16),()=>notify('Не удалось определить местоположение. Проверь разрешение браузера.'),{enableHighAccuracy:true,timeout:10000});});
  $('placeCategory').innerHTML=CATEGORIES.map(c=>`<option value="${c.id}">${c.emoji} ${c.name}</option>`).join('');loadPlaces();
})();
