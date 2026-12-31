'use strict';
const api=window.honggua;
let state={language:'en',theme:'dark',concurrency:3,media:[],jobs:[],license:{status:'loading',allowed:false,daysRemaining:0,productConfigured:false},version:'0.0.1'},page='browse',selected=new Set(),query='',playing=null,auto=true,lastSaved=0,busy=false,loaded=false,agreementText=null,agreementLoading=false,agreementError=false,showAgreement=false,licenseWorking=false,licenseFeedback='',licenseFeedbackError=false,collectionFilter='',categoryFilter='',watchFilter='',sortFilter='newest',editing=null,mergeMode='fast';
const $=id=>document.getElementById(id);
const T=key=>window.messages[state.language]?.[key]??window.messages.en[key]??window.messages.en.OPERATION_FAILED;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const B=(key,act,opts='',disabled=false)=>'<button type="button" class="btn '+opts+'" data-action="'+act+'" '+(disabled?'disabled':'')+'>'+esc(T(key))+'</button>';
const bytes=n=>{if(!Number.isFinite(n)||n<0)return '—';const i=Math.min(3,n?Math.floor(Math.log(n)/Math.log(1024)):0);return (n/1024**i).toFixed(i?1:0)+' '+['B','KB','MB','GB'][i]};
const pages=[['browse','⌕'],['ranking','▥'],['newReleases','✦'],['library','▦'],['add','＋'],['player','▷'],['queue','⇩'],['market','◇'],['about','ⓘ'],['settings','⚙']];
const CATALOG_PAGES=['browse','ranking','newReleases'];
const LOCKED_PAGES=[...CATALOG_PAGES,'library','add','player','queue'];
const KIND_LABEL={movie:'catalogMovie',drama:'catalogDrama',series:'catalogSeries',animation:'catalogAnimation'};
let catalogData=null,catalogDetail=null,catalogSelection=new Set(),catalogQuery='',catalogKind='',catalogGenre='',catalogDays=7,catalogPage=1,catalogRequest=0,catalogLoading=false,catalogForm=false,catalogTimer;
const inCatalog=()=>CATALOG_PAGES.includes(page);
const localText=value=>value?.[state.language]||value?.en||value?.km||'';
function resetCatalogView(){catalogRequest++;catalogData=null;catalogDetail=null;catalogSelection.clear();catalogLoading=false;catalogForm=false;catalogPage=1;clearTimeout(catalogTimer)}
function catalogParams(){return {mode:page==='newReleases'?'new':page,query:catalogQuery,kind:catalogKind,genre:catalogGenre,days:catalogDays,page:catalogPage}}
async function loadCatalog(force=false){
 if(!inCatalog()||!state.license.allowed)return;
 const request=++catalogRequest;catalogLoading=true;
 if(!catalogData)renderCatalog();
 try{
  const result=await api.catalogList(catalogParams(),force);
  if(request!==catalogRequest||!inCatalog())return;
  catalogData=result;catalogPage=result.page;
  if(catalogDetail){try{catalogDetail=await api.catalogDetail(catalogDetail.id);if(request!==catalogRequest||!inCatalog())return;catalogSelection=new Set([...catalogSelection].filter(n=>catalogDetail.episodes.some(e=>e.number===n&&e.downloadable&&e.status==='available')))}catch{catalogDetail=null;catalogSelection.clear()}}
 }catch(e){if(request===catalogRequest){catalogData={configured:!!state.catalogSource,error:errorCode(e),items:[],total:0,pages:1,page:1,genres:[]};catalogDetail=null}}
 finally{if(request===catalogRequest){catalogLoading=false;if(inCatalog())renderCatalog()}}
}
function cover(t,rank=false){
 return '<div class="catalog-cover"><span class="placeholder" aria-hidden="true">▰</span>'+(t.poster?'<img alt="" decoding="async" loading="lazy" src="honggua-catalog://poster/'+esc(t.id)+'">':'')+(rank&&t.rank?'<span class="rank">'+esc(t.rank)+'</span>':'')+'<span class="count">'+esc(t.episodeCount??t.episodes?.length??0)+' '+esc(T('catalogEpisodes'))+'</span></div>';
}
function sourceForm(source){return '<form class="catalog-source-form" id="catalog-source-form"><div class="field"><label for="catalog-source">'+esc(T('catalogSourceUrl'))+'</label><input type="url" id="catalog-source" required maxlength="2048" autocomplete="off" placeholder="https://…/catalog.json" value="'+esc(source||'')+'"></div><label class="check"><input type="checkbox" id="catalog-permission" required>'+esc(T('catalogPermission'))+'</label><div class="row">'+B('catalogConnect','catalog-connect','primary',catalogLoading)+(catalogData?.configured?B('cancel','catalog-cancel'): '')+'</div></form>'}
function officialPanel(){return '<section class="panel official-panel"><div class="row space"><div><h2>'+esc(T('officialTitle'))+'</h2><p>'+esc(T('officialDescription'))+'</p></div><div class="controls">'+B(page==='ranking'?'officialRanking':page==='newReleases'?'officialNew':'officialBrowse','official-view','primary')+B('officialExternal','official-browser')+'</div></div></section>'}
function renderCatalog(){
 if(!inCatalog())return;
 const oldInput=$('catalog-search'),focus=oldInput===document.activeElement,caret=focus?oldInput.selectionStart:0;
 if(catalogDetail){renderCatalogDetail();return}
 if(!catalogData){$('view').innerHTML=officialPanel()+'<div class="empty" role="status">'+esc(T('loading'))+'</div>';if(!catalogLoading)void loadCatalog();return}
 const d=catalogData,source=d.source||'';
 if(!d.configured){$('view').innerHTML=officialPanel()+'<section class="panel"><h2>'+esc(T('catalogUnconfigured'))+'</h2><p>'+esc(T('catalogSetup'))+'</p>'+sourceForm('')+'</section>'+B('catalogGoLibrary','nav:library');return}
 let html=officialPanel()+'<section class="panel"><div class="row space"><div><h2>'+esc(d.provider||T('catalogSource'))+'</h2><div class="catalog-status">'+esc(d.loadedAt?T('catalogLastSync')+': '+formatDate(d.loadedAt):source)+'</div></div><div class="controls">'+B('catalogRefresh','catalog-refresh','small',catalogLoading)+B('catalogChange','catalog-source-toggle','small')+B('catalogDisconnect','catalog-disconnect','small subtle',catalogLoading)+'</div></div>'+(catalogForm?sourceForm(source):'')+(d.error?'<p class="warning" role="alert">'+esc(T(d.error))+' '+esc(T('catalogOffline'))+'</p>':'')+'</section>';
 html+='<section class="panel catalog-bar">'+field('catalogSearch','catalog-search','<input id="catalog-search" type="search" autocomplete="off" maxlength="200" value="'+esc(catalogQuery)+'" placeholder="'+esc(T('catalogSearch'))+'">')+field('category','catalog-kind','<select id="catalog-kind">'+options([['',T('catalogAllKinds')],...Object.entries(KIND_LABEL).map(([v,k])=>[v,T(k)])],catalogKind)+'</select>')+field('catalogAllGenres','catalog-genre','<select id="catalog-genre">'+options([['',T('catalogAllGenres')],...(d.genres||[]).map(([id,g])=>[id,localText(g)])],catalogGenre)+'</select>')+'</section>';
 if(page==='newReleases')html+='<div class="row toolbar catalog-duration">'+[7,14,30,90].map(n=>'<button class="btn small '+(n===catalogDays?'on':'')+'" data-action="catalog-days:'+n+'">'+n+' '+esc(T('catalogDays'))+'</button>').join('')+'</div>';
 html+='<div class="row space toolbar"><strong>'+esc(d.total||0)+' '+esc(T('catalogMatches'))+'</strong><span class="catalog-status" role="status">'+esc(catalogLoading?T('loading'):T('catalogPage')+' '+d.page+' / '+d.pages)+'</span></div>';
 html+=(d.items||[]).length?'<div class="catalog-grid">'+d.items.map(t=>'<article class="catalog-item">'+cover(t,page==='ranking')+'<div class="catalog-card-body"><h3>'+esc(localText(t.title))+'</h3><div class="catalog-status">'+esc([T(KIND_LABEL[t.kind]),localText(t.genre),t.releaseDate].filter(Boolean).join(' · '))+'</div>'+(t.downloaded?'<div class="catalog-status">'+esc(T('catalogDownloaded'))+' '+esc(t.downloaded)+'/'+esc(t.episodeCount)+'</div>':'')+B('catalogDetails','catalog-title:'+t.id,'small')+'</div></article>').join('')+'</div>':'<div class="empty">'+esc(page==='ranking'?T('catalogNoRanking'):T('catalogEmpty'))+'</div>';
 if(d.pages>1)html+='<div class="row catalog-pagination">'+B('previous','catalog-prev','',d.page<=1)+'<span>'+esc(d.page)+' / '+esc(d.pages)+'</span>'+B('next','catalog-next','',d.page>=d.pages)+'</div>';
 $('view').innerHTML=html;
 if(focus&&$('catalog-search')){$('catalog-search').focus();try{$('catalog-search').setSelectionRange(caret,caret)}catch{}}
}
function renderCatalogDetail(){
 const t=catalogDetail,d=catalogData,can=e=>e.downloadable&&e.status==='available'&&!d?.error,available=t.episodes.filter(can);
 $('view').innerHTML='<div class="row toolbar">'+B('catalogBack','catalog-back')+'</div><section class="panel catalog-detail">'+cover(t)+'<div><h2>'+esc(localText(t.title))+'</h2><p>'+esc([T(KIND_LABEL[t.kind]),localText(t.genre),t.releaseDate].filter(Boolean).join(' · '))+'</p><p>'+esc(localText(t.description))+'</p><p>'+esc(t.episodes.length)+' '+esc(T('catalogEpisodes'))+' · '+esc(t.episodes.filter(e=>e.status==='downloaded').length)+' '+esc(T('catalogDownloaded'))+'</p>'+B('catalogDownloadAll','catalog-download-all','primary',!available.length||busy)+'</div></section><section class="panel"><div class="row space"><h2>'+esc(T('catalogEpisodes'))+'</h2><div class="controls">'+B('catalogAll','catalog-all','small',!available.length)+B('catalogClear','catalog-clear','small')+'</div></div><div class="episode-grid">'+t.episodes.map(e=>'<label class="episode-option"><span><input type="checkbox" data-catalog-episode="'+e.number+'" '+(!can(e)?'disabled':'')+' '+(catalogSelection.has(e.number)&&can(e)?'checked':'')+'> '+esc(T('episode'))+' '+e.number+'</span><small>'+esc(localText(e.title))+'</small><span class="muted">'+esc(e.status==='downloaded'?T('catalogDownloaded'):e.status!=='available'?T(e.status):!e.downloadable?T('catalogUnavailable'):e.quality||T('catalogReady'))+'</span></label>').join('')+'</div><div class="catalog-download-bar"><strong id="catalog-selected">'+esc(T('selected'))+' '+catalogSelection.size+'</strong>'+B('catalogDownload','catalog-download','primary',!catalogSelection.size||busy)+'</div></section>';
}
async function openCatalogTitle(id){
 const request=++catalogRequest;try{const t=await api.catalogDetail(id);if(request!==catalogRequest||!inCatalog())return;catalogDetail=t;catalogSelection.clear();catalogLoading=false;renderCatalog()}catch(e){if(request===catalogRequest){catalogLoading=false;toast(errorText(e),true)}}
}
async function configureCatalog(source){
 if(busy)return;busy=true;
 try{const result=await api.catalogConfigure(source,true);if(!inCatalog()||!state.license.allowed)return;resetCatalogView();catalogQuery='';catalogKind='';catalogGenre='';catalogData=result;renderCatalog();if(result.error)toast(T(result.error),true)}
 catch(e){toast(errorText(e),true)}
 finally{busy=false}
}
async function downloadCatalog(all=false){
 if(busy||!catalogDetail)return;const id=catalogDetail.id;
 const numbers=all?catalogDetail.episodes.filter(e=>e.downloadable&&e.status==='available').map(e=>e.number):[...catalogSelection];
 if(!numbers.length||!confirm(T('catalogQueue')))return;
 busy=true;try{const s=await api.catalogDownload(id,numbers,true);setState(s);setPage('queue');toast(T('done'))}catch(e){toast(errorText(e),true)}finally{busy=false}
}

function nav(){ $('sidebar').innerHTML='<div class="brand"><div class="mark"><img alt="" src="../assets/icon.png"></div><div><b>Honggua<br>Movie Manager</b><small>v'+esc(state.version)+'</small></div></div><div class="nav">'+pages.slice(0,-2).map(navItem).join('')+'</div><div class="nav bottom-nav">'+pages.slice(-2).map(navItem).join('')+'</div>'; }
function navItem([key,icon]){const locked=!state.license.allowed&&LOCKED_PAGES.includes(key);return '<button '+(locked?'disabled':'')+' data-action="nav:'+key+'" class="'+(page===key?'active':'')+'" title="'+esc(T(key))+'"><span class="ico" aria-hidden="true">'+icon+'</span><span class="label">'+esc(T(key))+'</span></button>'}
function renderHeader(){const heading=page==='add'?'addTitle':page;$('top').innerHTML='<div class="heading"><h1>'+esc(T(heading))+'</h1><p>'+esc(T(page+'Desc'))+'</p></div><div class="controls"><button class="btn access-indicator" data-action="nav:market">'+esc(T(state.license.status)+(state.license.status==='trial'?' · '+state.license.daysRemaining+' '+T('daysLeft'):''))+'</button><button class="btn langbutton" data-action="language">'+(state.language==='en'?'ខ្មែរ':'EN')+'</button><button class="btn" data-action="theme" title="'+esc(T('theme'))+'">'+(state.theme==='dark'?'☀':'☾')+'</button></div>';document.documentElement.lang=state.language;document.documentElement.dataset.theme=state.theme;$('footer').textContent='Honggua Movie Manager v'+state.version+' · Ton Samith'}
function render(){if(!loaded){$('view').textContent=T('loading');return}if(!state.license.allowed&&LOCKED_PAGES.includes(page))page='market';nav();renderHeader();if(inCatalog())renderCatalog();else if(page==='library')renderLibrary();else if(page==='add')renderAdd();else if(page==='player')renderPlayer();else if(page==='queue')renderQueue();else if(page==='settings')renderSettings();else if(page==='market')renderMarket();else renderAbout();}
function setPage(p){const wasCatalog=inCatalog();if(!state.license.allowed&&LOCKED_PAGES.includes(p)){p='market';toast(T('ACCESS_REQUIRED'),true)}if(page==='player'&&p!=='player')savePosition();page=p;showAgreement=false;if(inCatalog()||wasCatalog)resetCatalogView();render()}
function setState(s,full=false){const old=state.license,wasLoaded=loaded;state=s;loaded=true;selected=new Set([...selected].filter(id=>state.media.some(m=>m.id===id)));const changed=JSON.stringify(old)!==JSON.stringify(s.license);
 if(old.status==='agreement_required'&&s.license.status!=='agreement_required')showAgreement=false;
 if(!s.license.allowed&&old.allowed){const video=$('video');if(video){video.pause();video.removeAttribute('src');video.load()}playing=null;resetCatalogView();page='market';render();return}
 if(!wasLoaded||full||(!old.allowed&&s.license.allowed)||(old.status==='agreement_required'&&s.license.status!=='agreement_required')){if(!old.allowed&&s.license.allowed&&page==='market'){page='browse';resetCatalogView()}render();return}
 if(page==='library'&&!editing&&document.activeElement!==$('search')&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))renderLibrary();if(page==='queue')renderQueue();
 if(changed){renderHeader();nav();if(page==='market'&&!$('license-key')?.value&&!$('agree')?.checked)renderMarket()}
}
function stat(label,value){return '<div class="stat"><label>'+esc(T(label))+'</label><strong>'+esc(value)+'</strong></div>'}
function filteredMedia(){const q=query.toLowerCase(),items=state.media.filter(m=>[m.title,m.collection,m.category,m.episode].some(v=>String(v??'').toLowerCase().includes(q))&&(!collectionFilter||m.collection===collectionFilter)&&(!categoryFilter||m.category===categoryFilter)&&(!watchFilter||!!m.watched===(watchFilter==='watched')));
 if(sortFilter==='title')items.sort((a,b)=>a.title.localeCompare(b.title,undefined,{numeric:true}));
 if(sortFilter==='episode')items.sort((a,b)=>(a.episode??999999)-(b.episode??999999)||a.title.localeCompare(b.title,undefined,{numeric:true}));
 return items}
function options(values,chosen){return values.map(([v,k])=>'<option value="'+esc(v)+'" '+(v===chosen?'selected':'')+'>'+esc(k)+'</option>').join('')}
function field(label,id,html){return '<div class="field compact"><label for="'+id+'">'+esc(T(label))+'</label>'+html+'</div>'}
function input(id,value='',type='text'){return '<input id="'+id+'" type="'+type+'" value="'+esc(value)+'" '+(type==='number'?'min="1" max="99999"':'maxlength="200"')+'>'}
function filters(){const values=key=>[...new Set(state.media.map(m=>m[key]).filter(Boolean))].sort().map(v=>[v,v]);return '<div class="panel filters">'+field('collection','collection-filter','<select id="collection-filter">'+options([['',T('allCollections')],...values('collection')],collectionFilter)+'</select>')+field('category','category-filter','<select id="category-filter">'+options([['',T('allCategories')],...values('category')],categoryFilter)+'</select>')+field('watchStatus','watch-filter','<select id="watch-filter">'+options([['',T('all')],['watched',T('watched')],['unwatched',T('unwatched')]],watchFilter)+'</select>')+field('sort','sort-filter','<select id="sort-filter">'+options(['newest','title','episode'].map((v,i)=>[v,T(['newest','titleSort','episodeSort'][i])]),sortFilter)+'</select>')+'</div>'}
function editPanel(){const m=state.media.find(x=>x.id===editing);return !m?'':'<div class="panel"><h2>'+esc(T('editDetails'))+'</h2><div class="two">'+field('mediaTitle','edit-title',input('edit-title',m.title))+field('collection','edit-collection',input('edit-collection',m.collection))+field('category','edit-category',input('edit-category',m.category))+field('episode','edit-episode',input('edit-episode',m.episode,'number'))+'</div><div class="row">'+B('save','save-media','primary')+B('close','cancel-media')+'</div></div>'}
function historyPanel(){const h=state.history||[];return '<div class="panel"><div class="row space"><h2>'+esc(T('history'))+'</h2>'+B('clearHistory','clear-history','small',!h.length)+'</div>'+(h.length?'<div class="table-scroll"><table><tbody>'+h.slice(0,30).map(x=>'<tr><td>'+esc(x.title)+'</td><td>'+esc(T(x.kind==='merge'?'mergeHistory':'transcodeHistory'))+'</td><td>'+esc(formatDate(x.at))+'</td></tr>').join('')+'</tbody></table></div>':'<p>'+esc(T('emptyHistory'))+'</p>')+'</div>'}
function renderLibrary(){
 const filtered=filteredMedia();
 $('view').innerHTML='<div class="stat-grid">'+stat('items',state.media.length)+stat('storage',bytes(state.media.reduce((n,m)=>n+m.bytes,0)))+stat('downloaded',state.media.filter(m=>m.owned).length)+'</div><div class="row toolbar"><input class="search" id="search" aria-label="'+esc(T('search'))+'" placeholder="'+esc(T('search'))+'" value="'+esc(query)+'">'+B('import','import','primary')+B('scan','scan')+B('add','nav:add')+'</div>'+filters()+editPanel()+'<div class="row toolbar space"><b>'+esc(T('all'))+' · '+filtered.length+'</b><div class="controls"><span class="muted">'+esc(T('selected'))+' '+selected.size+'</span>'+B('selectVisible','select-visible','small')+B('clear','clear','small')+'<select id="mergeMode" aria-label="'+esc(T('merge'))+'"><option value="fast" '+(mergeMode==='fast'?'selected':'')+'>'+esc(T('fast'))+'</option><option value="convert" '+(mergeMode==='convert'?'selected':'')+'>'+esc(T('convert'))+'</option></select><button class="btn small" data-action="merge" '+(selected.size<2||busy?'disabled':'')+'>'+esc(T('merge'))+'</button></div></div><div class="row range-controls">'+field('rangeFrom','range-from',input('range-from','','number'))+field('rangeTo','range-to',input('range-to','','number'))+B('selectRange','select-range','small')+'</div>'+(filtered.length?'<div class="media-grid">'+filtered.map(m=>'<article class="media-card '+(selected.has(m.id)?'chosen':'')+'"><div class="poster"><span class="film">▰</span><input type="checkbox" data-select="'+esc(m.id)+'" aria-label="'+esc(T('choose')+' '+m.title)+'" '+(selected.has(m.id)?'checked':'')+'></div><div class="body"><h3>'+esc(m.title)+'</h3><div class="meta">'+esc(T(m.available?(m.owned?'downloaded':'local'):'missing'))+' · '+bytes(m.bytes)+'</div><div class="meta">'+esc([m.collection,m.category,m.episode?T('episode')+' '+m.episode:null,T(m.watched?'watched':'unwatched')].filter(Boolean).join(' · '))+'</div><div class="row"><button class="btn primary small" data-action="play:'+esc(m.id)+'" '+(!m.available?'disabled':'')+'>'+esc(T('play'))+'</button>'+B('editDetails','edit:'+esc(m.id),'small')+B(m.watched?'markUnwatched':'markWatched',(m.watched?'unwatched:':'watched:')+esc(m.id),'small')+B('convertOne','transcode:'+esc(m.id),'small',!m.available)+B('reveal','reveal:'+esc(m.id),'small')+B('remove','remove:'+esc(m.id),'small subtle')+(m.owned?B('trash','trash:'+esc(m.id),'small danger'):'')+'</div></div></article>').join('')+'</div>':'<div class="empty">'+esc(T(query||collectionFilter||categoryFilter||watchFilter?'noMatch':'emptyLibrary'))+'</div>')+historyPanel();
 $('search').addEventListener('input',e=>{query=e.target.value;const pos=e.target.selectionStart;renderLibrary();$('search').focus();$('search').setSelectionRange(pos,pos)});
}
function renderAdd(){$('view').innerHTML='<div class="panel"><h2>'+esc(T('links'))+'</h2><div class="field"><label for="urls">'+esc(T('links'))+'</label><textarea id="urls" placeholder="'+esc(T('linksPlaceholder'))+'"></textarea><small>'+esc(T('directTip'))+'</small></div><h3>'+esc(T('batchDetails'))+'</h3><div class="two">'+field('collection','batch-collection',input('batch-collection'))+field('category','batch-category',input('batch-category'))+field('firstEpisode','batch-episode',input('batch-episode','','number'))+field('filenamePreset','batch-filename','<select id="batch-filename">'+options([['title',T('filenameTitle')],['episode',T('filenameEpisode')]],'title')+'</select>')+'</div><label class="check"><input type="checkbox" id="authorized">'+esc(T('authorize'))+'</label>'+B('addQueue','addQueue','primary')+'</div><div class="panel"><h2>'+esc(T('addLocal'))+'</h2><p>'+esc(T('supported'))+'</p>'+B('import','import','primary')+'</div>'}
function playlist(){const m=state.media.find(x=>x.id===playing);const list=state.media.filter(x=>x.available&&(!m?.collection||x.collection===m.collection));return m?.collection?list.sort((a,b)=>(a.episode??999999)-(b.episode??999999)||a.title.localeCompare(b.title,undefined,{numeric:true})):list}
function renderPlayer(){
 const m=state.media.find(x=>x.id===playing&&x.available);const list=playlist();
 $('view').innerHTML='<div class="split"><div class="panel"><h2>'+esc(m?m.title:T('player'))+'</h2>'+(m?'<video class="video" id="video" controls playsinline preload="metadata" src="'+esc(m.stream)+'"></video><div class="row space"><div class="controls">'+B('previous','previous','small')+B('next','next','small')+'</div><label class="check"><input type="checkbox" id="autoplay" '+(auto?'checked':'')+'>'+esc(T('autoplay'))+'</label></div>':'<div class="empty">'+esc(T('noPlay'))+'</div>')+'</div><div class="panel"><h2>'+esc(T('playlist'))+'</h2><div class="playlist">'+(list.length?list.map(x=>'<button class="btn '+(playing===x.id?'on':'')+'" data-action="play:'+esc(x.id)+'">'+esc(x.title)+'</button>').join(''):esc(T('noMedia')))+'</div></div></div>';
 if(m){const v=$('video');v.addEventListener('loadedmetadata',()=>{if(!m.watched&&m.seconds>0&&m.seconds<v.duration)v.currentTime=m.seconds;v.play().catch(()=>{})});v.addEventListener('timeupdate',()=>{if(Date.now()-lastSaved>5000)savePosition()});v.addEventListener('pause',savePosition);v.addEventListener('ended',()=>{api.media(m.id,'watched').catch(()=>{});if(auto)step(1)});v.addEventListener('error',()=>toast(T('playbackError'),true));$('autoplay').onchange=e=>auto=e.target.checked;}
}
function savePosition(){const v=$('video');if(v&&playing&&Number.isFinite(v.currentTime)){lastSaved=Date.now();api.progress(playing,v.currentTime).catch(()=>{})}}
function step(delta){const list=playlist(),index=list.findIndex(m=>m.id===playing),m=list[index+delta];if(m){savePosition();playing=m.id;renderPlayer()}}
function renderQueue(){
 const jobs=state.jobs; $('view').innerHTML='<div class="stat-grid">'+stat('running',jobs.filter(j=>j.status==='running').length)+stat('completed',jobs.filter(j=>j.status==='completed').length)+stat('failed',jobs.filter(j=>j.status==='failed').length)+'</div><div class="row toolbar">'+B('add','nav:add','primary')+B('pauseAll','pauseAll')+B('resumeAll','resumeAll')+'</div><div class="panel"><p>'+esc(T('downloadTip'))+'</p>'+(jobs.length?'<div class="table-scroll"><table><thead><tr>'+['task','status','progress','actions'].map(k=>'<th>'+esc(T(k))+'</th>').join('')+'</tr></thead><tbody>'+jobs.map(j=>'<tr><td>'+esc(j.title)+(j.error?'<div class="muted">'+esc(T(j.error))+'</div>':'')+'</td><td><span class="pill '+esc(j.status)+'">'+esc(T(j.status))+'</span></td><td><progress max="100" '+(j.total?'value="'+Math.min(100,j.bytes/j.total*100)+'"':j.status==='completed'?'value="100"':'')+'></progress><div class="muted">'+bytes(j.bytes)+' / '+(j.total?bytes(j.total):esc(T('unknownSize')))+'</div></td><td><div class="controls">'+(['running','queued'].includes(j.status)?B('pause','job-pause:'+j.id,'small'):['paused','failed'].includes(j.status)?B('retry','job-retry:'+j.id,'small primary'):'')+(j.status!=='running'?B('removeJob','job-remove:'+j.id,'small subtle'):'')+'</div></td></tr>').join('')+'</tbody></table></div>':'<div class="empty">'+esc(T('emptyQueue'))+'</div>')+'</div>'
}
function renderSettings(){$('view').innerHTML='<div class="panel"><h2>'+esc(T('settings'))+'</h2><div class="two"><div class="field"><label for="lang">'+esc(T('language'))+'</label><select id="lang"><option value="en" '+(state.language==='en'?'selected':'')+'>English</option><option value="km" '+(state.language==='km'?'selected':'')+'>ខ្មែរ</option></select></div><div class="field"><label for="theme">'+esc(T('theme'))+'</label><select id="theme"><option value="dark" '+(state.theme==='dark'?'selected':'')+'>'+esc(T('dark'))+'</option><option value="light" '+(state.theme==='light'?'selected':'')+'>'+esc(T('light'))+'</option></select></div></div><div class="field"><label>'+esc(T('downloadsFolder'))+'</label><div class="row"><input readonly value="'+esc(state.directory)+'" class="search">'+B('changeFolder','directory')+'</div></div><div class="field"><label for="concurrency">'+esc(T('concurrency'))+'</label><select id="concurrency">'+Array.from({length:10},(_,i)=>i+1).map(n=>'<option '+(state.concurrency===n?'selected':'')+'>'+n+'</option>').join('')+'</select></div><p>'+esc(T('ffmpegNote'))+'</p>'+B('save','saveSettings','primary')+'</div><div class="panel"><h2>'+esc(T('ffmpegSetup'))+'</h2><p>'+esc(T(state.ffmpegInfo?.available?'ffmpegAvailable':'ffmpegMissing'))+' '+esc(state.ffmpegInfo?.version||'')+'</p><p>'+esc(T('ffmpegExplain'))+'</p><div class="row">'+B('ffmpegChoose','ffmpeg-select')+B('ffmpegRefresh','ffmpeg-detect')+B('ffmpegDownload','ffmpeg-help')+'</div></div>'}
function formatDate(value){return new Date(value).toLocaleString(state.language==='km'?'km-KH':'en-GB',{dateStyle:'medium',timeStyle:'short'})}
function renderAgreement(){
 const ready=!!agreementText&&!agreementLoading&&!agreementError;
 return '<div class="panel agreement-panel"><h2>'+esc(T('agreement'))+'</h2><pre class="agreement-copy" tabindex="0" aria-live="polite">'+esc(ready?agreementText:agreementError?T('agreementLoadError'):T('loading'))+'</pre>'+
 (agreementError?'<div class="row">'+B('retryAgreement','agreement-retry')+'</div>':'')+
 (state.license.status==='agreement_required'?'<label class="check"><input type="checkbox" id="agree" '+(!ready?'disabled':'')+'>'+esc(T('agree'))+'</label>'+B('startTrial','accept','primary',true):B('close','close-agreement'))+'</div>';
}
async function showTerms(){
 showAgreement=true;
 if(agreementLoading||agreementText){render();return}
 agreementLoading=true;agreementError=false;render();
 let timer;
 try{
  const text=await Promise.race([api.agreement(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('AGREEMENT_UNAVAILABLE')),8000)})]);
  if(typeof text!=='string'||!text.trim())throw new Error('AGREEMENT_UNAVAILABLE');
  agreementText=text;
 }catch{agreementText=null;agreementError=true}
 finally{clearTimeout(timer);agreementLoading=false;if(page==='market')renderMarket()}
}
function renderMarket(){const lic=state.license;const allowed=lic.allowed,configured=lic.productConfigured;const desc=lic.status==='agreement_required'?'welcome':lic.status==='clock_error'?'clockDesc':lic.status==='storage_error'?'storageDesc':lic.status==='trial_verification_required'?'trialVerificationDesc':allowed?'licenseHint':'expiredDesc';
 $('view').innerHTML='<section class="panel license-hero"><div class="license-title"><div class="license-mark">◇</div><div><h2>'+esc(T(lic.status))+'</h2><p>'+esc(T(desc))+'</p></div></div>'+(lic.status==='trial'?'<div class="trial-count"><strong>'+esc(lic.daysRemaining)+'</strong><span>'+esc(T('daysLeft'))+'</span></div>':'')+(lic.trialEndsAt&&lic.status==='trial'?'<p>'+esc(T('trialEnds'))+': '+esc(formatDate(lic.trialEndsAt))+'</p>':'')+(lic.verifiedUntil&&lic.status==='licensed'?'<p>'+esc(T('verifiedUntil'))+': '+esc(formatDate(lic.verifiedUntil))+'</p>':'')+'</section>';
 if(lic.status==='agreement_required'){if(!agreementText&&!agreementLoading&&!agreementError){void showTerms();return}$('view').innerHTML+=renderAgreement();return}
 if(showAgreement){$('view').innerHTML+=renderAgreement();return}
 if(lic.status==='trial_verification_required')$('view').innerHTML+='<div class="panel"><p>'+esc(T('trialVerificationDesc'))+'</p>'+B('retryTrial','trial-retry','primary')+'</div>';

 const pending=lic.activationPending===true,stored=lic.hasCredential===true,locked=licenseWorking||!configured;
 $('view').innerHTML+='<div class="panel"><h2>Bambodia</h2><p>'+esc(T('productId'))+': '+esc(state.productId)+'</p><p>'+esc(T('purchaseSteps'))+'</p>'+(!configured?'<p class="warning">'+esc(T('marketNotReady'))+'</p>':state.releaseChannel!=='production'?'<p class="warning">'+esc(T('marketQA'))+'</p>':'')+'<div class="row">'+B('purchase','market-shop','primary',!configured)+B('orders','market-orders')+B('licenses','market-licenses')+'</div></div>'+
 '<div class="panel"><h2>'+esc(T('licenseKey'))+'</h2><p>'+esc(T('secure'))+'</p>'+
 (pending?'<p role="status">'+esc(T('activationPendingHint'))+'</p>':!stored?'<div class="field"><label for="license-key">'+esc(T('licenseKey'))+'</label><input id="license-key" type="password" maxlength="52" autocomplete="off" placeholder="BAM-…" '+(locked?'disabled':'')+'></div>':'<p>'+esc(T('storedLicenseHint'))+'</p>')+
 (licenseWorking?'<p role="status" aria-live="polite">'+esc(T('licenseWorking'))+'</p>':licenseFeedback?'<p role="'+(licenseFeedbackError?'alert':'status')+'" class="'+(licenseFeedbackError?'warning':'')+'">'+esc(T(licenseFeedback))+'</p>':'')+
 '<div class="row">'+(pending?B('retryActivation','license-retry-activation','primary',locked):!stored?B('activate','license-activate','primary',locked):'')+B('validate','license-validate','',locked||!stored||pending)+B('deactivate','license-deactivate','',locked||!stored)+'</div></div><div class="row">'+B('openFiles','open-files')+B('legalNotice','agreement')+'</div>';

}
function renderAbout(){$('view').innerHTML='<div class="panel"><h2>Honggua Movie Manager</h2><div class="kv"><div>'+esc(T('version'))+'</div><div>'+esc(state.version)+'</div><div>'+esc(T('author'))+'</div><div>Ton Samith</div><div>'+esc(T('website'))+'</div><div>'+B('website','market-author','small')+' tonsamith.com</div><div>'+esc(T('license'))+'</div><div>'+esc(T('licensePolicy'))+'</div></div></div><div class="panel"><p>'+esc(T('credits'))+'</p><p>'+esc(T('rights'))+'</p>'+B('legalNotice','agreement')+'</div>'}
let toastTimer;function toast(msg,error=false){const el=$('toast');el.textContent=msg;el.hidden=false;el.className=error?'error':'';clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,5500)}
function errorCode(e){return String(e?.message||'').match(/\b[A-Z][A-Z_]{3,}\b/g)?.find(k=>window.messages.en[k])||'OPERATION_FAILED'}
function errorText(e){return T(errorCode(e))}
async function task(fn,full=false){if(busy)return;busy=true;try{const result=await fn();if(result?.media)setState(result,full);toast(T('done'));}catch(e){toast(errorText(e),true)}finally{busy=false}}
document.addEventListener('input',e=>{if(e.target.id==='catalog-search'){catalogQuery=e.target.value;catalogPage=1;clearTimeout(catalogTimer);catalogTimer=setTimeout(()=>void loadCatalog(),350)}})
document.addEventListener('submit',e=>{if(e.target.id==='catalog-source-form'){e.preventDefault();if($('catalog-permission')?.checked)void configureCatalog($('catalog-source').value.trim());else toast(T('CATALOG_NOT_ALLOWED'),true)}})
document.addEventListener('change',e=>{const field=e.target.id;
 if(field==='catalog-kind'||field==='catalog-genre'){if(field==='catalog-kind')catalogKind=e.target.value;else catalogGenre=e.target.value;catalogPage=1;void loadCatalog();return}
 if(e.target.dataset.catalogEpisode){const n=Number(e.target.dataset.catalogEpisode);e.target.checked?catalogSelection.add(n):catalogSelection.delete(n);$('catalog-selected').textContent=T('selected')+' '+catalogSelection.size;document.querySelector('[data-action="catalog-download"]').disabled=!catalogSelection.size;return}

 if(field==='agree'){const accept=document.querySelector('[data-action="accept"]');if(accept)accept.disabled=!e.target.checked||!agreementText||agreementLoading||agreementError;return}
 if(field==='collection-filter'){collectionFilter=e.target.value;renderLibrary();return}
 if(field==='category-filter'){categoryFilter=e.target.value;renderLibrary();return}
 if(field==='watch-filter'){watchFilter=e.target.value;renderLibrary();return}
 if(field==='sort-filter'){sortFilter=e.target.value;renderLibrary();return}
 if(field==='mergeMode'){mergeMode=e.target.value;return}
 const id=e.target.dataset.select;if(id){const mode=$('mergeMode')?.value||'fast';e.target.checked?selected.add(id):selected.delete(id);renderLibrary();$('mergeMode').value=mode}});
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-action]');if(!el||el.disabled)return;const [a,id]=el.dataset.action.split(':');
 if(a==='official-view'||a==='official-browser'){const mode=page==='newReleases'?'new':page==='ranking'?'ranking':'browse';await task(()=>a==='official-view'?api.officialBrowse(mode):api.officialExternal(mode));return}
 if(a==='catalog-connect'){if(!$('catalog-source')?.reportValidity()||!$('catalog-permission')?.checked){toast(T('CATALOG_NOT_ALLOWED'),true);return}await configureCatalog($('catalog-source').value.trim());return}
 if(a==='catalog-source-toggle'||a==='catalog-cancel'){catalogForm=!catalogForm;renderCatalog();return}
 if(a==='catalog-disconnect'){if(confirm(T('catalogDisconnectConfirm')))await configureCatalog('');return}
 if(a==='catalog-refresh'){await loadCatalog(true);return}
 if(a==='catalog-prev'||a==='catalog-next'||a==='catalog-days'){if(a==='catalog-days'){catalogDays=Number(id);catalogPage=1}else catalogPage+=a==='catalog-next'?1:-1;await loadCatalog();return}
 if(a==='catalog-title'){await openCatalogTitle(id);return}
 if(a==='catalog-back'){catalogDetail=null;catalogSelection.clear();renderCatalog();return}
 if(a==='catalog-all'||a==='catalog-clear'){catalogSelection=new Set(a==='catalog-all'?catalogDetail.episodes.filter(e=>e.downloadable&&e.status==='available'&&!catalogData?.error).map(e=>e.number):[]);renderCatalogDetail();return}
 if(a==='catalog-download'||a==='catalog-download-all'){await downloadCatalog(a==='catalog-download-all');return}
 if(a==='nav'){setPage(id);return}if(a==='accept'){if(!agreementText||agreementLoading||agreementError||!$('agree')?.checked){toast(T('AGREEMENT_REQUIRED'),true);return}await task(()=>api.acceptAgreement(),true);return}if(a==='agreement'){page='market';await showTerms();return}if(a==='agreement-retry'){await showTerms();return}if(a==='trial-retry'){await task(()=>api.refreshTrial(),true);return}if(a==='close-agreement'){showAgreement=false;renderMarket();return}if(a==='open-files'){await task(()=>api.openDownloads());return}if(a==='clear'){selected.clear();renderLibrary();return}if(a==='play'){savePosition();playing=id;setPage('player');return}if(a==='next'||a==='previous'){step(a==='next'?1:-1);return}
 if(a==='language'){savePosition();await task(()=>api.settings({language:state.language==='en'?'km':'en'}),true);return}
 if(a==='theme'){savePosition();await task(()=>api.settings({theme:state.theme==='dark'?'light':'dark'}),true);return}
 if(a==='scan'){await task(()=>api.scan());setPage('library');return}
 if(a==='select-visible'){for(const m of filteredMedia())selected.add(m.id);renderLibrary();return}
 if(a==='select-range'){const from=Number($('range-from').value),to=Number($('range-to').value);if(!from||to<from){toast(T('INVALID_SELECTION'),true);return}for(const m of filteredMedia())if(m.episode>=from&&m.episode<=to)selected.add(m.id);renderLibrary();return}
 if(a==='edit'){editing=id;renderLibrary();return}
 if(a==='cancel-media'){editing=null;renderLibrary();return}
 if(a==='save-media'){const m=editing,meta={title:$('edit-title').value,collection:$('edit-collection').value,category:$('edit-category').value,episode:$('edit-episode').value};editing=null;await task(()=>api.editMedia(m,meta),true);return}
 if(a==='transcode'){await task(()=>api.transcode(id),true);return}
 if(a==='clear-history'){if(confirm(T('confirmClearHistory')))await task(()=>api.clearHistory(),true);return}
 if(a==='ffmpeg-select'||a==='ffmpeg-detect'||a==='ffmpeg-help'){await task(()=>api[{'ffmpeg-select':'ffmpegSelect','ffmpeg-detect':'ffmpegDetect','ffmpeg-help':'ffmpegHelp'}[a]](),true);return}
 if(a==='import'){await task(()=>api.importMedia());setPage('library');return}
 if(a==='addQueue'){const urls=$('urls').value.trim().split(/\r?\n/).filter(Boolean).map(url=>({url:url.trim()}));if(!$('authorized').checked){toast(T('INVALID_SELECTION'),true);return}await task(async()=>{const s=await api.queue(urls,true,{collection:$('batch-collection').value,category:$('batch-category').value,episode:$('batch-episode').value},$('batch-filename').value);setState(s);setPage('queue');return s});return}
 if(a==='merge'){if(!confirm(T('confirmMerge')))return;const mode=$('mergeMode').value;await task(()=>api.merge([...selected],mode));selected.clear();renderLibrary();return}
 if(['reveal','remove','trash','watched','unwatched'].includes(a)){if(a==='remove'&&!confirm(T('confirmRemove'))||a==='trash'&&!confirm(T('confirmTrash')))return;await task(()=>api.media(id,a));return}
 if(a.startsWith('job-')){await task(()=>api.job(id,a.slice(4)));return}
 if(a==='pauseAll'||a==='resumeAll'){await task(()=>api.allJobs(a==='pauseAll'?'pause':'retry'));return}
 if(a==='directory'){await task(()=>api.directory(),true);return}
 if(a==='saveSettings'){await task(()=>api.settings({language:$('lang').value,theme:$('theme').value,concurrency:Number($('concurrency').value)}),true);return}
 if(a.startsWith('market-')){if(a==='market-shop'&&!state.license.productConfigured){toast(T('marketNotReady'),true);return}await task(()=>api.marketplace(a.slice(7)));return}
 if(a.startsWith('license-')){
  if(busy||licenseWorking)return;
  const action=a.slice(8);
  if(action==='deactivate'&&!confirm(T('confirmDeactivate')))return;
  const key=$('license-key')?.value.trim()||'';
  if(action==='activate'&&!/^BAM-[A-F0-9]{48}$/.test(key)){licenseFeedback='INVALID_LICENSE';licenseFeedbackError=true;renderMarket();return}
  busy=true;licenseWorking=true;licenseFeedback='';renderMarket();
  try{const result=await api.license(action,key);licenseFeedback=action==='deactivate'?'licenseDeactivated':'licenseVerified';licenseFeedbackError=false;setState(result,true);toast(T(licenseFeedback))}
  catch(e){licenseFeedback=errorCode(e);licenseFeedbackError=true;toast(errorText(e),true)}
  finally{licenseWorking=false;busy=false;if(page==='market')renderMarket()}
  return;
 }
});
window.addEventListener('beforeunload',savePosition);
api.state().then(s=>setState(s,true)).catch(e=>toast(errorText(e),true));
api.onState(s=>setState(s));
setInterval(()=>{if(inCatalog()&&state.license.allowed&&!catalogLoading&&!catalogForm&&!catalogDetail&&catalogData?.configured&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))void loadCatalog()},60000);
