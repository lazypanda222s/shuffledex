{
/* PkaDex — um único script. Dados em data/*.json, carregados sob demanda. */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
const cache={};
const get=n=>cache[n]??=fetch('data/'+n+'.json').then(r=>{if(!r.ok)throw Error(n);return r.json()});
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};

const TYPES=["Normal","Fogo","Água","Elétrico","Grama","Gelo","Lutador","Veneno","Terra","Voador","Psíquico","Inseto","Pedra","Fantasma","Dragão","Sombrio","Aço","Fada"];
const EN={"Normal":"normal","Fogo":"fire","Água":"water","Elétrico":"electric","Grama":"grass","Gelo":"ice","Lutador":"fighting","Veneno":"poison","Terra":"ground","Voador":"flying","Psíquico":"psychic","Inseto":"bug","Pedra":"rock","Fantasma":"ghost","Dragão":"dragon","Sombrio":"dark","Aço":"steel","Fada":"fairy"};
const FROM_EN=Object.fromEntries(Object.entries(EN).map(([p,e])=>[e,p]));
const DB_EL={bu:'Inseto',da:'Sombrio',dr:'Dragão',el:'Elétrico',fa:'Fada',fi:'Fogo',ft:'Lutador',fl:'Voador',gh:'Fantasma',gr:'Grama',gd:'Terra',ic:'Gelo',no:'Normal',po:'Veneno',ps:'Psíquico',ro:'Pedra',st:'Aço',wa:'Água'};
const REGIONS={1:'Kanto',2:'Johto',3:'Hoenn',4:'Sinnoh',5:'Unova',6:'Kalos',7:'Alola'};
const STORE='pokedex_alliance_collection_v3'; // mesma chave do ShuffleDex antigo

let D={}; // dados base: DATA, SPRITE_SLUGS, TYPE_META, CHART
let coll=store.get(STORE,{});
const xid=r=>`${r.id}|${r.shiny?1:0}|${r.name}`;
const skey=r=>`${r.id}|${r.shiny?'shiny':'normal'}|${r.name}`;
const owned=r=>coll[xid(r)]===true;
const byName=n=>D.byName.get(norm(n));

/* sprites e ícones */
const slugOf=name=>D.SPRITE_SLUGS[name]||D.SPRITE_SLUGS[byName(name)?.name]||norm(name).replace(/[^a-z0-9]+/g,'-');
const sprite=name=>`https://smartdex.wiki.br/assets/pokemon/${encodeURIComponent(slugOf(name))}.png`;
const asset=(type,slug)=>`https://smartdex.wiki.br/assets/${type}/${encodeURIComponent(slug)}.png`;
const img=(src,alt='')=>`<img loading="lazy" src="${esc(src)}" alt="${esc(alt)}" onerror="this.style.visibility='hidden'">`;
const typeTag=(t,x='')=>{const m=D.TYPE_META?.[t]||['#456'];return `<span class="tag t" style="background:${m[0]};${x}">${esc(t)}</span>`};
const monLink=name=>`<button class="tag mlink" data-mon="${esc(name)}">${byName(name)?`<img src="${esc(sprite(byName(name).name))}" alt="" loading="lazy">`:''}${esc(name)}</button>`;
const ext=(url,label)=>/^https?:\/\//.test(url||'')?`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`:'';

/* tipos: multiplicador e rótulo da Alliance (2x→1.5x, 0.5x, ≤0.25→0.4x) */
const mult=(types,atk)=>types.reduce((m,t)=>m*((D.CHART[EN[t]]||{})[EN[atk]]??1),1);
const alliance=m=>m>=2?'1.5x':m===1?'1x':m===.5?'0.5x':m===0?'imune':'0.4x';
const weakTo=types=>TYPES.filter(a=>mult(types,a)>=2);

/* ---------- lista genérica com filtros ---------- */
function listView(el,o){
  const page=o.page||60;let n=page;
  el.innerHTML=`${o.head}<div class="bar">${o.controls||''}</div>${o.extra||''}<p class="muted small" id="cnt"></p><div class="${o.layout||'grid'}" id="out"></div><button class="btn ghost more" id="more" hidden>Mostrar mais</button>${o.foot||''}`;
  const out=el.querySelector('#out'),more=el.querySelector('#more'),cnt=el.querySelector('#cnt');
  const draw=()=>{
    const v={};el.querySelectorAll('[data-f]').forEach(i=>v[i.dataset.f]=i.type==='checkbox'?i.checked:i.dataset.v??i.value);
    v.q=norm(v.q);
    const a=o.items().filter(x=>o.match(x,v));if(o.sort)a.sort(o.sort(v));
    cnt.textContent=`${a.length} resultado${a.length===1?'':'s'}`;
    out.innerHTML=a.length?a.slice(0,n).map(o.card).join(''):`<p class="empty">Nada encontrado com esses filtros.</p>`;
    more.hidden=a.length<=n;
  };
  el.oninput=e=>{if(e.target.dataset.f!=null){n=page;draw()}};
  more.onclick=()=>{n+=page;draw()};
  draw();return draw;
}
const sel=(f,label,opts,val='')=>`<label>${label}<select data-f="${f}" id="f-${f}">${opts.map(o=>{const [v,t]=Array.isArray(o)?o:[o,o];return `<option value="${esc(v)}"${String(v)===String(val)?' selected':''}>${esc(t)}</option>`}).join('')}</select></label>`;
const monPick=(f='mon',label='Pokémon')=>`<label>${label}<span class="pcombo"><input type="search" data-f="${f}" data-monpick role="combobox" aria-autocomplete="list" aria-expanded="false" autocomplete="off" placeholder="Ex.: Charizard"><ul class="monopts" role="listbox" hidden></ul></span></label>`;
{let hi=-1;
  const box=t=>t.parentNode.querySelector('.monopts'),shut=t=>{box(t).hidden=true;t.setAttribute('aria-expanded','false');hi=-1};
  const fill=t=>{const q=norm(t.value),L=box(t),a=(q?D.ACTIVE.filter(r=>norm(r.name).includes(q)).sort((x,y)=>norm(x.name).indexOf(q)-norm(y.name).indexOf(q)):D.ACTIVE).slice(0,30);hi=-1;
    L.innerHTML=a.map((r,i)=>`<li role="option" id="pk${i}" data-pv="${esc(r.name)}">${img(sprite(r.name),'')}<span>${esc(r.name)}</span></li>`).join('')||'<li class="pnone">Nenhum Pokémon com esse nome.</li>';
    L.hidden=false;t.setAttribute('aria-expanded','true')};
  const pick=(t,v)=>{t.value=v;shut(t);t.dispatchEvent(new Event('input',{bubbles:true}))};
  document.addEventListener('focusin',e=>{if(e.target.matches('[data-monpick]'))fill(e.target)});
  document.addEventListener('input',e=>{if(e.target.matches('[data-monpick]')&&e.isTrusted)fill(e.target)});
  document.addEventListener('focusout',e=>{if(e.target.matches('[data-monpick]'))setTimeout(()=>shut(e.target),150)});
  document.addEventListener('mousedown',e=>{if(e.target.closest('.monopts'))e.preventDefault()});
  document.addEventListener('click',e=>{const li=e.target.closest('.monopts [data-pv]');if(li)pick(li.closest('.pcombo').querySelector('[data-monpick]'),li.dataset.pv)});
  document.addEventListener('keydown',e=>{const t=e.target;if(!t.matches?.('[data-monpick]'))return;const os=[...box(t).querySelectorAll('[data-pv]')];
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(box(t).hidden)fill(t);hi=Math.max(-1,Math.min(os.length-1,hi+(e.key==='ArrowDown'?1:-1)));
      os.forEach((o,i)=>o.setAttribute('aria-selected',i===hi));os[hi]?.scrollIntoView({block:'nearest'});t.setAttribute('aria-activedescendant',os[hi]?.id||'')}
    else if(e.key==='Enter'&&hi>=0&&os[hi]){e.preventDefault();pick(t,os[hi].dataset.pv)}
    else if(e.key==='Escape')shut(t)});}
// item casa com os filtros de Pokémon: algum Pokémon que dropa tem o tipo / tem o nome
const monsMatch=(mons,v)=>(!v.pt&&!v.mon)||[...mons].some(m=>{const r=byName(m);return (!v.pt||r?.types.includes(v.pt))&&(!v.mon||norm(m).includes(norm(v.mon)))});
const ptSel=()=>sel('pt','Tipo do Pokémon',[['','Todos os tipos'],...TYPES]);
const search=(ph,val='')=>`<label>Busca<input type="search" data-f="q" id="f-q" placeholder="${esc(ph)}" value="${esc(val)}"></label>`;
const take=s=>{const q=pending[s]||'';delete pending[s];return q};
const pending={};

/* ---------- Pokémon: card e ficha ---------- */
let fav=store.get('sd-fav',{});
const pin='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';
const typePill=t=>{const m=D.TYPE_META?.[t]||['#456','•'];return `<span class="tpill" style="--t:${m[0]}"><i>${esc(m[1])}</i>${esc(t)}</span>`};
function monCard(r){
  const k=esc(xid(r)),c=D.TYPE_META?.[r.types[0]]?.[0]||'#27a9f3';
  return `<article class="card mon${owned(r)?' owned':''}${r.shiny?' shiny':''}" style="--c:${c}">
  <div class="mtop"><span class="mnum">#${String(r.id).padStart(3,'0')}</span>${r.shiny?'<span class="spark" title="Shiny">✦</span>':''}
    <label class="mfav" data-stop title="Favorito"><input type="checkbox" class="sr" data-fav="${k}"${fav[xid(r)]?' checked':''}><span aria-hidden="true">★</span><span class="sr">Favorito</span></label></div>
  <button class="mart" data-mon="${esc(r.name)}" aria-label="Ver ficha de ${esc(r.name)}">${img(sprite(r.name),r.name)}</button>
  <div class="mlv"><span>Lv. ${esc(r.level)}</span><div class="mtypes">${r.types.map(typePill).join('')}</div></div>
  <h3>${esc(r.name)}</h3>
  <p class="mline">${pin}${esc(REGIONS[r.gen]||'Gen '+r.gen)}</p>
  <p class="mline"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>Tier ${esc(r.tier)}${r.shiny?' · Shiny':''}</p>
  <div class="macts">
    <button data-mon="${esc(r.name)}" title="Ver ficha"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="m16 16 5 5" stroke="currentColor" stroke-width="2.4"/></svg><span class="sr">Ver ficha</span></button>
    <label data-stop title="Possuo"><input type="checkbox" class="sr" data-own="${k}"${owned(r)?' checked':''}><span aria-hidden="true">✓</span><span class="sr">Possuo</span></label>
    <a href="https://smartdex.wiki.br/pokemon/${esc(slugOf(r.name))}" target="_blank" rel="noopener" title="Abrir na SmartDex"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" fill="none" stroke="currentColor" stroke-width="2.2"/></svg><span class="sr">SmartDex</span></a>
  </div></article>`;
}
const V={};
/* janela só com os mapas: instância, área normal, wildscape */
async function openLocMap(name){
  const r=byName(name);if(!r)return;
  const [GEO,LOC,RT]=await Promise.all([get('GEO_DB'),get('LOCATIONS'),get('INSTANCE_ROUTES37')]);D.GEO=GEO;D.LOC=LOC;
  const base=baseOf(r),g=geoOf(r),modes=LOC[base]?.modes||{},key=norm(base);
  const rts=RT.routes.filter(x=>norm(x.name)===key),route=rts.find(x=>x.zone!=='primal'),prim=rts.find(x=>x.zone==='primal');
  const mapImg=(src,href,alt)=>`<a href="${esc(href||src)}" target="_blank" rel="noopener">${img(src,alt).replace('<img','<img class="mapimg"')}</a>`;
  const huntLine=h=>`<div class="lmrow"><b>${esc(h.name)}</b>${h.range?`<span class="tag">Lv ${esc(h.range)}</span>`:''}${h.coords?`<span class="tag">📍 ${esc(h.coords)}</span>`:''}${h.map?ext(h.map,'Álbum de mapas ↗'):''}</div>`;
  const steps=rt=>rt.steps.map(st=>`<p class="small"><b>${esc(st.titlePt||st.title)}</b> — ${esc(st.textPt||st.text)}</p>${st.src?mapImg(st.src,st.src,st.titlePt||st.title):''}`).join('');
  const sec={};
  const inst=[...(g.instances||[])];
  if(inst.length||route)sec.inst=['Instância',inst.map(i=>`<div class="lmrow"><b>${esc(i.name)}</b>${i.portal?`<span class="tag">Portal: ${esc(i.portal)}</span>`:''}${i.map?ext(i.map,'Álbum de mapas ↗'):''}</div>`).join('')
    +(route?`<div class="lmrow"><b>Instância de ${esc(route.name)}</b>${route.coord?`<span class="tag">📍 ${esc(route.coord)}</span>`:''}<span class="tag">${esc(route.zone==='wildscape'?'Wildscape':route.zone||'')}</span></div>
      ${steps(route)}`:'')];
  const ph=(g.hunts||[]).filter(h=>norm(h.cat)==='primal');
  if(ph.length||prim)sec.primal=['Primal',`<p class="small muted">Hunt Primal: só a partir do level 350. Os drops lá são a versão primal (veja a chance na ficha).</p>`+ph.map(huntLine).join('')
    +(prim?`<div class="lmrow"><b>${esc(prim.huntLabel||prim.accessTitle||'Primal de '+prim.name)}</b>${prim.coord?`<span class="tag">📍 ${esc(prim.coord)}</span>`:''}${prim.available?`<span class="tag">${esc(prim.available)}</span>`:''}</div>${steps(prim)}`:'')];
  for(const [k,label] of [['normal','Normal'],['wild','Wildscape'],['hoenn','Hoenn']]){
    const m=modes[k],hs=(g.hunts||[]).filter(h=>norm(h.cat).startsWith(norm(label)));
    if(m?.map||m?.url||hs.length)sec[k]=[label,hs.map(huntLine).join('')+(m?.map?mapImg(m.map,m.url||m.map,`Mapa ${label} de ${base}`):m?.url?`<p>${ext(m.url,'Abrir mapa ↗')}</p>`:'')];
  }
  const keys=Object.keys(sec);
  $('#dlgBody').innerHTML=`<div class="spread"><div class="row" style="flex-wrap:nowrap">${img(sprite(r.name),r.name).replace('<img','<img width="48"')}<h2 style="margin:0">Onde achar ${esc(r.name)}</h2></div></div>
    ${keys.length?`<div class="seg lmtabs" role="tablist">${keys.map((k,i)=>`<button role="tab" data-lm="${k}" aria-pressed="${i===0}">${sec[k][0]}</button>`).join('')}</div>
    ${keys.map((k,i)=>`<section class="lmsec" data-lms="${k}"${i?' hidden':''}>${sec[k][1]}</section>`).join('')}`:'<p class="empty">Ainda não há mapa registrado para este Pokémon.</p>'}
    <p class="small"><a href="#p=${encodeURIComponent(r.name)}~loc" data-close>Ver todas as hunts na ficha →</a></p>`;
  const b=$('#dlgBody');b.onclick=e=>{const t=e.target.closest('[data-lm]');if(t){b.querySelectorAll('[data-lm]').forEach(x=>x.setAttribute('aria-pressed',x===t));b.querySelectorAll('[data-lms]').forEach(x=>x.hidden=x.dataset.lms!==t.dataset.lm);return}
    if(e.target.closest('[data-close]'))$('#dlg').close()};
  $('#dlg').showModal();
}
function flashAct(t,label,fn){flash(t);const b=$('#flash'),x=document.createElement('button');x.className='btn ghost';x.type='button';x.textContent=label;x.onclick=()=>{b.hidden=true;fn()};b.append(' ',x);clearTimeout(b._t);b._t=setTimeout(()=>b.hidden=true,9000)}
function flash(t){let b=$('#flash');if(!b){b=document.createElement('div');b.id='flash';b.className='flash';b.setAttribute('role','status');document.body.append(b)}b.textContent=t;b.hidden=false;clearTimeout(b._t);b._t=setTimeout(()=>b.hidden=true,4000)}
const openMon=(name,tab)=>{if($('#dlg').open)$('#dlg').close();location.hash='p='+encodeURIComponent(name)+(tab?'~'+tab:'')};
const xfmt=m=>m===.5?'×½':m===.25?'×¼':'×'+m;
const eff=types=>{const g={weak:[],res:[],imm:[]};for(const a of TYPES){const m=mult(types,a);if(m>1)g.weak.push([a,m]);else if(m===0)g.imm.push([a,m]);else if(m<1)g.res.push([a,m])}g.weak.sort((x,y)=>y[1]-x[1]);return g};
const effPill=([t,m])=>`<span class="epill" style="--t:${D.TYPE_META?.[t]?.[0]||'#456'}"><i>${esc(D.TYPE_META?.[t]?.[1]||'')}</i>${esc(t)}<b>${xfmt(m)}</b></span>`;
const baseOf=r=>r.name.replace(/^Shiny /,'');
const geoOf=r=>(D.GEO?.[r.name])||(D.GEO?.[baseOf(r)])||{};
const catsOf=r=>[...new Set([...(geoOf(r).hunts||[]).map(h=>h.cat.replace(/ ·.*/,'')),...Object.keys(D.LOC?.[baseOf(r)]?.modes||{}).map(k=>({normal:'Normal',wild:'Wildscape',hoenn:'Hoenn'})[k])])].filter(Boolean);
const hasLoc=r=>{const g=geoOf(r);return !!((g.hunts||[]).length||(g.instances||[]).length||D.LOC?.[baseOf(r)])};
let cmp=new Set(store.get('sd-cmp',[]));
const cmpSave=()=>{store.set('sd-cmp',[...cmp]);paintTray()};
function paintTray(){let t=$('#tray');if(!t){t=document.createElement('div');t.id='tray';t.className='tray';document.body.append(t)}
  t.hidden=!cmp.size;t.innerHTML=`<span>Comparar <b>${cmp.size}/4</b></span><button class="btn" data-cmpopen>Abrir comparação</button><button class="btn ghost" data-cmpclear>Limpar</button>`;
  document.querySelectorAll('[data-cmp]').forEach(b=>b.setAttribute('aria-pressed',cmp.has(b.dataset.cmp)))}
const ICO={pin:'<path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/>',cmp:'<path d="M5 5l14 14M19 5 5 19" stroke="currentColor" stroke-width="2.4" fill="none"/>',bag:'<path d="M6 8h12l-1 12H7zM9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2.2"/>'};
const ic=k=>`<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">${ICO[k]}</svg>`;
function dexCard(r){
  const k=esc(xid(r)),c=D.TYPE_META?.[r.types[0]]?.[0]||'#27a9f3',e=eff(r.types),n=encodeURIComponent(r.name);
  return `<article class="card dex${owned(r)?' owned':''}" style="--c:${c}">
  <div class="dtop"><span class="mnum">#${String(r.id).padStart(3,'0')}</span>${r.shiny?'<span class="spark" title="Shiny">✦</span>':''}
    <label class="mfav" title="Favorito"><input type="checkbox" class="sr" data-fav="${k}"${fav[xid(r)]?' checked':''}><span aria-hidden="true">★</span><span class="sr">Favorito</span></label>
    <label class="mown" title="Possuo"><input type="checkbox" class="sr" data-own="${k}"${owned(r)?' checked':''}><span aria-hidden="true">✓</span><span class="sr">Possuo</span></label></div>
  <div class="dmain"><a class="dart" href="#p=${n}" aria-label="Ver detalhes de ${esc(r.name)}">${img(sprite(r.name),r.name)}</a>
    <div><h3><a href="#p=${n}">${esc(r.name)}</a></h3><div class="mtypes" style="justify-content:flex-start;margin:4px 0">${r.types.map(typePill).join('')}</div>
    <p class="small muted" style="margin:0">Lv. ${esc(r.level)} | Tier ${esc(r.tier)} | Gen ${r.gen}</p></div></div>
  <div class="weakbox"><b>⚠ Fraco a</b><div>${e.weak.map(effPill).join('')||'<span class="small muted">Nenhuma fraqueza</span>'}</div></div>
  <div class="row dchips">${owned(r)?'<span class="tag ok">✓ Possuo</span>':''}<span class="tag">${esc(REGIONS[r.gen]||'Gen '+r.gen)}</span>${catsOf(r).map(x=>`<span class="tag">${esc(x)}</span>`).join('')}</div>
  <div class="dacts"><button data-locmap="${esc(r.name)}">${ic('pin')}<span>Localização</span></button><button data-cmp="${k}" aria-pressed="${cmp.has(xid(r))}">${ic('cmp')}<span>Comparar</span></button>
    <button data-invadd="${esc(r.name)}">${ic('bag')}<span>Inventário</span></button><a class="go" href="#p=${n}">Ver detalhes →</a></div></article>`;
}
function dexRow(r){const n=encodeURIComponent(r.name);return `<div class="li${owned(r)?' owned':''}">${img(sprite(r.name),r.name)}<div><b><a href="#p=${n}">#${r.id} ${esc(r.name)}</a></b> ${r.types.map(typePill).join(' ')}
  <div class="small muted">Lv. ${esc(r.level)} | Tier ${esc(r.tier)} | Gen ${r.gen} · Fraco a: ${eff(r.types).weak.map(([t,m])=>esc(t)+' '+xfmt(m)).join(', ')||'—'}</div></div>
  <div class="row"><label class="check"><input type="checkbox" data-own="${esc(xid(r))}"${owned(r)?' checked':''}> Possuo</label><a class="btn ghost" href="#p=${n}">Detalhes</a></div></div>`}

/* comparação */
async function cmpTable(list){
  const [CAP,MV,G]=await Promise.all(['CAPTURE_SNAPSHOT','MOVES','GUIDE_INFO'].map(get));
  const rows=[['Tipos',r=>r.types.map(typePill).join(' ')],['Level',r=>esc(r.level)],['Tier',r=>esc(r.tier)],['Geração',r=>`${r.gen} · ${REGIONS[r.gen]||''}`],
    ['Fraco a',r=>eff(r.types).weak.map(effPill).join('')||'—'],['Resiste a',r=>eff(r.types).res.map(effPill).join('')||'—'],['Imune a',r=>eff(r.types).imm.map(effPill).join('')||'—'],
    ['Tipos dos golpes',r=>{const c={};for(const m of MV[skey(r)]?.m||[])if(m[7]&&m[2])c[FROM_EN[m[2]]]=(c[FROM_EN[m[2]]]||0)+1;return Object.entries(c).sort((a,b)=>b[1]-a[1]).map(([t,n])=>`${typePill(t)} ${n}`).join(' ')||'<span class="muted">Sem registro</span>'}],
    ['Captura média',r=>{const c=CAP[skey(r)]?.capture;return c?`<b>${Math.round(c.mean)}</b> balls <span class="muted small">(${c.captures} capturas)</span>`:'<span class="muted">Sem registro</span>'}],
    ['Finalidades',r=>Object.keys(G[r.name]?.roles||{}).map(x=>`<span class="tag">${esc(x)}</span>`).join(' ')||'—'],
    ['Possuo',r=>owned(r)?'<span class="tag ok">Sim</span>':'Não']];
  return `<div class="scroll"><table class="cmpt"><thead><tr><th></th>${list.map(r=>`<th><a href="#p=${encodeURIComponent(r.name)}">${img(sprite(r.name),r.name)}<br>${esc(r.name)}</a></th>`).join('')}</tr></thead>
    <tbody>${rows.map(([l,f])=>`<tr><th>${l}</th>${list.map(r=>`<td>${f(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
async function openCmp(){const list=D.ACTIVE.filter(r=>cmp.has(xid(r)));
  $('#dlgBody').innerHTML=`<h2>Comparar Pokémon</h2>${list.length<2?'<p class="empty">Escolha pelo menos 2 Pokémon com o botão “Comparar”.</p>':await cmpTable(list)}`;$('#dlg').showModal()}

/* card de um golpe, no estilo do tooltip do jogo */
const EFX={Damage:'Dano',Stun:'Atordoa',Buff:'Buff',Confusion:'Confusão',Blind:'Cegueira',Slow:'Lentidão',Poison:'Veneno',Burn:'Queimadura',Heal:'Cura',Sleep:'Sono',Paralyze:'Paralisia',Freeze:'Congela',Silence:'Silêncio',Fear:'Medo',Knockback:'Empurra',Pull:'Puxa',Root:'Prende'};
function moveCard(m,MX){const area=/área/i.test(m.range||''),pas=/passiv/i.test(m.act||m.range||''),fx=(m.effects||'').split(/\s+/).filter(Boolean).map(x=>EFX[x]||x);
  const head=[pas?'PASSIVA':area?'ÁREA':m.range?'ALVO':'',m.cd,fx.join(', ')].filter(Boolean).join(' | ');const desc=MX?.desc?.[m.name];
  $('#dlgBody').innerHTML=`<div class="mvcard"><div class="mvtop">${m.type?typePill(m.type):''}${m.slot&&m.slot!=='—'?`<span class="tag">${esc(m.slot)}</span>`:''}</div><h2>${esc(m.name)}</h2>
    ${head?`<p class="mvhead">${esc(head)}</p>`:''}<p>${desc?esc(desc):'<span class="muted">A descrição deste golpe ainda não está nas fontes do site.</span>'}</p>
    <dl class="mvdl"><dt>Tipo</dt><dd>${m.type?esc(m.type):'—'}</dd><dt>Alcance</dt><dd>${esc(m.range||'—')}</dd><dt>Efeitos</dt><dd>${esc(fx.join(', ')||'—')}</dd><dt>Cooldown</dt><dd>${esc(m.cd||'—')}</dd></dl>
    ${m.src?`<p class="small muted">Fonte: ${esc(m.src)}</p>`:''}</div>`;$('#dlg').showModal()}
/* ficha do Pokémon */
const FTABS=[['ov','Visão geral'],['fraq','Fraquezas e resistências'],['cap','Captura e brokes'],['loc','Localizações'],['golpes','Golpes e habilidades'],['drops','Drops e materiais'],['inv','Inventário'],['cmp','Comparação']];
V.ficha=async(el,name,tab='ov')=>{
  const r=byName(name);if(!r){el.innerHTML=`<p class="empty">Pokémon “${esc(name)}” não encontrado. <a href="#pokedex">Voltar à Pokédex</a></p>`;return}
  const [GEO,SMART,GUIDE,CAP,LOC,PKA,MV,DR,CH,MX]=await Promise.all([...['GEO_DB','SMARTDEX_DATA','GUIDE_INFO','CAPTURE_SNAPSHOT','LOCATIONS','PKA14','MOVES','DROP_DB19'].map(get),chances(),get('MOVES_EXTRA')]);
  D.GEO=GEO;D.LOC=LOC;
  const base=baseOf(r),geo=geoOf(r),sm=SMART[skey(r)]||{},cap=CAP[skey(r)]?.capture,g=GUIDE[r.name]||{},e=eff(r.types),c=D.TYPE_META[r.types[0]]?.[0]||'#27a9f3';
  const mvData=MV[skey(r)],moves=[...(mvData?mvData.m.map(m=>({slot:m[0],name:m[1],type:FROM_EN[m[2]],range:m[3],effects:m[4],act:m[5],cd:m[6]})):(sm.moves||[]).map(m=>({slot:m.slot,name:m.name,type:m.type,cd:m.cooldown}))),
    ...(MX.mons[baseOf(r)]||[]).filter(x=>!(mvData?.m||[]).some(m=>m[1]===x.name)).map(x=>({...x,type:FROM_EN[x.type]||x.type}))];
  const twin=byName(r.shiny?base:'Shiny '+r.name),hunts=[...(geo.hunts||[]),...(geo.instances||[])];
  const maps=Object.entries(LOC[base]?.modes||{}).filter(([,m])=>m.map||m.url);
  const drop=DR[base],drops={normal:drop?.dropsNormal||(!r.shiny?(g.drops||[]).map(n=>({name:n})):[]),shiny:drop?.dropsShiny||(r.shiny?(g.drops||[]).map(n=>({name:n})):[])};
  // evolução: sobe até a raiz e desce estágio por estágio
  const slugName=new Map(Object.entries(D.SPRITE_SLUGS).map(([n,s])=>[s,n]));
  const nameOfSlug=s=>byName(slugName.get(s)||s.replace(/-/g,' '))?.name;
  const prev=n=>Object.entries(PKA.ev).find(([,l])=>l.some(x=>nameOfSlug(x[0])===n))?.[0];
  let root=r.name;for(let i=0;i<3&&prev(root);i++)root=prev(root);
  const stages=[[{name:root}]];for(let i=0;i<3;i++){const nx=stages[i].flatMap(s=>(PKA.ev[s.name]||[]).map(x=>({name:nameOfSlug(x[0]),lv:x[1],items:x[2]})).filter(x=>x.name));if(!nx.length)break;stages.push(nx)}
  const evoHTML=stages.length>1?`<div class="evo">${stages.map(st=>`<div class="evst">${st.map(s=>{const m=byName(s.name);return `<a class="evc${s.name===r.name?' cur':''}" href="#p=${encodeURIComponent(s.name)}">${img(sprite(s.name),s.name)}<b>${esc(s.name)}</b><span>${(m?.types||[]).map(typePill).join('')}</span>${s.lv||s.items?.length?`<small class="muted">${s.lv?'Lv. '+esc(s.lv):''}${s.items?.length?' · '+s.items.map(esc).join(' + '):''}</small>`:''}</a>`}).join('')}</div>`).join('<span class="evarr" aria-hidden="true">→</span>')}</div>`:'<p class="muted small">Não evolui ou evolução não registrada.</p>';
  const effBox=(cls,title,list)=>`<div class="ebox ${cls}"><div class="spread"><b>${title}</b><span class="tag">${list.length} tipo${list.length===1?'':'s'}</span></div><div class="row">${list.map(effPill).join('')||'<span class="small muted">Nenhum</span>'}</div></div>`;
  const moveTable=list=>list.length?`<div class="scroll"><table><thead><tr><th>Slot</th><th>Golpe</th><th>Tipo</th><th>Alcance</th><th>Efeitos</th><th>Cooldown</th></tr></thead><tbody>${list.map(m=>`<tr><td>${esc(m.slot)}</td><td><button class="linkbtn mvbtn" data-mvi="${esc(m.name)}">${esc(m.name)}</button></td><td>${m.type?typePill(m.type):'—'}</td><td>${esc(m.range||'—')}</td><td class="small">${esc(m.effects||'—')}</td><td>${esc(m.cd||'—')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Golpes não registrados.</p>';
  const dropRows=list=>list.length?`<table><thead><tr><th>Item</th><th>Raridade</th><th>Talentos</th></tr></thead><tbody>${list.map(d=>`<tr><td><button class="linkbtn" data-go="drops|${esc(d.name)}" style="text-transform:capitalize">${esc(d.name)}</button></td><td>${d.rare?'<span class="tag gold">Raro</span>':d.rare===false?'Comum':'—'}</td><td>${d.talents?.length?d.talents.length+' bônus':'—'}</td></tr>`).join('')}</tbody></table>`:'<p class="muted small">Sem drops registrados.</p>';
  const chz=CH.get(slugOf(r.name)),zones=[['b','Hunt normal'],['w','Wildscape'],['p','Primal']].filter(([k])=>chz?.[k]?.length);
  const chanceTable=lim=>{const names=[...new Set(zones.flatMap(([k])=>chz[k].map(d=>d.n)))].slice(0,lim);
    return `<div class="scroll"><table><thead><tr><th>Item</th>${zones.map(([,t])=>`<th>${t}</th>`).join('')}<th>Qtd.</th></tr></thead><tbody>${names.map(n=>{const at=k=>chz[k].find(d=>d.n===n);
      return `<tr><td><button class="linkbtn" data-go="drops|${esc(n)}" style="text-transform:capitalize">${esc(n)}</button></td>${zones.map(([k])=>`<td>${at(k)?pctTag(at(k).c):'—'}</td>`).join('')}<td>${esc(zones.map(([k])=>at(k)?.q).find(Boolean))}</td></tr>`}).join('')}</tbody></table></div>`};
  const chanceNote='<p class="small muted">Chance por kill, segundo a SmartDex. <span class="tag vrare">Muito raro</span> = o jogo não mostra a porcentagem, é drop muito difícil.</p>';
  const locTable=hunts.length?`<div class="scroll"><table><thead><tr><th>Mapa / área</th><th>Categoria</th><th>Nível</th><th>Coordenadas</th></tr></thead><tbody>${hunts.map(h=>`<tr><td>${ext(h.map,h.name)||esc(h.name)}</td><td>${esc(h.cat||h.kind||'')}</td><td>${esc(h.range||'—')}</td><td>${esc(h.coords||'—')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted small">Nenhuma hunt ou instância documentada.</p>';
  const huntCard=h=>`<div class="card"><div class="spread"><b>${esc(h.name)}</b><span class="tag">${esc(h.cat)}</span></div>
    ${h.range?`<span class="small">Level ${esc(h.range)}</span>`:''}${h.coords?`<span class="small">Coordenadas: <b>${esc(h.coords)}</b></span>`:''}
    ${h.mobs?.length?`<div class="row small">Mobs: ${h.mobs.map(monLink).join('')}</div>`:''}${h.boss?`<span class="small">Boss: ${esc(h.boss)}${h.portal?' · Portal '+esc(h.portal):''}</span>`:''}
    ${h.rewards?.length?`<details><summary class="small">Recompensas</summary><p class="small">${h.rewards.map(esc).join(', ')}</p></details>`:''}
    <div class="row small">${ext(h.map,'Abrir mapa ↗')}${h.checked?`<span class="muted">conferido ${esc(h.checked)}</span>`:''}</div></div>`;
  const panel=(t,body,ex='')=>`<section class="pnl"><div class="spread"><h3>${t}</h3>${ex}</div>${body}</section>`;
  const roles=g.roles||{};
  const T={
    ov:()=>`<div class="ov">
      ${panel('Tipos e efetividade',`<div class="row" style="margin-bottom:10px">${r.types.map(typePill).join('')}</div>${effBox('weak','Fraco a',e.weak)}${effBox('res','Resiste a',e.res)}${e.imm.length?effBox('imm','Imune a',e.imm):''}<p class="small muted">Multiplicadores da tabela de tipos. No PKA, golpe super efetivo causa 1.5x.</p>`)}
      ${panel('Habilidades',(sm.passives||[]).length?sm.passives.map(p=>`<p><b>${esc(p.name||p)}</b></p>`).join(''):`${(sm.utilities||[]).length?`<p class="small muted">Habilidades de campo</p><div class="row">${sm.utilities.map(u=>`<span class="tag">${esc(u.name)}</span>`).join('')}</div>`:''}<p class="small muted">Sem passivas registradas na SmartDex.</p>`)}
      ${panel('Informações gerais',`<table class="kv"><tbody>
        <tr><th>Número</th><td>#${r.id}</td></tr><tr><th>Região</th><td>${esc(REGIONS[r.gen]||'—')} (Gen ${r.gen})</td></tr>
        <tr><th>Nível</th><td>${esc(r.level)}</td></tr><tr><th>Tier</th><td>${esc(r.tier)}</td></tr><tr><th>Variante</th><td>${r.shiny?'Shiny':'Normal'}${twin?` · <a href="#p=${encodeURIComponent(twin.name)}">ver ${r.shiny?'normal':'shiny'}</a>`:''}</td></tr>
        <tr><th>Encontro</th><td>${catsOf(r).map(x=>`<span class="tag">${esc(x)}</span>`).join(' ')||'—'}</td></tr>
        <tr><th>Finalidades</th><td>${Object.keys(roles).map(x=>`<span class="tag">${esc(x)}</span>`).join(' ')||'—'}</td></tr></tbody></table>`)}
      ${panel('Golpes (técnicas)',moveTable(moves.slice(0,6)),moves.length>6?`<button class="linkbtn" data-ftab="golpes">Ver todos (${moves.length})</button>`:'')}
      ${chz&&zones.length?panel('Drops e chance',chanceTable(6),`<button class="linkbtn" data-ftab="drops">Ver tudo</button>`):panel('Drops e materiais',(drops.normal.length&&drops.shiny.length?`<div class="seg" role="group"><button data-dv="normal" aria-pressed="${!r.shiny}">Normal</button><button data-dv="shiny" aria-pressed="${r.shiny}">Shiny</button></div>`:'')+`<div id="dropv">${dropRows(drops[(r.shiny&&drops.shiny.length)||!drops.normal.length?'shiny':'normal'].slice(0,6))}</div>`,`<button class="linkbtn" data-ftab="drops">Ver tudo</button>`)}
      ${panel('Evolução',evoHTML)}
      ${panel('Localizações',locTable,maps[0]?ext(maps[0][1].url||maps[0][1].map,'Ver no mapa ↗'):'')}
      ${panel('Outras informações',`<div class="links">${[['loc','Hunts e instâncias'],['cap','Captura e brokes'],['cmp','Comparar com outro Pokémon'],['inv','No meu inventário']].map(([t,l])=>`<button data-ftab="${t}">${l}<span>›</span></button>`).join('')}
        <a href="https://smartdex.wiki.br/pokemon/${esc(slugOf(r.name))}" target="_blank" rel="noopener">Referência na SmartDex<span>↗</span></a>${mvData?.src?`<a href="${esc(mvData.src)}" target="_blank" rel="noopener">Fonte dos golpes (conferido ${esc(mvData.chk)})<span>↗</span></a>`:''}</div>`)}
    </div>`,
    fraq:()=>panel('Dano recebido por tipo de ataque',`<div class="scroll"><table><thead><tr><th>Ataque</th><th>Tabela</th><th>Dano no PKA</th></tr></thead><tbody>${TYPES.map(a=>[a,mult(r.types,a)]).sort((x,y)=>y[1]-x[1]).map(([a,m])=>`<tr><td>${typePill(a)}</td><td>${xfmt(m)}</td><td>${alliance(m)}</td></tr>`).join('')}</tbody></table></div>`),
    cap:()=>{if(!cap)return panel('Captura e brokes','<p class="muted">Sem capturas registradas no Critical Catch para este Pokémon.</p>');
      const all=Object.entries(CAP).filter(([k])=>k.includes(r.shiny?'|shiny|':'|normal|')).map(([,v])=>v.capture?.mean).filter(Boolean).sort((a,b)=>b-a),pos=all.indexOf(cap.mean)+1,pct=v=>(v/cap.max*100).toFixed(1);
      return panel('Captura e brokes',`<div class="stats"><div class="stat"><b>${Math.round(cap.mean)}</b><span>média de balls</span></div><div class="stat"><b>${cap.median}</b><span>mediana</span></div><div class="stat"><b>${cap.min}–${cap.max}</b><span>mín–máx</span></div><div class="stat"><b>${cap.captures}</b><span>capturas registradas</span></div></div>
        <div class="bars">${[['Mínimo',cap.min],['Mediana',cap.median],['Média',Math.round(cap.mean)],['Máximo',cap.max]].map(([l,v])=>`<div class="b"><b>${l}</b><span style="width:${pct(v)}%;min-width:4px"></span><span>${v}</span></div>`).join('')}</div>
        <p class="small muted">${pos?`É o ${pos}º mais caro entre ${all.length} ${r.shiny?'shinies':'normais'} registrados. `:''}Fonte: Critical Catch · atualizado ${new Date(CAP[skey(r)].updatedAt).toLocaleDateString('pt-BR')}. <a href="#balls">Ver ranking</a></p>`)},
    loc:()=>panel('Hunts e instâncias',hunts.length?`<div class="grid wide">${hunts.map(huntCard).join('')}</div>`:'<p class="muted">Nenhuma hunt documentada.</p>')
      +(maps.length?panel('Mapas de encontro'+(r.shiny?' (espécie base)':''),maps.map(([k,m])=>`<p class="small">${{normal:'Área normal',wild:'Wildscape',hoenn:'Hoenn'}[k]||k}: ${ext(m.url||m.map,'abrir ↗')}</p>${m.map?`<a href="${esc(m.url||m.map)}" target="_blank" rel="noopener">${img(m.map,'Mapa de '+base).replace('<img','<img class="mapimg"')}</a>`:''}`).join('')):''),
    golpes:()=>panel('Golpes',moveTable(moves))+panel('Habilidades de campo',(sm.utilities||[]).map(u=>`<span class="tag">${esc(u.name)}</span>`).join(' ')||'<p class="muted">Nenhuma registrada.</p>')
      +(Object.keys(roles).length?panel('Finalidades (guia da comunidade)',Object.entries(roles).map(([k,v])=>`<p><span class="tag">${esc(k)}</span> <span class="small muted">${v.map(esc).join(' · ')}</span></p>`).join('')):''),
    drops:()=>chz&&zones.length?panel('Drops e chance por kill',chanceTable(99)+chanceNote):['normal','shiny'].filter(k=>drops[k].length).map(k=>panel(`Drops ${k==='shiny'?'shiny':'normais'}`,`<div class="scroll">${dropRows(drops[k])}</div>${drops[k].some(d=>d.talents?.length)?`<details><summary class="small">Bônus de talento</summary>${drops[k].flatMap(d=>(d.talents||[]).map(t=>`<p class="small"><b>${esc(d.name)}</b> ${t.qty}× → ${esc(t.buff)}</p>`)).join('')}</details>`:''}`)).join('')||panel('Drops','<p class="muted">Sem drops registrados.</p>'),
    inv:()=>{const mine=inv.mons.filter(x=>x.name===r.name),seen=inv.seen.filter(x=>x.name===r.name);
      return panel(`No meu inventário (${mine.length})`,`<div class="row" style="margin-bottom:12px"><button class="btn" data-invadd="${esc(r.name)}">+ Adicionar ao inventário</button><button class="btn ghost" data-seenadd="${esc(r.name)}">+ Marcar como visto</button></div><div class="grid mons">${mine.map(invCard).join('')}</div>${!mine.length?'<p class="muted small">Você ainda não cadastrou este Pokémon no inventário.</p>':''}${seen.length?`<p class="small">Visto ${seen.length}× ${seen.map(x=>x.loc?'em '+esc(x.loc):'').filter(Boolean).join(', ')}</p>`:''}`)},
    cmp:()=>panel('Comparar com outro Pokémon',`<div class="bar"><label>Pokémon<input id="cmpWith" list="dl-mon2" placeholder="Ex.: Shiny Gengar" autocomplete="off"></label></div><datalist id="dl-mon2">${D.ACTIVE.map(x=>`<option value="${esc(x.name)}">`).join('')}</datalist><div id="cmpOut"><p class="muted small">Escolha um Pokémon para ver lado a lado.</p></div>`)
  };
  el.innerHTML=`<section class="fhero" style="--c:${c}"><div class="fart">${img(sprite(r.name),r.name)}</div>
    <div class="finfo"><div class="row"><h1>${esc(r.name)}</h1><span class="mnum">#${String(r.id).padStart(3,'0')}</span>
      <label class="mfav" title="Favorito"><input type="checkbox" class="sr" data-fav="${esc(xid(r))}"${fav[xid(r)]?' checked':''}><span aria-hidden="true">★</span><span class="sr">Favorito</span></label></div>
      <div class="row big">${r.types.map(typePill).join('')}</div>
      <div class="row">${[['Nível',r.level],['Tier',r.tier],['Geração',`${r.gen} · ${REGIONS[r.gen]||''}`]].map(([l,v])=>`<span class="chip">${l}: <b>${esc(v)}</b></span>`).join('')}${r.shiny?'<span class="chip gold">✦ Shiny</span>':''}</div>
      <p class="muted small">${catsOf(r).length?'Encontrado em: '+catsOf(r).map(esc).join(', '):'Sem área de encontro documentada.'}</p></div>
    <aside class="fstatus"><h3>Status da coleção</h3>
      <label class="check big"><input type="checkbox" data-own="${esc(xid(r))}"${owned(r)?' checked':''}> Possuo</label>
      ${twin?`<p>${owned(twin)?'<span style="color:var(--ok)">✓</span>':'<span class="muted">✗</span>'} ${twin.shiny?'Shiny':'Normal'} ${owned(twin)?'registrado':'não registrado'}</p>`:''}
      <p>${ic('pin')} Localização: ${hasLoc(r)?'<b style="color:var(--ok)">Registrada</b>':'<span class="muted">Não registrada</span>'}</p>
      <p>${ic('bag')} No inventário: <b>${inv.mons.filter(x=>x.name===r.name).length}</b></p></aside></section>
    <nav class="ftabs" role="tablist">${FTABS.map(([k,l])=>`<button role="tab" data-ftab="${k}" aria-selected="${k===tab}">${l}</button>`).join('')}</nav>
    <div id="fbody"></div><p class="note"><a href="#pokedex">← Voltar à Pokédex</a></p>`;
  const show=t=>{tab=FTABS.some(x=>x[0]===t)?t:'ov';el.querySelectorAll('[data-ftab][role=tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.ftab===tab));el.querySelector('#fbody').innerHTML=T[tab]()};
  show(tab);
  el.onclick=e=>{
    const t=e.target.closest('[data-ftab]');if(t){show(t.dataset.ftab);if(t.getAttribute('role')!=='tab')el.querySelector('.ftabs').scrollIntoView({behavior:'smooth'});return}
    const mv=e.target.closest('[data-mvi]');if(mv){const m=moves.find(x=>x.name===mv.dataset.mvi);if(m)moveCard(m,MX);return}
    const d=e.target.closest('[data-dv]');if(d){d.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===d));el.querySelector('#dropv').innerHTML=dropRows(drops[d.dataset.dv].slice(0,6));return}
    const ia=e.target.closest('[data-invadd]');if(ia){e.stopPropagation();invForm('mons',null,()=>{show('inv');flash('Adicionado ao inventário.')},{name:r.name,loc:REGIONS[r.gen]||''});return}
    const sa=e.target.closest('[data-seenadd]');if(sa)invForm('seen',null,()=>show('inv'),{name:sa.dataset.seenadd});
    const ac=e.target.closest('[data-act]');if(ac){const x=inv.mons.find(m=>m.id===ac.dataset.id);if(!x)return;
      if(ac.dataset.act==='edit')invForm('mons',x,()=>show('inv'));
      if(ac.dataset.act==='del'){inv.mons.splice(inv.mons.indexOf(x),1);logInv('Excluiu Pokémon: '+x.name);store.set(INV_KEY,inv);show('inv')}}
  };
  el.oninput=async e=>{if(e.target.id!=='cmpWith')return;const o=byName(e.target.value);if(o)el.querySelector('#cmpOut').innerHTML=await cmpTable([r,o])+`<button class="btn ghost" data-cmpadd="${esc(xid(o))}|${esc(xid(r))}" style="margin-top:10px">Adicionar os dois à comparação</button>`};
  el.onchange=e=>{const id=e.target.dataset.invfav;if(id!=null){const x=inv.mons.find(m=>m.id===id);if(x){x.fav=e.target.checked;store.set(INV_KEY,inv)}}};
};

/* ---------- views ---------- */

V.inicio=async el=>{
  const R=await get('rockets'),w=weekly(R),A=D.ACTIVE,o=A.filter(owned).length;
  el.innerHTML=`<section class="hero"><div><p class="muted">Seu companheiro de jornada · PKA</p><h1>Uma nova captura.<br>Mais uma história.</h1>
    <p>Pokédex completa, Hunt Finder, Rocket da semana, drops, talentos, NPCs e tasks — tudo num lugar, com sua coleção salva neste navegador.</p>
    <div class="row"><a class="btn" href="#pokedex">Abrir Pokédex</a><a class="btn ghost" href="#hunts">Achar hunt</a></div></div><div class="ball" aria-hidden="true"></div></section>
  ${weeklyHTML(R,w,true)}
  <h2>Minha coleção</h2><div class="stats"><div class="stat"><b>${o}</b><span>de ${A.length} possuídos</span></div>
    <div class="stat"><b>${A.filter(r=>!r.shiny&&owned(r)).length}/${A.filter(r=>!r.shiny).length}</b><span>normais</span></div>
    <div class="stat"><b>${A.filter(r=>r.shiny&&owned(r)).length}/${A.filter(r=>r.shiny).length}</b><span>shinies</span></div></div>
  <div class="meter"><i style="width:${(o/A.length*100).toFixed(1)}%"></i></div>
  <h2 style="margin-top:26px">Ferramentas</h2><div class="grid">${[
    ['inventario','Meu inventário','Seus Pokémon, mochila, helds e vistos, com finalidade e anotações.'],
    ['hunts','Hunt Finder','Poke → mapa e coordenadas, ou hunts que apanham do teu time.'],
    ['rocket','Rocket semanal','Esconderijo da semana e counters de cada equipe.'],
    ['drops','Drops','Item → quais Pokémon dropam.'],
    ['tiers','Tier list','Todos os Pokémon agrupados por tier.'],
    ['balls','Médias de balls','Quantas balls cada shiny costuma custar.'],
    ['tipos','Calculadora de tipos','Fraquezas e resistências de qualquer combinação.'],
    ['instancias','Instâncias e rotas','Dens, bosses e o caminho até cada instância.'],
    ['conquistas','Conquistas','Acompanhe teu progresso em cada conquista.']
  ].map(([h,t,d])=>`<a class="card click" href="#${h}" style="text-decoration:none;color:inherit"><h3>${t}</h3><span class="muted small">${d}</span></a>`).join('')}</div>`;
  tick();
};

/* filtro de vários tipos (chips) — guarda a seleção em data-v do input escondido */
const typeChips=(f,label)=>`<div class="tf"><span class="tflab">${label}</span><button type="button" class="tfbtn" data-tf="${f}" aria-expanded="false"><span>Todos</span> ▾</button>
  <input type="hidden" data-f="${f}" id="f-${f}" data-v="">
  <div class="tfbox" hidden><div class="types">${TYPES.map(t=>`<button type="button" data-tfv="${t}" aria-pressed="false"><span class="row"><i style="background:${D.TYPE_META?.[t]?.[0]}"></i>${t}</span></button>`).join('')}</div>
  ${f==='type'?`<div class="seg" role="group" aria-label="Combinar tipos"><button type="button" data-tfmode="any" aria-pressed="true">Qualquer um</button><button type="button" data-tfmode="all" aria-pressed="false">Todos juntos</button></div>`:''}
  <div class="row"><button type="button" class="btn ghost" data-tfclear>Limpar</button><button type="button" class="btn" data-tfok>Pronto</button></div></div></div>`;
const tfList=v=>v?v.split(',').filter(Boolean):[];
document.addEventListener('click',e=>{
  const open=e.target.closest('[data-tf]');
  document.querySelectorAll('.tfbox').forEach(b=>{if(!b.parentElement.contains(e.target)){b.hidden=true;b.parentElement.querySelector('[data-tf]').setAttribute('aria-expanded','false')}});
  if(open){const b=open.parentElement.querySelector('.tfbox');b.hidden=!b.hidden;open.setAttribute('aria-expanded',!b.hidden);return}
  const box=e.target.closest('.tf');if(!box)return;
  const inp=box.querySelector('input[type=hidden]'),sync=()=>tfSync(box);
  const c=e.target.closest('[data-tfv]');if(c){const l=tfList(inp.dataset.v),t=c.dataset.tfv;inp.dataset.v=(l.includes(t)?l.filter(x=>x!==t):[...l,t]).join(',');sync();return}
  const m=e.target.closest('[data-tfmode]');if(m){inp.dataset.mode=m.dataset.tfmode;box.querySelectorAll('[data-tfmode]').forEach(b=>b.setAttribute('aria-pressed',b===m));sync();return}
  if(e.target.closest('[data-tfclear]')){inp.dataset.v='';sync();return}
  if(e.target.closest('[data-tfok]')){box.querySelector('.tfbox').hidden=true;box.querySelector('[data-tf]').setAttribute('aria-expanded','false')}
});
/* tipo predominante dos golpes de dano */
function powerOf(r){const c={};for(const m of D.MOVES?.[skey(r)]?.m||[])if(m[7]&&FROM_EN[m[2]])c[FROM_EN[m[2]]]=(c[FROM_EN[m[2]]]||0)+1;const mx=Math.max(0,...Object.values(c));return mx?Object.keys(c).filter(t=>c[t]===mx):[]}
function tfSync(box,silent){const inp=box.querySelector('input[type=hidden]'),l=tfList(inp.dataset.v),m=inp.dataset.mode||'any';box.querySelector('[data-tf] span').textContent=l.length?l.join(m==='all'?' + ':', '):'Todos';
  box.querySelectorAll('[data-tfv]').forEach(b=>b.setAttribute('aria-pressed',l.includes(b.dataset.tfv)));box.querySelectorAll('[data-tfmode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tfmode===m));if(!silent)inp.dispatchEvent(new Event('input',{bubbles:true}))}
const tfOk=(types,v,mode)=>{const l=tfList(v);return !l.length||(mode==='all'?l.every(t=>types.includes(t)):l.some(t=>types.includes(t)))};
/* Recomendação de batalha: só tipos, golpes, level e tier reais da Pokédex */
const atkTypes=r=>{const p=powerOf(r);return p.length?p:r.types};
// meu golpe x tipos dele, e o contrário; rank 0 = melhor
const matchup=(me,foe)=>{const a=byName(me),b=byName(foe);if(!a||!b)return null;
  const off=Math.max(...atkTypes(a).map(t=>mult(b.types,t))),def=Math.max(...atkTypes(b).map(t=>mult(a.types,t)));
  const [cls,txt,rank]=off>=2&&def<2?['ok','Recomendado',0]:off>=2?['mid','Bate forte, mas também apanha forte',1]:off<1||def>=2?['bad','Não recomendado',4]:def<1?['mid','Aguenta bem, dano normal',2]:['mid','Neutro',3];
  return {off,def,cls,txt,rank}};
const dittoMem=()=>[...new Set(inv.mons.filter(m=>/ditto/i.test(m.name)).flatMap(m=>Array.isArray(m.memory)?m.memory:[]))];
const tierRank=t=>/^\d$/.test(t)?+t:8;
V.batalha=async el=>{
  const [GEO,LOC,MV]=await Promise.all([get('GEO_DB'),get('LOCATIONS'),get('MOVES')]);D.GEO=GEO;D.LOC=LOC;D.MOVES=MV;
  const st=store.get('sd-batalha',{alvo:'',modo:'normal',lv:'',fonte:'dex'});
  el.innerHTML=`<h1>Recomendação de batalha</h1><p class="muted">Escolha o Pokémon que vai enfrentar. A lista mostra quem leva vantagem de tipo, considerando o tipo dos golpes de dano, o level e o tier.</p>
  <div class="bar"><div class="flabel"><span>Pokémon alvo</span>${picker('mon','alvo',byName(st.alvo)?st.alvo:'','b-alvo')}</div>
    <label>Modo<select id="b-modo"><option value="normal">Normal</option><option value="wild"${st.modo==='wild'?' selected':''}>Wildscape</option></select></label>
    <label>Seu level<input id="b-lv" type="number" min="1" value="${esc(st.lv)}" placeholder="Ex.: 300"></label>
    <label>Usar Pokémon de<select id="b-fonte"><option value="dex">Toda a Pokédex</option><option value="inv"${st.fonte==='inv'?' selected':''}>Meu inventário (${inv.mons.length})</option></select></label></div>
  <div id="b-out"></div>`;
  const draw=()=>{
    const s={alvo:el.querySelector('input[name=alvo]').value,modo:$('#b-modo').value,lv:$('#b-lv').value,fonte:$('#b-fonte').value};store.set('sd-batalha',s);
    const T=byName(s.alvo),out=$('#b-out');
    if(!T){out.innerHTML=`<p class="empty">Escolha o Pokémon que você vai enfrentar.</p>`;return}
    const tAtk=atkTypes(T),cat=s.modo==='wild'?'Wildscape':'Normal';
    const hunts=(geoOf(T).hunts||[]).filter(h=>norm(h.cat).startsWith(norm(cat)));
    const inMode=catsOf(T).includes(cat);
    let pool=s.fonte==='inv'?inv.mons.map(x=>({r:byName(x.name),x})).filter(p=>p.r):D.ACTIVE.map(r=>({r}));
    if(s.lv)pool=pool.filter(p=>s.fonte==='inv'||+p.r.level<=+s.lv);
    const rows=pool.map(p=>{const a=atkTypes(p.r),off=Math.max(...a.map(t=>mult(T.types,t))),def=Math.max(...tAtk.map(t=>mult(p.r.types,t)));
      return {...p,a,off,def,score:off/(def||0.25)}}).filter(p=>p.off>=2&&p.def<2)
      .sort((a,b)=>b.score-a.score||tierRank(a.r.tier)-tierRank(b.r.tier)||(+(b.x?.level??b.r.level))-(+(a.x?.level??a.r.level)));
    const best=new Map();for(const p of rows){const k=s.fonte==='inv'?p.x.id:p.r.name;if(!best.has(k))best.set(k,p)}
    const list=[...best.values()].slice(0,40);
    out.innerHTML=`<section class="card bt"><div class="row" style="flex-wrap:nowrap;gap:14px">${img(sprite(T.name),T.name).replace('<img','<img width="72"')}<div>
      <h2 style="margin:0">${monLink(T.name)}</h2><div class="row">${T.types.map(t=>typeTag(t)).join('')}<span class="tag">Tier ${esc(T.tier)}</span><span class="tag">Level ${esc(T.level)}</span></div>
      <p class="small muted" style="margin:6px 0 0">Golpes de dano dele: ${tAtk.map(t=>typeTag(t)).join(' ')}</p></div></div>
      <p class="small" style="margin:10px 0 0"><b>${cat}:</b> ${hunts.length?hunts.map(h=>`${esc(h.name)}${h.range?` (${esc(h.range)})`:''}`).join(' · '):inMode?'aparece neste modo (veja o mapa na ficha).':'não há hunt registrada deste Pokémon neste modo.'}</p>
      ${s.modo==='wild'?'<p class="small muted" style="margin:4px 0 0">O site não tem os status de Wildscape, então a recomendação usa só tipos, golpes, level e tier.</p>':''}</section>
    <h2>Use estes (${list.length})</h2>${list.length?`<div class="list">${list.map(p=>`<div class="li bli"><button class="art" data-mon="${esc(p.r.name)}" aria-label="Ver ficha de ${esc(p.r.name)}">${img(sprite(p.r.name),p.r.name)}</button>
      <div><b>${esc(p.x?.nick||p.r.name)}</b>${p.x?.nick?` <small class="muted">${esc(p.r.name)}</small>`:''}<div class="row small">${p.r.types.map(t=>typeTag(t)).join('')}<span class="tag">Tier ${esc(p.r.tier)}</span><span class="tag">Lv. ${esc(p.x?.level??p.r.level)}</span></div>
      <span class="small muted">Golpes: ${p.a.join(', ')}</span></div>
      <div class="bscore"><span class="good">Causa ${xfmt(p.off)}</span><span class="${p.def<1?'good':''}">Recebe ${xfmt(p.def)}</span></div></div>`).join('')}</div>`
      :`<p class="empty">Nenhum ${s.fonte==='inv'?'Pokémon do seu inventário':'Pokémon'+(s.lv?' até o level '+esc(s.lv):'')} causa dano dobrado sem levar dano dobrado.</p>`}`;
  };
  el.oninput=e=>{const p=e.target.closest('.pickpop');if(p){paintPick(p.parentElement,e.target.value);return}draw()};el.onchange=draw;
  el.onclick=e=>{const b=e.target.closest('.pickbtn');if(b){const pop=b.parentElement.querySelector('.pickpop');pop.hidden=!pop.hidden;if(!pop.hidden){paintPick(b.parentElement);pop.querySelector('input').value='';pop.querySelector('input').focus()}return}
    const o=e.target.closest('[data-pv]');if(o){const pk=o.closest('.pick');pk.querySelector('input[type=hidden]').value=o.dataset.pv;pk.querySelector('.pickbtn').innerHTML=pickBtn('mon',o.dataset.pv);pk.querySelector('.pickpop').hidden=true;draw();return}
    if(!e.target.closest('.pick'))el.querySelectorAll('.pickpop').forEach(x=>x.hidden=true)};
  draw();
};
let dexView=store.get('sd-dexview',{lay:'grid',den:'full'});
V.pokedex=async el=>{
  const [GEO,LOC,MV]=await Promise.all([get('GEO_DB'),get('LOCATIONS'),get('MOVES')]);D.GEO=GEO;D.LOC=LOC;D.MOVES=MV;
  const A=D.ACTIVE,o=A.filter(owned).length,pct=(o/A.length*100).toFixed(1);
  const cats=[...new Set(A.flatMap(catsOf))];
  const draw=listView(el,{
  head:`<section class="dexhead"><div class="row" style="flex-wrap:nowrap;gap:14px"><span class="bookico" aria-hidden="true"></span><div><h1>Pokédex</h1><p class="muted">Explore a enciclopédia, registre suas capturas e planeje suas hunts.</p></div></div>
    <div class="prog"><span>Progresso da Pokédex</span><div class="spread"><b id="ownN">${o} / ${A.length}</b><b class="blue" id="ownP">${pct}%</b></div><div class="meter"><i id="ownBar" style="width:${pct}%"></i></div></div></section>`,
  controls:search('Busca rápida…',take('pokedex'))+typeChips('type','Tipo')+sel('gen','Geração',[['','Todas'],...Object.entries(REGIONS).map(([g,n])=>[g,`Gen ${g} · ${n}`])])
    +sel('own','Coleção',[['','Todos'],['1','Possuo'],['0','Não possuo'],['fav','Favoritos']])+sel('shiny','Variante',[['','Normal + shiny'],['0','Só normal'],['1','Só shiny']]),
  extra:`<div class="bar" id="moreBox" hidden>${sel('ord','Ordenar',[['id','Número'],['lvd','Nível (↓)'],['lva','Nível (↑)'],['tier','Tier'],['name','Nome']])}${sel('cat','Categoria',[['','Todas'],...cats])}${typeChips('pow','Tipo de poder (golpes)')}
      ${sel('hunt','Hunts e instâncias',[['','Todas'],['inst','Com instância documentada'],['hunt','Com hunt documentada'],['none','Sem hunt documentada']])}
      <label>Level<span class="row" style="flex-wrap:nowrap"><input type="number" data-f="min" id="f-min" placeholder="mín"><input type="number" data-f="max" id="f-max" placeholder="máx"></span></label></div>
    <div class="spread viewbar"><div class="row"><div class="seg" role="group" aria-label="Layout"><button data-lay="grid" aria-pressed="${dexView.lay==='grid'}" title="Grade">▦</button><button data-lay="list" aria-pressed="${dexView.lay==='list'}" title="Lista">☰</button></div>
      <div class="seg" role="group" aria-label="Densidade"><button data-den="full" aria-pressed="${dexView.den==='full'}">Completo</button><button data-den="compact" aria-pressed="${dexView.den==='compact'}">Compacto</button></div></div><button class="btn ghost" id="moreF" type="button" aria-expanded="false">Mais filtros</button></div>`,
  items:()=>A,
  match:(r,v)=>{const g=geoOf(r);return (!v.q||norm(r.name).includes(v.q)||String(r.id)===v.q)&&tfOk(r.types,v.type,el.querySelector('#f-type')?.dataset.mode)&&(!v.pow||tfOk(powerOf(r),v.pow))&&(!v.gen||r.gen==v.gen)
    &&(!v.shiny||+r.shiny==v.shiny)&&(!v.own||(v.own==='fav'?!!fav[xid(r)]:+owned(r)==v.own))&&(!v.min||+r.level>=+v.min)&&(!v.max||+r.level<=+v.max)
    &&(!v.cat||catsOf(r).includes(v.cat))&&(!v.hunt||(v.hunt==='inst'?!!g.instances?.length:v.hunt==='hunt'?!!g.hunts?.length:!g.hunts?.length))},
  sort:v=>({id:(a,b)=>a.id-b.id||a.shiny-b.shiny,lvd:(a,b)=>b.level-a.level,lva:(a,b)=>a.level-b.level,tier:(a,b)=>(+a.tier||99)-(+b.tier||99),name:(a,b)=>a.name.localeCompare(b.name)})[v.ord],
  layout:dexView.lay==='list'?'list':dexView.den==='full'?'grid dexgrid':'grid mons',page:48,
  card:r=>dexView.lay==='list'?dexRow(r):dexView.den==='full'?dexCard(r):monCard(r)});
  el.onclick=e=>{
    if(e.target.id==='moreF'){const b=el.querySelector('#moreBox');b.hidden=!b.hidden;e.target.setAttribute('aria-expanded',!b.hidden);return}
    const l=e.target.closest('[data-lay],[data-den]');if(l){if(l.dataset.lay)dexView.lay=l.dataset.lay;else dexView.den=l.dataset.den;store.set('sd-dexview',dexView);
      const keep={};el.querySelectorAll('[data-f]').forEach(i=>keep[i.id]=[i.value,i.dataset.v,i.dataset.mode]);const open=!el.querySelector('#moreBox').hidden;
      V.pokedex(el).then(()=>{for(const id in keep){const i=el.querySelector('#'+id);if(!i)continue;i.value=keep[id][0];if(keep[id][1]!=null){i.dataset.v=keep[id][1];if(keep[id][2])i.dataset.mode=keep[id][2];tfSync(i.closest('.tf'),1)}}el.querySelector('#moreBox').hidden=!open;el.querySelector('#f-q').dispatchEvent(new Event('input',{bubbles:true}))})}
  };
  paintTray();
};

/* Hunt Finder: três modos, como no PKA Tools */
let huntMode='poke',huntTypes=new Set(store.get('sd-team',[]));
V.hunts=async el=>{
  const [GEO,CAT]=await Promise.all([get('GEO_DB'),get('HUNT_CATALOG')]);
  const seen=new Map();
  for(const v of Object.values(GEO))for(const h of v.hunts||[]){const k=h.name+'|'+h.cat+'|'+(h.map||'');if(!seen.has(k)){
    const range=h.range||(CAT[h.mobs?.[0]]?.[h.cat]?.range||[]).join('–');
    const mobs=(h.mobs||[]).map(byName).filter(Boolean);
    const hit=TYPES.filter(t=>mobs.length&&mobs.every(m=>mult(m.types,t)>=2));
    seen.set(k,{...h,range,hit,lo:parseInt(range)||0,hay:norm([h.name,...(h.mobs||[])].join(' '))})}}
  const H=[...seen.values()];
  const card=h=>`<article class="card"><div class="spread"><h3>${esc(h.name)}</h3><span class="tag">${esc(h.cat)}</span></div>
    <div class="row">${(h.mobs||[]).map(m=>`<button class="row" data-mon="${esc(m)}" style="background:none;border:0;color:inherit;cursor:pointer;padding:0">${img(sprite(m),m).replace('<img','<img width="40" height="40"')}<span class="small">${esc(m)}</span></button>`).join('')}</div>
    ${h.range?`<span class="small">Level <b>${esc(h.range)}</b></span>`:''}${h.coords?`<span class="small">Coordenadas <b>${esc(h.coords)}</b></span>`:''}
    ${h.hit.length?`<div class="row small">Apanha de: ${h.hit.map(t=>typeTag(t,huntTypes.has(t)?'outline:2px solid var(--gold)':'')).join('')}</div>`:''}
    <div class="row small">${ext(h.map,'Mapa ↗')}${h.checked?`<span class="muted">conferido ${esc(h.checked)}</span>`:''}</div></article>`;
  const modes=`<div class="seg" role="group" aria-label="Modo">${[['poke','Achar poke'],['time','Pelo meu time'],['level','Por level']].map(([m,t])=>`<button data-mode="${m}" aria-pressed="${huntMode===m}">${t}</button>`).join('')}</div>`;
  const head=`<h1>Hunt Finder</h1><p class="muted">Digite o poke e pegue mapa, level e coordenadas — ou marque os tipos do teu time.</p>${modes}`;
  const counts=t=>H.filter(h=>h.hit.includes(t)).length;
  const typesBox=()=>`<div class="spread"><h3>Que tipo teu time bate?</h3><button class="btn ghost" id="clr">Limpar</button></div><div class="types" id="tbox">${TYPES.map(t=>`<button data-type="${t}" aria-pressed="${huntTypes.has(t)}"><span class="row"><i style="background:${D.TYPE_META[t]?.[0]}"></i>${t}</span><small>${counts(t)}</small></button>`).join('')}</div>`;
  const opts={head,layout:'grid wide',items:()=>H,card,page:40};
  let draw;
  if(huntMode==='poke')draw=listView(el,{...opts,controls:search('Ex.: Charizard, Gengar…',take('hunts'))+sel('cat','Categoria',[['','Todas'],...new Set(H.map(h=>h.cat))]),
    match:(h,v)=>(!v.q||h.hay.includes(v.q))&&(!v.cat||h.cat===v.cat)});
  else if(huntMode==='time')draw=listView(el,{...opts,extra:typesBox(),controls:sel('cat','Categoria',[['','Todas'],...new Set(H.map(h=>h.cat))]),
    match:(h,v)=>huntTypes.size>0&&h.hit.some(t=>huntTypes.has(t))&&(!v.cat||h.cat===v.cat),
    sort:()=>(a,b)=>b.hit.filter(t=>huntTypes.has(t)).length-a.hit.filter(t=>huntTypes.has(t)).length||a.lo-b.lo});
  else draw=listView(el,{...opts,controls:`<label>Meu level<input type="number" data-f="lv" id="f-lv" value="${store.get('sd-lv','')}" placeholder="Ex.: 120"></label>`+sel('cat','Categoria',[['','Todas'],...new Set(H.map(h=>h.cat))]),
    match:(h,v)=>{if(v.lv)store.set('sd-lv',v.lv);const [a,b]=String(h.range).split(/[–-]/).map(Number);return h.range&&(!v.lv||(+v.lv>=a&&(!b||+v.lv<=b+50)))&&(!v.cat||h.cat===v.cat)},
    sort:()=>(a,b)=>a.lo-b.lo});
  el.onclick=e=>{
    const m=e.target.closest('[data-mode]');if(m){huntMode=m.dataset.mode;V.hunts(el);return}
    const t=e.target.closest('[data-type]');if(t){huntTypes.has(t.dataset.type)?huntTypes.delete(t.dataset.type):huntTypes.add(t.dataset.type);store.set('sd-team',[...huntTypes]);t.setAttribute('aria-pressed',huntTypes.has(t.dataset.type));draw();return}
    if(e.target.id==='clr'){huntTypes.clear();store.set('sd-team',[]);V.hunts(el)}
  };
  if(huntMode==='time'&&!huntTypes.size)el.querySelector('#out').innerHTML='<p class="empty">Marque os tipos de ataque do teu time acima.</p>';
};

V.instancias=async el=>{
  const [GEO,RT]=await Promise.all([get('GEO_DB'),get('INSTANCE_ROUTES37')]);
  const seen=new Map();for(const v of Object.values(GEO))for(const i of v.instances||[])if(!seen.has(i.name))seen.set(i.name,i);
  const routes=new Map(RT.routes.map(r=>[norm(r.name),r]));
  const items=[...seen.values(),...RT.routes.filter(r=>![...seen.values()].some(i=>norm(i.boss||i.name).includes(norm(r.name)))).map(r=>({name:'Instância de '+r.name,kind:'Instância',boss:r.name,route:r}))];
  listView(el,{head:`<h1>Instâncias e rotas</h1><p class="muted">Dens, bosses, recompensas e o passo a passo até cada instância.</p>`,
    controls:search('Boss, mob ou portal',take('instancias'))+sel('kind','Tipo',[['','Todos'],...new Set(items.map(i=>i.kind))]),
    items:()=>items,layout:'grid wide',page:30,
    match:(i,v)=>(!v.q||norm([i.name,i.boss,i.portal,...(i.mobs||[])].join(' ')).includes(v.q))&&(!v.kind||i.kind===v.kind),
    card:i=>{const r=i.route||routes.get(norm((i.boss||'').replace(/^Shiny /,'')));return `<article class="card"><div class="spread"><h3>${esc(i.name)}</h3><span class="tag">${esc(i.kind)}</span></div>
      ${i.boss?`<div class="row">${img(sprite(i.boss)).replace('<img','<img width="56"')}<span>Boss: ${monLink(i.boss)}</span></div>`:''}
      ${i.mobs?.length?`<div class="row small">Mobs: ${i.mobs.map(monLink).join('')}</div>`:''}
      ${i.xp?`<span class="small">XP: <b>${i.xp.toLocaleString('pt-BR')}</b> · Jogadores: ${esc(i.players)}</span>`:''}
      ${i.portal?`<span class="small">Portal: ${esc(i.portal)}</span>`:''}${i.requirement?`<span class="small muted">${esc(i.requirement)}</span>`:''}
      ${i.rewards?.length?`<details><summary class="small">Recompensas (${i.rewards.length})</summary><p class="small">${i.rewards.map(esc).join(', ')}</p></details>`:''}
      ${r?`<details><summary class="small">Como chegar${r.coord?' · '+esc(r.coord):''}</summary>${r.steps.map(s=>`<p class="small"><b>${esc(s.titlePt||s.title)}</b><br>${esc(s.textPt||s.text)}</p>${s.src?img(s.src,s.titlePt||'').replace('<img','<img class="mapimg"'):''}`).join('')}</details>`:''}
      <div class="row small">${ext(i.map,'Mapa ↗')}</div></article>`}});
};

V.dungeons=async el=>{
  const [Z,GEO]=await Promise.all([get('DZ23'),get('GEO_DB')]);const dens=Z.portals.flatMap(p=>p.dens.map(d=>({...d,portal:p.nombre})));
  // local do portal: álbum de mapa e cidade, vindos das dens do GEO_DB
  const where={};JSON.stringify(GEO,(k,v)=>{if(v&&v.portal&&v.rewards&&!where[v.portal])where[v.portal]={map:v.map,city:v.city};return v});
  const dif={easy:'Fácil',medium:'Média',hard:'Difícil',expert:'Expert'};
  listView(el,{head:`<h1>Dungeons e shards</h1><p class="muted">${Z.portals.length} portais e ${dens.length} dens. Cada card mostra o portal da den e, quando a fonte informa, a cidade perto dele. As fontes ainda não publicam a coordenada dos portais. Fonte: ${ext(Z.source,'Poke Alliance Wiki')} (conferido ${esc(Z.checked)}).</p>`,
    controls:search('Boss, spawn ou drop',take('dungeons'))+sel('portal','Portal',[['','Todos'],...Z.portals.map(p=>p.nombre)])+sel('dif','Dificuldade',[['','Todas'],...Object.entries(dif)]),
    items:()=>dens,layout:'grid wide',page:30,
    match:(d,v)=>(!v.q||norm([d.pokemon,...d.spawns,...d.drops].join(' ')).includes(v.q))&&(!v.portal||d.portal===v.portal)&&(!v.dif||d.dificultad===v.dif),
    card:d=>`<article class="card"><div class="dloc small">${pin}<b>${esc(d.portal)}</b>${where[d.portal]?.city?` · perto de ${esc(where[d.portal].city)}`:''}</div><div class="row">${img(asset('pokemon',d.pokemon)).replace('<img','<img width="64"')}<div><h3>${esc(d.pokemon.replace(/-/g,' '))}</h3><span class="tag">${esc(dif[d.dificultad]||d.dificultad)}</span></div></div>
      <span class="small">${d.mobs} mobs · ${d.jugadores} jogador(es) · <b>${(d.xp||0).toLocaleString('pt-BR')} XP</b></span>
      <div class="row small">Spawns: ${d.spawns.map(s=>esc(s.replace(/-/g,' '))).join(', ')}</div>
      <div class="row small muted">Drops: ${d.drops.map(s=>esc(s.replace(/-/g,' '))).join(', ')}</div></article>`});
};

/* ---------- Rocket semanal ---------- */
const DAY=864e5;
const localDate=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
function weekly(R){ // a entrada mais recente que já começou; a próxima troca é 7 dias depois
  const now=Date.now(),list=[...R.weekly].sort((a,b)=>localDate(b.since)-localDate(a.since));
  const cur=list.find(w=>localDate(w.since)<=now)||list.at(-1);
  const next=localDate(cur.since).getTime()+7*DAY;
  return {...cur,next,stale:now>=next};
}
function weeklyHTML(R,w,compact){
  return `<section class="weekly${w.stale?' stale':''}"><div><span class="tag ${w.stale?'gold':'ok'}">${w.stale?'Esconderijo pode ter mudado':'Esconderijo da semana'}</span>
    <h2>Rocket semanal — ${esc(w.label)}</h2><p>${esc(w.note||'')}</p>
    ${w.stale?`<p class="small">A semana virou e o novo local ainda não foi cadastrado. ${ext('https://pkatools.com.br/rocket','Conferir local atual ↗')}</p>`:''}
    <div class="row">${ext(R.basesMap,'Mapa das bases ↗')}${compact?'<a class="btn ghost" href="#rocket">Ver counters</a>':''}</div></div>
    <div class="cd"><span class="small muted">${w.stale?'Desde':'Troca em'}</span><b data-cd="${w.next}">—</b><span class="small muted">${new Date(w.next).toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit'})}</span></div></section>`;
}
function tick(){
  for(const c of document.querySelectorAll('[data-cd]')){const t=Math.abs(+c.dataset.cd-Date.now()),d=Math.floor(t/DAY),h=Math.floor(t%DAY/36e5),m=Math.floor(t%36e5/6e4);c.textContent=`${d}d ${h}h ${m}m`}
}
setInterval(tick,30000);
let rocketTeam='todas';
V.rocket=async el=>{
  const [R,MV]=await Promise.all([get('rockets'),get('MOVES')]),w=weekly(R),pick=store.get('sd-rocket',{});D.MOVES=MV;
  // mesmo cálculo da Recomendação de batalha: tipo dos golpes do meu contra os tipos dele, e o contrário
  const verdict=(me,foe)=>{const m=matchup(me,foe);if(!m)return '';const {off,def,cls,txt}=m;
    return `<span class="verd ${cls}" title="Seu dano nele: ${xfmt(off)} · dano dele em você: ${xfmt(def)}">${txt} <small>· você causa ${xfmt(off)}, recebe ${xfmt(def)}</small></span>`};
  const mine=n=>inv.mons.some(m=>m.name===n);
  const myPick=(t,i)=>pick[t.id+'|'+i]||'';
  const ready=t=>t.pairs.filter((p,i)=>mine(myPick(t,i)||p.counter.label)).length;
  const eff=(t,i)=>myPick(t,i)||t.pairs[i].counter.label;
  const foePick=(name,v,id,foe,mem)=>picker('mon',name,v,id).replace('class="pick"',`class="pick" data-foe="${esc(foe)}"${mem?' data-mem':''}`);
  const round=(t,p,i)=>{const n=eff(t,i),chosen=!!myPick(t,i)&&myPick(t,i)!==p.counter.label,has=mine(n),isDitto=/ditto/i.test(n),memV=pick[t.id+'|'+i+'#m']||'',fight=isDitto&&memV?memV:n;
    return `<div class="round ${has?'is-ok':'is-miss'}">
    <div class="rkhead"><span class="rknum">Round ${i+1}</span><span class="rkst ${has?'okc':''}">${has?'✓ Pronto, está no seu inventário':'⚠ Não está no seu inventário'}</span></div>
    <div class="rkbody">
      <button class="rkfoe" data-mon="${esc(p.npc.label)}">${img(sprite(p.npc.label),p.npc.label)}<span><small>Inimigo</small><b>${esc(p.npc.label)}</b></span></button>
      <span class="vs" aria-hidden="true">VS</span>
      <div class="rkme"><small>Você leva <span class="rkbadge ${chosen?'mine':''}">${chosen?'Sua escolha':'Sugestão da comunidade'}</span></small>${foePick('rk:'+t.id+'|'+i,n,'rk-'+t.id+'-'+i,p.npc.label)}</div>
    </div>
    ${isDitto?`<div class="rkditto"><small>Memória do Ditto: qual Pokémon ele vai virar?</small>${foePick('rk:'+t.id+'|'+i+'#m',memV,'rkm-'+t.id+'-'+i,p.npc.label,1)}
      <p class="small muted">${memV?`A avaliação abaixo usa o tipo e os golpes do ${esc(memV)}.`:'Escolha a memória para avaliar. Sem ela, o Ditto luta como Normal.'} Não achamos fonte do PokeAlliance dizendo se o Ditto transformado perde força; em outros servidores ele fica de 20 a 25% mais fraco. Por isso não descontamos nada.</p></div>`:''}
    <div class="rkfoot">${verdict(fight,p.npc.label)}${chosen?`<span class="small muted">Sugerido: <button class="linkbtn" data-mon="${esc(p.counter.label)}">${esc(p.counter.label)}</button> · <button class="linkbtn" data-rkreset="${esc(t.id+'|'+i)}">voltar ao sugerido</button></span>`:''}</div></div>`};
  const team=t=>`<section class="rkteam"><div class="spread"><h2>${esc(t.name)}</h2><span class="muted small">${t.pairs.length} rounds · <b style="color:${ready(t)===t.pairs.length?'var(--ok)':'inherit'}">${ready(t)}/${t.pairs.length} no seu inventário</b></span></div>
    <div class="rkline" aria-label="Seu time contra ${esc(t.name)}"><span class="small muted">Seu time:</span>${t.pairs.map((p,i)=>`<span class="rkmini ${mine(eff(t,i))?'ok':'miss'}" title="Round ${i+1}: ${esc(eff(t,i))}">${img(sprite(eff(t,i)),eff(t,i))}<small>${i+1}</small></span>`).join('')}</div>
    <div class="rounds">${t.pairs.map((p,i)=>round(t,p,i)).join('')}</div></section>`;
  const draw=()=>{el.innerHTML=`<h1>Rocket semanal</h1><p class="muted">Equipe do NPC → counter pra levar. O esconderijo troca toda semana; a página escolhe sozinha o local pela data.</p>${weeklyHTML(R,w)}
    <div class="seg" role="group" aria-label="Equipe">${[['todas','Todas'],...R.teams.map(t=>[t.id,t.name])].map(([id,n])=>`<button data-team="${id}" aria-pressed="${rocketTeam===id}">${esc(n)}</button>`).join('')}</div>
    ${R.teams.filter(t=>rocketTeam==='todas'||t.id===rocketTeam).map(team).join('')}
    <p class="note">${esc(R.tip.replace(/\\n/g,' '))} Counters da planilha da comunidade; times podem mudar com updates.</p>`;tick()};
  el.oninput=e=>{const p=e.target.closest('.pickpop');if(p)paintPick(p.parentElement,e.target.value)};
  el.onclick=e=>{const b=e.target.closest('[data-team]');if(b){rocketTeam=b.dataset.team;draw();return}
    const pb=e.target.closest('.pickbtn');if(pb){const pop=pb.parentElement.querySelector('.pickpop');el.querySelectorAll('.pickpop').forEach(x=>{if(x!==pop)x.hidden=true});pop.hidden=!pop.hidden;if(!pop.hidden){paintPick(pb.parentElement);pop.querySelector('input').value='';pop.querySelector('input').focus()}return}
    const o=e.target.closest('[data-pv]');if(o){const k=o.closest('.pick').querySelector('input[type=hidden]').name.slice(3);pick[k]=o.dataset.pv;store.set('sd-rocket',pick);draw();return}
    const rs=e.target.closest('[data-rkreset]');if(rs){delete pick[rs.dataset.rkreset];store.set('sd-rocket',pick);draw();return}
    if(!e.target.closest('.pick'))el.querySelectorAll('.pickpop').forEach(x=>x.hidden=true)};
  draw();
};

/* ---------- Pokémon extras ---------- */
V.tiers=el=>{
  const order=['1','2','3','4','5','6','7','Super Rare','Ultra Rare','Legendary','Mythic','ULTIMATE'];
  const draw=listView(el,{head:`<h1>Tier list</h1><p class="muted">Todos os Pokémon por tier. T1 é o topo.</p>`,
    controls:search('Nome',take('tiers'))+sel('type','Tipo',[['','Todos'],...TYPES])+sel('shiny','Shiny',[['','Normal + shiny'],['0','Só normal'],['1','Só shiny']]),
    items:()=>order,layout:'list',page:99,
    match:()=>true,
    card:t=>{const v={q:norm($('#f-q').value),type:$('#f-type').value,shiny:$('#f-shiny').value};
      const a=D.ACTIVE.filter(r=>r.tier===t&&(!v.q||norm(r.name).includes(v.q))&&(!v.type||r.types.includes(v.type))&&(!v.shiny||+r.shiny==v.shiny));
      return a.length?`<section class="card"><div class="spread"><h2>${/^\d$/.test(t)?'Tier '+t:esc(t)}</h2><span class="muted">${a.length}</span></div>
        <div class="row">${a.map(r=>`<button data-mon="${esc(r.name)}" title="${esc(r.name)}" style="background:var(--panel2);border:1px solid var(--line);border-radius:10px;cursor:pointer;padding:2px">${img(sprite(r.name),r.name).replace('<img','<img width="48" height="48"')}</button>`).join('')}</div></section>`:''}});
};

V.balls=async el=>{
  const CAP=await get('CAPTURE_SNAPSHOT');
  const rows=Object.entries(CAP).map(([k,v])=>{const [id,,name]=k.split('|');return {id,name,...v.capture,at:v.updatedAt}}).filter(r=>r.captures);
  const max=Math.max(...rows.map(r=>r.mean));
  listView(el,{head:`<h1>Médias de balls</h1><p class="muted">Quantas balls cada Pokémon costuma custar, pelas capturas registradas no Critical Catch (${rows.length} espécies, atualizado ${new Date(rows[0].at).toLocaleDateString('pt-BR')}).</p>`,
    controls:search('Nome',take('balls'))+sel('shiny','Shiny',[['','Todos'],['1','Só shiny'],['0','Só normal']])+sel('ord','Ordenar',[['mean','Mais caros'],['meanA','Mais baratos'],['captures','Mais capturas'],['name','Nome']]),
    items:()=>rows,layout:'bars',page:80,
    match:(r,v)=>(!v.q||norm(r.name).includes(v.q))&&(!v.shiny||+r.name.startsWith('Shiny ')==v.shiny),
    sort:v=>({mean:(a,b)=>b.mean-a.mean,meanA:(a,b)=>a.mean-b.mean,captures:(a,b)=>b.captures-a.captures,name:(a,b)=>a.name.localeCompare(b.name)})[v.ord],
    card:r=>`<div class="b"><button class="tag" data-mon="${esc(r.name)}" style="cursor:pointer;justify-content:flex-start;overflow:hidden">${esc(r.name)}</button><span style="width:${(r.mean/max*100).toFixed(1)}%" title="mediana ${r.median}, ${r.captures} capturas"></span><b>${Math.round(r.mean)}</b></div>`});
};

V.tipos=el=>{
  const s=store.get('sd-tipos',['Fogo','']);
  el.innerHTML=`<h1>Calculadora de tipos</h1><p class="muted">Escolha o tipo do Pokémon que vai apanhar. Multiplicadores no padrão da Alliance (1.5x, 0.5x, 0.4x).</p>
    <div class="bar">${sel('t1','Tipo 1',TYPES,s[0])}${sel('t2','Tipo 2',[['','—'],...TYPES],s[1])}</div><div id="out"></div>`;
  const draw=()=>{const t=[$('#f-t1').value,$('#f-t2').value].filter(Boolean);store.set('sd-tipos',[t[0],t[1]||'']);
    const g={};for(const a of TYPES){const l=alliance(mult(t,a));(g[l]??=[]).push(a)}
    const mons=D.ACTIVE.filter(r=>r.types.length===t.length&&t.every(x=>r.types.includes(x)));
    $('#out').innerHTML=['1.5x','1x','0.5x','0.4x','imune'].filter(l=>g[l]).map(l=>`<section class="card" style="margin-bottom:10px"><h3>Recebe ${l}</h3><div class="row">${g[l].map(typeTag).join('')}</div></section>`).join('')
      +`<h2 style="margin-top:20px">Pokémon com ${t.map(esc).join(' / ')} (${mons.length})</h2><div class="grid">${mons.slice(0,60).map(monCard).join('')}</div>`};
  el.oninput=draw;draw();
};

/* ---------- Itens ---------- */
V.itens=async el=>{
  const [DB,map]=await Promise.all([get('DATABASE'),dropIndex()]);
  const monsOf=i=>map.get(norm(i.name))?.mons||new Set(i.top||[]);
  listView(el,{head:`<h1>Itens</h1><p class="muted">${DB.itens.length} itens: materiais, stones, orbs, helds e mais.</p>`,
    controls:search('Nome do item',take('itens'))+sel('tipo','Tipo',[['','Todos'],...new Set(DB.itens.map(i=>i.tipo))])+sel('ob','Obtenção',[['','Todas'],...new Set(DB.itens.map(i=>i.obtencao).filter(Boolean))])+ptSel()+monPick(),
    items:()=>DB.itens,
    match:(i,v)=>(!v.q||norm(i.name).includes(v.q))&&(!v.tipo||i.tipo===v.tipo)&&(!v.ob||i.obtencao===v.ob)&&monsMatch(monsOf(i),v),
    card:i=>`<article class="card"><div class="row">${i.icone?img(asset('item',i.slug)).replace('<img','<img width="40"'):''}<h3>${esc(i.name)}</h3></div>
      <span class="small muted">${esc(i.tipo)} · ${esc(i.obtencao)}</span>
      ${(i.fin||[]).length?`<div class="row">${i.fin.map(f=>`<span class="tag">${esc(f)} · ${i.finN?.[f]||0}</span>`).join('')}</div>`:''}
      ${i.top?.length?`<div class="row small">Dropa de: ${i.top.map(monLink).join('')}${i.nFrom>i.top.length?' <span class="muted">e outros</span>':''}</div>`:''}</article>`});
};

/* chance de drop por kill (SmartDex): b=hunt normal, w=Wildscape, p=primal; c<0 = "Muito raro" (o jogo não mostra %) */
async function chances(){if(D.CH)return D.CH;const X=await get('DROP_CHANCE');
  const dec=v=>{const o={};for(const part of v.split('|')){const rows=part.slice(2);o[part[0]]=rows?rows.split(';').map(r=>{const [i,c,q]=r.split(',');return {n:X.I[parseInt(i,36)],c:c==='r'?-1:+c,q:q||'1-1'}}):[]}return o};
  const rev=new Map(Object.entries(D.SPRITE_SLUGS).map(([n,sl])=>[sl,n]));
  return D.CH={get:slug=>{let v=X.S[slug];if(v?.startsWith('='))v=X.S[v.slice(1)];return v?dec(v):null},
    all:()=>Object.keys(X.S).map(sl=>({sl,name:byName(rev.get(sl)||sl.replace(/-/g,' '))?.name})).filter(x=>x.name)}}
const fmtPct=c=>c.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
const pctTag=c=>c==null?'':c<0?'<span class="tag vrare" title="O jogo não mostra a porcentagem: drop muito difícil">Muito raro</span>':`<span class="tag pct${c<=5?' gold':''}" title="Chance por kill">${fmtPct(c)}</span>`;
const bestOf=(z,n)=>{let b=null;for(const k of ['b','w','p'])for(const d of z[k]||[])if(norm(d.n)===n&&(b==null||d.c>b))b=d.c;return b};
async function dropIndex(){
  const [G,DB,DR]=await Promise.all([get('GUIDE_INFO'),get('DATABASE'),get('DROP_DB19')]);
  const map=new Map();
  const add=(item,mon)=>{const k=norm(item);if(!map.has(k))map.set(k,{name:item,mons:new Set(),talents:[]});map.get(k).mons.add(mon)};
  for(const [mon,v] of Object.entries(G))for(const d of v.drops||[])add(d,mon);
  for(const i of DB.itens)for(const m of i.top||[])add(i.name,m);
  for(const [mon,v] of Object.entries(DR))for(const d of [...(v.dropsNormal||[]),...(v.dropsShiny||[])]){add(d.name,mon);const e=map.get(norm(d.name));for(const t of d.talents||[])if(!e.talents.some(x=>x.buff===t.buff))e.talents.push(t)}
  const CH=await chances();
  for(const {sl,name} of CH.all()){const z=CH.get(sl);for(const n of new Set(Object.values(z).flat().map(d=>norm(d.n)))){const d=Object.values(z).flat().find(x=>norm(x.n)===n);add(d.n,name);const e=map.get(n);(e.ch||=new Map()).set(name,bestOf(z,n))}}
  // raridade do item = a melhor chance entre todas as fontes conhecidas
  for(const e of map.values())if(e.ch){e.best=Math.max(...e.ch.values());e.mons=new Set([...e.mons].sort((a,b)=>(e.ch.get(b)??-2)-(e.ch.get(a)??-2)))}
  return map;
}
V.drops=async el=>{
  const [DB,map,P,X]=await Promise.all([get('DATABASE'),dropIndex(),get('PKA14'),get('TALENTS_TIER')]);
  // ícone: item do site → item de boost → item de talento
  const icon=new Map();for(const [n,u] of Object.entries(X.ic))icon.set(norm(n),TAL_CDN+u+'.png');
  for(const b of P.boost)if(b[3])icon.set(norm(b[0]),b[3]);for(const i of DB.itens)if(i.icone)icon.set(norm(i.name),asset('item',i.slug));
  const boostOf=new Map(P.boost.map(b=>[norm(b[0]),b[1]]));
  const items=[...map.values()];
  const BANDS=[['Sempre cai',c=>c>=100,'todo kill dropa'],['Comum',c=>c>25&&c<100,'mais de 25%'],['Incomum',c=>c>5&&c<=25,'6 a 25%'],['Raro',c=>c>=0&&c<=5,'até 5% por kill'],['Muito raro',c=>c<0,'o jogo não mostra a %'],['Sem chance registrada',c=>c==null,'']];
  const band=c=>BANDS.findIndex(([,f])=>f(c));
  const ico=i=>icon.get(norm(i.name))?`<img src="${esc(icon.get(norm(i.name)))}" alt="" loading="lazy">`:'<span class="noico" aria-hidden="true">?</span>';
  const rare=i=>i.best==null?'':`<span class="dchip b${band(i.best)}">${BANDS[band(i.best)][0]}</span>`;
  const used=i=>[i.talents.length?'Talento':'',boostOf.has(norm(i.name))?'Boost':''].filter(Boolean);
  const open=i=>{const rows=BANDS.map(([t,f,note],k)=>{const ms=[...i.mons].filter(m=>f(i.ch?.get(m)));if(!ms.length)return'';
      return `<section class="dgrp"><p class="dband b${k}">${t} <span>${ms.length} Pokémon${note?' · '+note:''}</span></p><div class="dmons">${ms.map(m=>{const c=i.ch?.get(m),r=byName(m);
        return `<div class="dmon">${r?img(sprite(r.name),m):''}<button class="linkbtn" data-mon="${esc(m)}">${esc(m)}</button>${c!=null&&c>=0?`<b class="mpct">${fmtPct(c)}</b>`:''}${r?`<button class="linkbtn small" data-locmap="${esc(r.name)}" title="Onde achar">${pin}</button>`:''}</div>`}).join('')}</div></section>`}).join('');
    $('#dlgBody').innerHTML=`<div class="dhead">${ico(i)}<div><h2 style="margin:0;text-transform:capitalize">${esc(i.name)}</h2><div class="row">${rare(i)}<span class="small muted">${i.mons.size} Pokémon dropam</span>${used(i).map(u=>`<span class="tag">Usado em ${u}</span>`).join('')}</div></div></div>
      <p class="small muted">A % é a chance de o item cair a cada Pokémon derrotado (a melhor entre hunt normal, Wildscape e Primal). O 📍 mostra onde achar o Pokémon.</p>${rows}
      ${i.talents.length?`<section class="dgrp"><p class="dband">Talentos que pedem este item</p>${i.talents.map(t=>`<p class="small">${t.qty}× → ${esc(t.buff)}</p>`).join('')}</section>`:''}
      ${boostOf.has(norm(i.name))?`<p class="small">Material de <b>boost</b> do elemento ${esc(boostOf.get(norm(i.name)))}. <a href="#boost" data-close>Ver Boost →</a></p>`:''}`;
    $('#dlg').showModal()};
  listView(el,{head:`<h1>Drops</h1><p class="muted">Busque um item e toque nele para ver quem dropa, a chance por kill e onde achar cada Pokémon. Fonte da chance: SmartDex.</p>`,
    controls:search('Ex.: fire stone, ectoplasm…',take('drops'))+sel('rar','Raridade',[['','Todas'],['mr','Muito raro'],['r','Raro (até 5%)'],['c','Comum (mais de 5%)']])+sel('uso','Usado em',[['','Tudo'],['t','Talentos'],['b','Boost']])+ptSel()+monPick()+sel('ord','Ordenar',[['n','Mais fontes'],['d','Mais difícil'],['a','Nome']]),
    items:()=>items,layout:'dgridx',page:60,
    match:(i,v)=>(!v.q||norm(i.name).includes(v.q)||[...i.mons].some(m=>norm(m).includes(v.q)))&&(!v.rar||(i.best!=null&&(v.rar==='mr'?i.best<0:v.rar==='r'?i.best>=0&&i.best<=5:i.best>5)))&&(!v.uso||(v.uso==='t'?i.talents.length:boostOf.has(norm(i.name))))&&monsMatch(i.mons,v),
    sort:v=>v.ord==='a'?(a,b)=>a.name.localeCompare(b.name):v.ord==='d'?(a,b)=>(a.best??999)-(b.best??999):(a,b)=>b.mons.size-a.mons.size,
    card:i=>{const top=[...i.mons].slice(0,4);return `<button class="dtile" data-drop="${esc(norm(i.name))}">${ico(i)}<span class="dname">${esc(i.name)}</span>
      <span class="dmeta">${rare(i)}${used(i).map(u=>`<span class="dchip">${u}</span>`).join('')}</span>
      <span class="dfaces">${top.map(m=>byName(m)?`<img src="${esc(sprite(byName(m).name))}" alt="" loading="lazy" title="${esc(m)}">`:'').join('')}<small>${i.mons.size} Pokémon</small></span></button>`}});
  const byKey=new Map(items.map(i=>[norm(i.name),i]));
  el.onclick=e=>{const t=e.target.closest('[data-drop]');if(t)open(byKey.get(t.dataset.drop))};
};

const TAL_CDN='https://cdn.pokealliancewiki.com/sprites/items/cliente/';
V.talentos=async el=>{
  const [X,DB]=await Promise.all([get('TALENTS_TIER'),get('DATABASE')]);
  const itemSlug=new Map(DB.itens.filter(i=>i.icone).map(i=>[norm(i.name),i.slug]));
  const ex=(s,e)=>X.en[e]?s.split('{N} ').join(X.en[e]+' ').split('{E}').join(e):s;
  const T=X.R.map(([e,t,n,ef,est,nd],i)=>{const el=X.els[e];return {k:'tal:'+i,el,t,name:ex(X.S[n],el),ef:ex(X.S[ef],el),est,items:nd.map(([a,q])=>[ex(X.S[a],el),q])}});
  const icon=n=>{const m=/^Medalha (.+)/.exec(n);if(m&&byName(m[1]))return sprite(byName(m[1]).name);
    if(X.ic[n])return TAL_CDN+X.ic[n]+'.png';const sl=itemSlug.get(norm(n));return sl?asset('item',sl):''};
  const st=store.get('sd-tal',{el:'Personagem',t:'1'});
  const prog=()=>{const a=T.filter(x=>x.el===st.el&&String(x.t)===st.t),d=a.filter(x=>done[x.k]).length;return `${d}/${a.length}`};
  const draw=listView(el,{head:`<h1>Talentos</h1><p class="muted">Escolha o elemento e o tier, e marque os talentos que já fez. O progresso fica salvo neste navegador.</p>
    <div class="taltiers">${X.tiers.map(([t,c,l],i)=>`<div><b>${t}</b><span>${c}</span><small>${l||'Sem level'}</small></div>`).join('')}</div>`,
    controls:sel('el','Elemento',X.els.map(e=>[e,e]))+sel('t','Tier',[['1','T1'],['2','T2'],['3','T3'],['4','T4'],['','Todos']])
      +sel('st','Mostrar',[['','Todos'],['0','Falta fazer'],['1','Feitos']])+search('Buscar talento ou item'),
    extra:`<p class="talprog"><b id="talprog"></b> feitos neste elemento e tier</p>`,
    items:()=>T,layout:'grid wide talgrid',page:60,
    match:(x,v)=>x.el===v.el&&(!v.t||String(x.t)===v.t)&&(!v.st||+!!done[x.k]==v.st)&&(!v.q||norm(x.name+' '+x.ef+' '+x.items.map(i=>i[0]).join(' ')).includes(v.q)),
    card:x=>`<article class="card tal${done[x.k]?' owned':''}" style="--c:${D.TYPE_META?.[x.el]?.[0]||'#27a9f3'}"><div class="spread" style="align-items:flex-start;gap:8px"><div><h3>${esc(x.name)}</h3>
        <p class="small muted" style="margin:2px 0 0">${esc(x.ef)}</p></div><span class="tag">T${x.t}</span></div>${x.est?'<span class="small" style="color:var(--gold)">Estimado — ainda sem print do jogo</span>':''}
      <div class="talitems">${x.items.map(([n,q])=>{const ic=icon(n),m=/^Medalha (.+)/.exec(n);return `<div class="talitem${m?' medal':''}">${ic?`<img class="ico" src="${esc(ic)}" alt="" loading="lazy">`:'<span class="ico"></span>'}<span>${m&&byName(m[1])?`<button class="linkbtn" data-mon="${esc(byName(m[1]).name)}">${esc(n)}</button>`:esc(n)}</span><b>×${q.toLocaleString('pt-BR')}</b></div>`}).join('')}</div>
      ${doneBox(x.k,'Feito')}</article>`});
  const sync=()=>{st.el=$('#f-el').value;st.t=$('#f-t').value;store.set('sd-tal',st);$('#talprog').textContent=prog()};
  $('#f-el').value=st.el;$('#f-t').value=st.t;draw();sync();
  el.addEventListener('input',sync);el.addEventListener('change',e=>{if(e.target.dataset.done!=null)setTimeout(()=>{$('#talprog').textContent=prog()})});
};
V.boost=async el=>{
  const P=await get('PKA14'),els=[...new Set(P.boost.map(b=>b[1]))];
  const tile=b=>`<div class="btile">${b[3]?`<img src="${esc(b[3])}" alt="" loading="lazy">`:'<span></span>'}<b>${esc(b[0])}</b>${b[2]?monLink(b[2]):''}</div>`;
  listView(el,{head:`<h1>Boost</h1><p class="muted">Para boostar um Pokémon você monta a <b>stone do elemento dele</b>: o fragmento do elemento + 3 itens. A <b>base</b> é fixa; os <b>materiais</b> vêm de Pokémon específicos e os 3 pedidos mudam (o jogo mostra quais na hora). Cada material diz de quem ele dropa.</p>`,
    controls:search('Item ou Pokémon',take('boost'))+sel('type','Elemento',[['','Todos'],...els]),
    items:()=>els,layout:'grid wide',page:30,
    match:(t,v)=>(!v.type||t===v.type)&&(!v.q||P.boost.some(b=>b[1]===t&&norm(b[0]+' '+b[2]+' '+t).includes(v.q))),
    card:t=>{const q=norm($('#f-q')?.value||''),all=P.boost.filter(b=>b[1]===t),hit=b=>!q||norm(b[0]+' '+b[2]+' '+t).includes(q);
      const base=all.filter(b=>!b[2]),mats=all.filter(b=>b[2]&&hit(b)),c=D.TYPE_META?.[t]?.[0]||'#27a9f3';
      return `<article class="card boostc" style="--c:${c}"><div class="spread"><h2>${typePill?typePill(t):esc(t)}</h2><span class="small muted">${mats.length} materiais</span></div>
        <p class="bsec">Base · sempre entra</p><div class="bbase">${base.map(tile).join('')}</div>
        <p class="bsec">Materiais · o jogo pede 3 destes</p><div class="bgrid">${mats.map(tile).join('')||'<p class="small muted">Nenhum material com essa busca.</p>'}</div></article>`}});
};

/* ---------- Mundo ---------- */
const mapThumb=alb=>alb&&alb.includes('/')?`<a href="https://smartdex.wiki.br/maps/${esc(alb)}.png" target="_blank" rel="noopener">${img(`https://smartdex.wiki.br/maps/${alb}.png`,'Localização').replace('<img','<img class="mapimg"')}</a>`:'';
let done=store.get('sd-done',{});
const doneBox=(k,label='Concluída')=>`<label class="donebox" data-stop><input type="checkbox" data-done="${esc(k)}"${done[k]?' checked':''}> ${label}</label>`;
V.npcs=async el=>{
  const DB=await get('DATABASE'),N=DB.npcs,cnt=c=>N.filter(n=>n.cat===c).length;
  const CITIES=['Pallet','Viridian','Pewter','Cerulean','Vermilion','Lavender','Celadon','Fuchsia','Saffron','Cinnabar','New Bark','Cherrygrove','Violet','Azalea','Goldenrod','Ecruteak','Olivine','Cianwood','Mahogany','Blackthorn','Littleroot','Oldale','Petalburg','Rustboro','Slateport','Mauville','Fallarbor','Lavaridge','Fortree','Lilycove','Shamouti Island','Trade Center','Moomoo Farm','Mundo digital'];
  const cityOf=n=>n.city||CITIES.find(c=>n.loc.includes(c))||['Hoenn','Johto','Kanto'].find(r=>n.loc.includes(r))||'';
  const found=[...new Set(N.map(cityOf).filter(Boolean))].sort((x,y)=>(CITIES.indexOf(x)+1||99)-(CITIES.indexOf(y)+1||99)),semLoc=N.filter(n=>!cityOf(n)).length;
  listView(el,{head:`<h1>NPCs</h1><p class="muted">${N.length} NPCs com função, local e tasks — incluindo ${cnt('gym')} de ginásio e ${cnt('hazard')} de Hazard.</p>`,
    controls:search('Nome, função ou Pokémon',take('npcs'))+sel('task','Filtro',[['','Todos'],['gym','Ginásios'],['hazard','Hazard tasks'],['1','Dão task de Pokémon']])+sel('city','Cidade',[['','Todas as cidades'],...found.map(c=>[c,c+' ('+N.filter(n=>cityOf(n)===c).length+')']),['-','Local não registrado ('+semLoc+')']])+sel('st','Status',[['','Todos'],['p','Tasks pegas (em andamento)'],['0','Pendentes'],['1','Concluídos']]),
    items:()=>N,layout:'grid wide',page:30,
    match:(n,v)=>(!v.q||norm([n.n,n.f,n.loc,...n.mobs,...(n.tasks||[]).map(t=>t.mon),...(n.team||[])].join(' ')).includes(v.q))
      &&(!v.task||(v.task==='1'?n.mobs.length||n.tasks?.length:n.cat===v.task))&&(!v.st||(v.st==='p'?done['pega:npc:'+n.s]&&!done['npc:'+n.s]:+!!done['npc:'+n.s]==v.st))&&(!v.city||(v.city==='-'?!cityOf(n):cityOf(n)===v.city)),
    card:n=>`<article class="card${n.cat?' npc-'+n.cat:''}${done['npc:'+n.s]?' owned':done['pega:npc:'+n.s]?' taken':''}"><div class="row" style="flex-wrap:nowrap">${n.img?img(asset('npc',n.s)).replace('<img','<img width="48"'):`<span class="npcico" aria-hidden="true">${n.cat==='gym'?'🏟️':n.cat==='hazard'?'⚠️':'👤'}</span>`}<div><h3>${esc(n.n)}</h3><span class="small">${esc(n.f)}</span></div>
        ${n.cat?`<span class="tag ${n.cat==='gym'?'gold':''}" style="margin-left:auto">${n.cat==='gym'?'Ginásio':'Hazard'}</span>`:''}</div>
      ${n.loc?`<span class="small muted">${pin} ${esc(n.loc)}</span>`:(n.city?`<span class="small muted">${pin} Caminho a partir de ${esc(n.city)} · lido no mapa abaixo</span>`:'<span class="small muted">Local não registrado nas fontes · veja o mapa abaixo</span>')}${n.mobs.length?`<div class="row small">${n.mobs.map(monLink).join('')}</div>`:''}
      ${n.tasks?.length?`<div><span class="small muted">Task: derrotar</span><div class="targets">${n.tasks.map(t=>`<button data-mon="${esc(t.mon)}" class="tgt">${img(sprite(t.mon),t.mon)}<b>×${t.qty}</b><span>${esc(t.mon)}</span></button>`).join('')}</div></div>`:''}
      ${n.team?.length?`<div><span class="small muted">Time do líder</span><div class="targets">${n.team.map(m=>`<button data-mon="${esc(m)}" class="tgt">${img(sprite(m),m)}<span>${esc(m)}</span></button>`).join('')}</div></div>`:''}
      ${n.info?`<p class="small muted" style="margin:0">${esc(n.info)}</p>`:''}
      <div class="row small">${ext(n.album,'Álbum do mapa ↗')}${ext(n.dungeon,'Mapa da dungeon ↗')}${n.src?`<span class="muted">${esc(n.src)}</span>`:''}</div>
      ${mapThumb(n.alb)}${n.tasks?.length||n.mobs.length?`<div class="doneboxes">${doneBox('pega:npc:'+n.s,'Task pega').replace('donebox','donebox pega')}${doneBox('npc:'+n.s,'Task concluída')}</div>`:doneBox('npc:'+n.s,'Feito')}</article>`});
};
V.quests=async el=>{
  const [DB,DI]=await Promise.all([get('DATABASE'),dropIndex()]);
  const npcBy=new Map(DB.npcs.map(n=>[n.s,n])),icon=new Map(DB.itens.filter(i=>i.icone).map(i=>[norm(i.name),i.slug]));
  const locBtn=n=>byName(n)?`<button class="linkbtn" data-locmap="${esc(byName(n).name)}">${pin} onde achar</button>`:'';
  // "Etapa 1: 150 Onix Tail, 200 Stone Rocks. Etapa 2: ..." -> etapas com itens e quantidades
  const steps=q=>{const parts=q.obj.split(/(?=Etapa \d+:)/).map(x=>x.trim()).filter(Boolean);
    return parts.map(t=>{const m=/^Etapa (\d+):\s*(.*)$/.exec(t),txt=m?m[2]:t;
      const items=[...txt.matchAll(/(\d[\d.]*)\s+([A-Z][A-Za-z' -]*?[A-Za-z])(?=\s*(?:,|\.|;| e |$))/g)].map(x=>({q:x[1],n:x[2].trim()}));
      return {n:m?m[1]:'',txt,items}})};
  const itemRow=({q,n})=>{const d=DI.get(norm(n)),nm=n.replace(/ normal$/i,''),mon=byName(nm)||byName(nm.replace(/s$/,''));
    const src=d?[...d.mons]:[];
    return `<div class="qitem">${icon.has(norm(n))?`<img class="ico" src="${esc(asset('item',icon.get(norm(n))))}" alt="">`:mon?img(sprite(mon.name),mon.name).replace('<img','<img class="ico"'):'<span class="ico"></span>'}
      <div><b>${esc(q)}× ${esc(n)}</b>${mon&&!d?`<div class="small">Pokémon alvo · ${locBtn(mon.name)}</div>`:''}
      ${src.length?`<div class="small muted">Dropa de:</div><div class="row small">${src.slice(0,6).map(m=>`<span class="qsrc">${monLink(m)}${pctTag(d.ch?.get(m))}${locBtn(m)}</span>`).join('')}${src.length>6?`<button class="linkbtn" data-go="drops|${esc(n)}">+${src.length-6} no Drops</button>`:''}</div>`:!mon?'<div class="small muted">Não achei de onde vem este item nos dados do site.</div>':''}</div></div>`};
  const npcRow=x=>{const n=npcBy.get(x.s)||x;return `<div class="qnpc">${n.img?img(asset('npc',n.s)).replace('<img','<img width="40"'):'<span class="npcico sm" aria-hidden="true">👤</span>'}
    <div><b>${esc(n.n)}</b><div class="small">${pin} ${n.loc||x.loc?esc(n.loc||x.loc):'<span class="muted">local não registrado na fonte</span>'}${(n.alb||x.alb)?.includes('/')?` · <a href="https://smartdex.wiki.br/maps/${esc(n.alb||x.alb)}.png" target="_blank" rel="noopener">ver no mapa ↗</a>`:''}</div></div></div>`};
  listView(el,{head:`<h1>Quests</h1><p class="muted">Onde fica cada NPC e, em cada etapa, quem dropa os itens e onde achar esse Pokémon. O passo a passo detalhado não está disponível nas fontes (a wiki oficial está fora do ar); aqui entra só o objetivo declarado.</p>`,
    controls:search('Nome, região ou item',take('quests')),items:()=>DB.quests,layout:'grid wide',
    match:(q,v)=>!v.q||norm(q.n+' '+q.reg+' '+q.obj).includes(v.q),
    card:q=>{const st=steps(q);return `<article class="card"><div class="spread"><h3>${esc(q.n)}</h3>${doneBox('quest:'+q.s,'Feita')}</div><div class="row"><span class="tag">${esc(q.reg)}</span><span class="tag">Level ${esc(q.lvl)}</span></div>
      ${q.npcs?.length?`<div><span class="small muted">Onde começa</span>${q.npcs.map(npcRow).join('')}</div>`:''}
      <div><span class="small muted">O que fazer</span>${st.map(x=>`<div class="qstep">${x.n?`<b class="qn">Etapa ${x.n}</b>`:''}<p class="small" style="margin:2px 0">${esc(x.txt)}</p>${x.items.map(itemRow).join('')}</div>`).join('')}</div>
      ${q.pk?.length?`<div><span class="small muted">Pokémon envolvidos</span><div class="row">${q.pk.map(p=>`<span class="qsrc">${monLink(p.full||p.n)}${locBtn(p.full||p.n)}</span>`).join('')}</div></div>`:''}
      <p class="small"><b>Recompensa:</b> ${esc(q.rec)}</p></article>`}});
};
V.tasks=async el=>{
  const [DB,GEO,LOC]=await Promise.all([get('DATABASE'),get('GEO_DB'),get('LOCATIONS')]);D.GEO=GEO;D.LOC=LOC;const T=DB.tasks;
  const npcOf=new Map(DB.npcs.map(n=>[norm(n.n),n]));
  listView(el,{head:`<h1>Tasks de Pokémon</h1><p class="muted">${T.length} tasks. Veja quem dá cada uma e marque as que já fez.</p>
    <div class="stats"><div class="stat"><b id="tdone">${T.filter(t=>done['task:'+t.s]).length}</b><span>de ${T.length} concluídas</span></div></div>`,
    controls:search('Pokémon ou NPC',take('tasks'))+sel('el','Tipo',[['','Todos'],...Object.entries(DB_EL).map(([k,v])=>[k,v])])+sel('st','Status',[['','Todas'],['0','Pendentes'],['1','Concluídas']]),
    items:()=>T,
    match:(t,v)=>(!v.q||norm(t.n+' '+t.npcs.join(' ')).includes(v.q))&&(!v.el||t.el.includes(v.el))&&(!v.st||+!!done['task:'+t.s]==v.st),
    sort:()=>(a,b)=>a.lvl-b.lvl,
    card:t=>`<article class="card${done['task:'+t.s]?' owned':''}"><button class="art" data-mon="${esc(t.n)}" style="background:none;border:0;cursor:pointer">${img(asset('pokemon',t.s),t.n)}</button><h3>${esc(t.n)}</h3>
      <div class="row">${t.el.map(e=>typeTag(DB_EL[e])).join('')}<span class="tag">Level ${t.lvl}</span></div><div class="tlocs">${t.npcs.map(n=>`<span class="mline">${pin}<span><b>NPC ${esc(n)}</b>${(x=>x?.loc?` · ${esc(x.loc)}`:'')(npcOf.get(norm(n)))}${(x=>x?.alb?.includes("/")?` · <a href="https://smartdex.wiki.br/maps/${esc(x.alb)}.png" target="_blank" rel="noopener">ver no mapa ↗</a>`:x?.loc?'':' · local não registrado')(npcOf.get(norm(n)))}</span></span>`).join('')}
      ${byName(t.n)&&hasLoc(byName(t.n))?`<a class="mline" href="#p=${encodeURIComponent(t.n)}~loc">${pin}<span>Onde achar ${esc(t.n)} →</span></a>`:`<span class="mline muted">${pin}<span>Sem local de captura registrado</span></span>`}</div>${doneBox('task:'+t.s)}</article>`});
};
V.linked=async el=>{
  const L=await get('LINK24');
  listView(el,{head:`<h1>Linked tasks</h1><p class="muted">${L.length} tasks em sequência, com recompensa da primeira vez e da repetição.</p>`,
    controls:search('Nome ou Pokémon',take('linked')),items:()=>L,layout:'list',page:50,
    match:(t,v)=>!v.q||norm(t.name+' '+t.objective+' '+t.pokemon.join(' ')).includes(v.q),
    card:t=>`<div class="li">${img(asset('pokemon',t.pokemon[0]))}<div><b>#${t.id} ${esc(t.name)}</b><div class="small">${esc(t.objective)}</div>
      <div class="small muted">1ª vez: ${esc(t.first)} · Repetição: ${esc(t.repeat)}</div></div><span></span></div>`});
};

/* ---------- Meu inventário ---------- */
const INV_KEY='sd-inv';
const invNormalize=x=>{const o={mons:[],bag:[],helds:[],seen:[],log:[],slots:150};for(const k of ['mons','bag','helds','seen','log'])if(Array.isArray(x?.[k]))o[k]=x[k].filter(i=>i&&typeof i==='object');if(+x?.slots>0)o.slots=+x.slots;return o};
let inv=invNormalize(store.get(INV_KEY,{}));
const logInv=t=>{inv.log.unshift({id:Date.now().toString(36),at:Date.now(),text:t});inv.log.length=Math.min(inv.log.length,300);store.set(INV_KEY,inv)};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const PURPOSES=['Caça / Hunt','Equipe Principal','Equipe Secundária','Tarefa / Quest','Transporte','Suporte / Farm','Tank / Defesa','Elite / Boss','Especial','Troca / Venda'];
const INV_TABS={
  mons:{label:'Pokémon',one:'Pokémon',fields:[['name','Pokémon','mon',1],['level','Nível','number',1],['loc','Local','place'],['purpose','Finalidade','purpose'],['ball','Pokébola','ball'],
    ['heldX','Held X','held'],['heldY','Held Y','held'],['boost','Nível de boost','number'],['train','Nível de treino','train'],['memory','Memória do Ditto','memory'],['nick','Apelido','text'],['notes','Anotações','textarea']]},
  bag:{label:'Itens da Mochila',one:'item',fields:[['name','Item','item',1],['qty','Quantidade','number',1],['loc','Onde está','place']]},
  helds:{label:'Helds',one:'held',fields:[['name','Held','heldany',1],['tier','Tier','number'],['on','Equipado em','text']]},
  seen:{label:'Vistos (Lista)',one:'visto',fields:[['name','Pokémon','mon',1],['loc','Onde viu','text'],['notes','Anotações','text']]},
  log:{label:'Registros'}
};
/* ícones simples para os locais que não são mochila */
const svgUri=p=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#8fd3ff" stroke-width="2">${p}</svg>`);
const PLACE_ICONS={'Inventário':svgUri('<path d="M6 8h12l-1 12H7zM9 8V6a3 3 0 0 1 6 0v2"/>'),'Depot':svgUri('<path d="M3 8l9-5 9 5v10l-9 5-9-5zM3 8l9 5 9-5M12 13v10"/>'),'Casa':svgUri('<path d="M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>')};
const placeIcon=n=>PLACE_ICONS[n]||D.CAT?.bags?.[n]||'';
const heldOf=n=>D.CAT?.helds.find(h=>h.name===n);
const heldText=n=>{const h=heldOf(n);return h?`${h.name} (slot ${h.slot}) — ${h.effect}${h.purpose&&h.purpose!==h.effect?' · '+h.purpose:''}. Por tier: ${h.tiers.map((t,i)=>'T'+(i+1)+' '+t).join(' · ')}.`:''};
const heldInfo=n=>heldOf(n)?`<span class="ib" aria-hidden="true">i</span><span>${esc(heldText(n))}${heldOf(n).note?` <em>${esc(heldOf(n).note)}.</em>`:''}</span>`:'';
const heldIcon=(n,slot)=>heldOf(n)?.image||svgUri(`<rect x="3" y="3" width="18" height="18" rx="5"/><text x="12" y="16.5" font-size="11" text-anchor="middle" fill="#8fd3ff" stroke="none" font-family="sans-serif">${slot||heldOf(n)?.slot||'?'}</text>`);
const PICK={
  mon:()=>{const mine=new Map();for(const m of inv.mons)if(!mine.has(m.name))mine.set(m.name,m);
    return [...[...mine.values()].map(m=>({v:m.name,i:sprite(m.name),s:`No seu inventário · Nv. ${m.level}${m.nick?' · '+m.nick:''}`})),
      ...D.ACTIVE.filter(r=>!mine.has(r.name)).map(r=>({v:r.name,i:sprite(r.name),s:'#'+r.id+' · '+r.types.join('/')}))]},
  place:()=>[...Object.keys(PLACE_ICONS),...Object.keys(D.CAT.bags)].map(n=>({v:n,i:placeIcon(n),s:PLACE_ICONS[n]?'':'Mochila'})),
  ball:()=>Object.entries(D.CAT.balls).map(([n,i])=>({v:n,i})),
  heldX:()=>D.CAT.helds.filter(h=>h.slot==='X').map(h=>({v:h.name,i:heldIcon(h.name,'X'),s:h.effect})),
  heldY:()=>D.CAT.helds.filter(h=>h.slot==='Y').map(h=>({v:h.name,i:heldIcon(h.name,'Y'),s:h.effect})),
  heldany:()=>D.CAT.helds.map(h=>({v:h.name,i:heldIcon(h.name),s:'Slot '+h.slot+' · '+h.effect}))
};
const pickIcon=(kind,v)=>v?({mon:()=>sprite(v),place:()=>placeIcon(v),ball:()=>D.CAT?.balls[v],heldX:()=>heldIcon(v,'X'),heldY:()=>heldIcon(v,'Y'),heldany:()=>heldIcon(v)})[kind]?.()||'':'';
const pickBtn=(kind,v)=>v?`${pickIcon(kind,v)?`<img src="${esc(pickIcon(kind,v))}" alt="">`:''}<span>${esc(v)}</span>`:'<span class="muted">Escolher…</span>';
const picker=(kind,name,v,id)=>`<div class="pick" data-pick="${kind}"><input type="hidden" name="${name}" value="${esc(v||'')}"><button type="button" class="pickbtn" id="${id}">${pickBtn(kind,v)}</button>
  <div class="pickpop" hidden><input type="search" placeholder="Buscar…" aria-label="Buscar opção"><div class="pickopts" role="listbox"></div>${kind!=='mon'?'<button type="button" class="linkbtn" data-pickclear>Nenhum</button>':''}</div></div>`;
function paintPick(p,q=''){const kind=p.dataset.pick,qq=norm(q),foe=p.dataset.foe,mem=p.dataset.mem!=null?dittoMem():[];
  let all=PICK[kind]();
  if(foe){const has=new Set(inv.mons.map(m=>m.name));
    all=all.map(o=>({o,m:matchup(o.v,foe)})).sort((x,y)=>(mem.includes(y.o.v)-mem.includes(x.o.v))||((x.m?.rank??9)-(y.m?.rank??9))||(has.has(y.o.v)-has.has(x.o.v))||((y.m?.off??0)-(x.m?.off??0))||((x.m?.def??9)-(y.m?.def??9)))
      .map(({o,m})=>({...o,s:[mem.includes(o.v)?'Na memória do seu Ditto':'',m?`${m.txt} · causa ${xfmt(m.off)}, recebe ${xfmt(m.def)}`:'',has.has(o.v)?'No seu inventário':''].filter(Boolean).join(' · ')||o.s}))}
  const a=all.filter(o=>!qq||norm(o.v+' '+(o.s||'')).includes(qq)).slice(0,80);
  p.querySelector('.pickopts').innerHTML=a.map(o=>`<button type="button" role="option" data-pv="${esc(o.v)}">${o.i?`<img loading="lazy" src="${esc(o.i)}" alt="">`:'<span></span>'}<span>${esc(o.v)}${o.s?`<small>${esc(o.s)}</small>`:''}</span></button>`).join('')||'<p class="muted small">Nada encontrado.</p>'}
let invTab='mons',lastDel=null;
const ico={edit:'<path d="M4 20h4L19 9l-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="2.2"/>',del:'<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2.2"/>',look:'<circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="m16 16 5 5" stroke="currentColor" stroke-width="2.4"/>'};
const svg=k=>`<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">${ico[k]}</svg>`;
const actBtn=(act,id,k,label,cls='')=>`<button class="${cls}" data-act="${act}" data-id="${esc(id)}" title="${label}">${svg(k)}<span class="sr">${label}</span></button>`;
const gi=(src,t)=>src?`<img class="ico sm" src="${esc(src)}" alt="" title="${esc(heldText(t)||t)}">`:'';
function invGear(x){if(!D.CAT)return '';const c=[];
  if(x.ball)c.push(`<span class="gear">${gi(D.CAT.balls[x.ball],x.ball)}${esc(x.ball)}</span>`);
  for(const s of ['X','Y'])if(x['held'+s])c.push(`<span class="gear">${gi(heldIcon(x['held'+s],s),x['held'+s])}${esc(x['held'+s])}${x['held'+s+'t']?' T'+esc(x['held'+s+'t']):''}</span>`);
  if(x.boost!==''&&x.boost!=null)c.push(`<span class="gear">Boost +${esc(x.boost)}</span>`);
  const m=Array.isArray(x.memory)?x.memory:[];
  const tr=x.train!==''&&x.train!=null?`<div class="trainc"><b>Treinamento: ${esc(x.train)}</b>${(x.trainStats||[]).map(t=>`<div class="tline"><span>${esc(t.s)}</span><span class="muted">${esc(t.lv)}${t.pct!==''?` (${esc(t.pct)}%)`:''}</span></div><div class="tbar"><i style="width:${+t.pct||0}%"></i></div>`).join('')}</div>`:'';
  return (c.length?`<div class="gears">${c.join('')}</div>`:'')+tr+(m.length?`<div class="small"><span class="muted">Memória:</span><div class="row memrow">${m.map(n=>`<button class="mm" data-mon="${esc(n)}" title="${esc(n)}">${img(sprite(n),n)}</button>`).join('')}</div></div>`:'')}
function invCard(x){
  const r=byName(x.name)||{id:0,types:[],shiny:/^Shiny /.test(x.name)},c=D.TYPE_META?.[r.types[0]]?.[0]||'#27a9f3';
  return `<article class="card mon${r.shiny?' shiny':''}" style="--c:${c}">
  <div class="mtop"><span class="mnum">#${String(r.id).padStart(3,'0')}</span>${r.shiny?'<span class="spark" title="Shiny">✦</span>':''}
    <label class="mfav" title="Favorito"><input type="checkbox" class="sr" data-invfav="${esc(x.id)}"${x.fav?' checked':''}><span aria-hidden="true">★</span><span class="sr">Favorito</span></label></div>
  <button class="mart" data-mon="${esc(x.name)}" aria-label="Ver ficha de ${esc(x.name)}">${img(sprite(x.name),x.name)}</button>
  <div class="mlv"><span>Lv. ${esc(x.level)}</span><div class="mtypes">${r.types.map(typePill).join('')}</div></div>
  <h3>${esc(x.nick||x.name)}${x.nick?` <small class="muted">${esc(x.name)}</small>`:''}</h3>
  <p class="mline">${x.loc&&placeIcon(x.loc)?`<img class="ico sm" src="${esc(placeIcon(x.loc))}" alt="">`:pin}${esc(x.loc||'Sem local')}</p>
  <p class="mline"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>${esc(x.purpose||'Sem finalidade')}</p>
  ${invGear(x)}${x.notes?`<p class="mline small muted" style="display:block">${esc(x.notes)}</p>`:''}
  <div class="macts"><button data-mon="${esc(x.name)}" title="Ver ficha">${svg('look')}<span class="sr">Ver ficha</span></button>${actBtn('edit',x.id,'edit','Editar')}${actBtn('del',x.id,'del','Excluir','danger')}</div></article>`;
}
function rowCard(x,tab,icon){
  const sub={bag:`Quantidade: <b>${esc(x.qty)}</b>${x.loc?` · ${placeIcon(x.loc)?`<img class="ico sm" src="${esc(placeIcon(x.loc))}" alt="">`:''}${esc(x.loc)}`:''}`,helds:`${heldOf(x.name)?'Slot '+heldOf(x.name).slot+' · '+esc(heldOf(x.name).effect)+' · ':''}${x.tier?'Tier '+esc(x.tier):''}${x.on?' · equipado em '+esc(x.on):''}`,seen:`${esc(x.loc||'')}${x.notes?' · '+esc(x.notes):''}`}[tab];
  return `<div class="li">${icon||'<span></span>'}<div><b>${esc(x.name)}</b><div class="small muted">${sub}</div></div><div class="row">${actBtn('edit',x.id,'edit','Editar','icon-btn')}${actBtn('del',x.id,'del','Excluir','icon-btn danger')}</div></div>`;
}
/* treinos vistos no jogo; outros nomes o usuário digita */
const TRAIN_STATS=['Atacar','Defesa','HP'];
const trainRow=t=>`<div class="trow"><input type="text" list="dl-train" data-tr="s" value="${esc(t.s||'')}" placeholder="Atributo" aria-label="Atributo do treino">
  <input type="number" data-tr="lv" min="0" step="1" value="${esc(t.lv??'')}" placeholder="Level" aria-label="Level do atributo">
  <input type="number" data-tr="pct" min="0" max="100" step="1" value="${esc(t.pct??'')}" placeholder="%" aria-label="Porcentagem do atributo">
  <button type="button" class="icon-btn danger" data-trdel title="Remover">✕</button></div>`;
/* colar uma lista de nomes (um por linha, "Nome, nível" opcional) e adicionar tudo de uma vez */
function parseBulk(t){return t.split(/\n|;/).map(l=>l.trim()).filter(Boolean).map(l=>{const m=/^(.*?)(?:[,\t]\s*(?:nv\.?|lv\.?|nível|level)?\s*(\d+))?$/i.exec(l);
  const nm=m[1].replace(/^\d+\s*[x×]\s*/i,'').trim(),r=byName(nm)||byName(nm.replace(/^shiny\s+/i,'Shiny '));return {raw:l,r,level:m[2]?+m[2]:r?.level??''}})}
async function bulkForm(done){
  D.CAT=await get('CATALOG');
  $('#dlgBody').innerHTML=`<h2>Adicionar vários Pokémon</h2><p class="small muted">Um Pokémon por linha. Pode pôr o nível depois de uma vírgula (ex.: <code>Shiny Gengar, 320</code>). Sem nível, uso o da Pokédex.</p>
    <form id="bulkF" class="invform" novalidate><label>Lista<textarea id="bulkT" rows="8" placeholder="Ditto&#10;Shiny Gyarados, 300&#10;Gengar"></textarea></label>
    <div class="flabel"><span>Onde estão (opcional)</span>${picker('place','loc','','bulk-loc')}</div>
    <div id="bulkP" class="small"></div><div class="row"><button class="btn" type="submit">Adicionar</button><button class="btn ghost" type="button" data-close>Cancelar</button></div></form>`;
  const f=$('#bulkF'),prev=()=>{const a=parseBulk($('#bulkT').value),ok=a.filter(x=>x.r),bad=a.filter(x=>!x.r);
    $('#bulkP').innerHTML=a.length?`<div class="row">${ok.map(x=>`<span class="tag mlink"><img src="${esc(sprite(x.r.name))}" alt="">${esc(x.r.name)} · Nv. ${esc(x.level)}</span>`).join('')}</div>
      ${bad.length?`<p style="color:var(--bad)">Não reconheci: ${bad.map(x=>esc(x.raw)).join(', ')}. Corrija o nome para entrar.</p>`:''}`:''};
  f.addEventListener('input',e=>{const p=e.target.closest('.pickpop');if(p)paintPick(p.parentElement,e.target.value);else prev()});
  f.addEventListener('click',e=>{if(e.target.closest('[data-close]')){$('#dlg').close();return}
    const b=e.target.closest('.pickbtn');if(b){const pop=b.parentElement.querySelector('.pickpop');pop.hidden=!pop.hidden;if(!pop.hidden)paintPick(b.parentElement);return}
    const o=e.target.closest('[data-pv],[data-pickclear]');if(o){const pk=o.closest('.pick'),v=o.dataset.pv||'';pk.querySelector('input[type=hidden]').value=v;pk.querySelector('.pickbtn').innerHTML=pickBtn('place',v);pk.querySelector('.pickpop').hidden=true}});
  f.onsubmit=e=>{e.preventDefault();const ok=parseBulk($('#bulkT').value).filter(x=>x.r);if(!ok.length){$('#bulkP').innerHTML='<p style="color:var(--bad)">Nenhum Pokémon reconhecido.</p>';return}
    const loc=f.querySelector('[name=loc]').value;
    for(const x of ok){inv.mons.push({id:uid(),at:Date.now(),name:x.r.name,level:x.level===""?"":+x.level,loc,purpose:'',nick:'',notes:''});if(!owned(x.r))coll[xid(x.r)]=true}
    store.set(STORE,coll);logInv(`Adicionou ${ok.length} Pokémon pela lista`);store.set(INV_KEY,inv);$('#dlg').close();flash(`${ok.length} Pokémon adicionados.`);done?.()};
  $('#dlg').showModal();$('#bulkT').focus();
}
async function invForm(tab,item,done,preset={}){
  const T=INV_TABS[tab],L=inv[tab],[DB,CAT]=await Promise.all([get('DATABASE'),get('CATALOG')]);D.CAT=CAT;
  const val=k=>item?.[k]??preset[k]??(k==='qty'?1:'');
  const f=(k,label,type,req)=>{const v=val(k),id='inv-'+k,r=req?' required':'';
    if(type==='textarea')return `<label>${label}<textarea id="${id}" name="${k}" rows="3">${esc(v)}</textarea></label>`;
    if(type==='number')return `<label>${label}<input id="${id}" name="${k}" type="number" min="0" step="1" value="${esc(v)}"${r}>${k==='level'&&tab==='mons'?'<small id="lvhint" class="muted"></small>':''}</label>`;
    if(type==='mon'||type==='place'||type==='ball'||type==='heldany')return `<div class="flabel"><span>${label}</span>${picker(type,k,v,id)}${type==='heldany'?`<div class="heldinfo" data-hi="name">${heldInfo(v)}</div>`:''}</div>`;
    if(type==='held'){const t=val(k+'t'),h=heldOf(v);return `<div class="flabel"><span>${label}</span><div class="row" style="flex-wrap:nowrap">${picker(k,k,v,id)}
      <select name="${k}t" id="${id}t" aria-label="Tier do ${label}" style="width:auto">${[1,2,3,4,5,6,7].map(n=>`<option value="${n}"${+t===n?' selected':''}>T${n}${h?.tiers[n-1]?' · '+esc(h.tiers[n-1]):''}</option>`).join('')}</select></div><div class="heldinfo" data-hi="${k}">${heldInfo(v)}</div></div>`}
    if(type==='train'){const on=v!==''&&v!=null,rows=Array.isArray(item?.trainStats)?item.trainStats:[];
      return `<div class="flabel full trainf"><span>${label}</span><div class="row" style="flex-wrap:nowrap"><label class="check"><input type="checkbox" name="hasTrain" id="${id}c"${on?' checked':''}> Tem treino</label>
      <input type="number" name="train" id="${id}" min="0" step="1" value="${esc(v)}" placeholder="Treinamento (nível)"${on?'':' disabled'} style="max-width:200px"></div>
      <div class="trainbox"${on?'':' hidden'}><div class="trows">${(rows.length?rows:TRAIN_STATS.slice(0,3).map(s=>({s}))).map(trainRow).join('')}</div>
      <button type="button" class="linkbtn" data-trainadd>+ Adicionar outro treino</button>
      <datalist id="dl-train">${[...new Set([...TRAIN_STATS,...inv.mons.flatMap(m=>(m.trainStats||[]).map(t=>t.s))])].map(t=>`<option value="${esc(t)}">`).join('')}</datalist></div></div>`}
    if(type==='memory'){const l=Array.isArray(v)?v:[];return `<div class="flabel memf" ${/ditto/i.test(val('name'))?'':'hidden'}><span>${label}</span><input type="hidden" name="memory" value="${esc(JSON.stringify(l))}">
      <div class="row memchips">${l.map(n=>`<button type="button" class="tag" data-memdel="${esc(n)}">${esc(n)} ✕</button>`).join('')}</div>${picker('mon','_memadd','', 'inv-memadd').replace('Escolher…','Adicionar Pokémon à memória…')}</div>`}
    const dl={item:'dl-item',purpose:'dl-purpose'}[type];
    return `<label>${label}<input id="${id}" name="${k}" type="text" value="${esc(v)}"${dl?` list="${dl}"`:''}${r} autocomplete="off"></label>`};
  $('#dlgBody').innerHTML=`<h2>${item?'Editar':'Adicionar'} ${T.one}</h2><form id="invForm" class="invform${tab==='mons'?' two':''}" novalidate>${T.fields.map(x=>f(...x)).join('')}
    <p id="ferr" class="small full" style="color:var(--bad)" role="alert"></p><div class="row full"><button class="btn" type="submit">Salvar</button><button class="btn ghost" type="button" data-close>Cancelar</button></div></form>
    <datalist id="dl-item">${DB.itens.map(i=>`<option value="${esc(i.name)}">`).join('')}</datalist>
    <datalist id="dl-purpose">${PURPOSES.map(p=>`<option value="${esc(p)}">`).join('')}</datalist>`;
  const form=$('#invForm');
  form.querySelector('[data-close]').onclick=()=>$('#dlg').close();
  const mem=form.querySelector('[name=memory]'),memList=()=>JSON.parse(mem?.value||'[]');
  const paintMem=l=>{mem.value=JSON.stringify(l);form.querySelector('.memchips').innerHTML=l.map(n=>`<button type="button" class="tag" data-memdel="${esc(n)}">${esc(n)} ✕</button>`).join('')};
  form.addEventListener('click',e=>{
    const b=e.target.closest('.pickbtn');if(b){const p=b.parentElement,pop=p.querySelector('.pickpop');form.querySelectorAll('.pickpop').forEach(x=>{if(x!==pop)x.hidden=true});pop.hidden=!pop.hidden;if(!pop.hidden){paintPick(p);pop.querySelector('input').value='';pop.querySelector('input').focus()}return}
    const o=e.target.closest('[data-pv],[data-pickclear]');if(o){const p=o.closest('.pick'),v=o.dataset.pv||'',inp=p.querySelector('input[type=hidden]');p.querySelector('.pickpop').hidden=true;
      if(inp.name==='_memadd'){if(v&&!memList().includes(v))paintMem([...memList(),v]);return}
      inp.value=v;p.querySelector('.pickbtn').innerHTML=pickBtn(p.dataset.pick,v);
      if(/^held[XY]$/.test(inp.name)){const h=heldOf(v);form.querySelectorAll(`[name=${inp.name}t] option`).forEach((o,i)=>o.textContent='T'+(i+1)+(h?.tiers[i]?' · '+h.tiers[i]:''))}
      if(inp.name==='name'&&tab==='mons'){const m=form.querySelector('.memf');if(m)m.hidden=!/ditto/i.test(v);
        const lv=form.querySelector('#inv-level'),r=byName(v);if(r&&r.level!=null&&(!lv.value||lv.dataset.auto)){lv.value=r.level;lv.dataset.auto=1;$('#lvhint').textContent='Preenchido com o nível da Pokédex. Pode editar se não bater.'}}
      if(/^held[XY]$/.test(inp.name)||inp.name==='name'&&tab==='helds'){const hi=form.querySelector(`[data-hi="${inp.name}"]`);if(hi)hi.innerHTML=heldInfo(v)}return}
    if(e.target.closest('[data-trainadd]')){form.querySelector('.trows').insertAdjacentHTML('beforeend',trainRow({}));form.querySelector('.trow:last-child input').focus();return}
    const td=e.target.closest('[data-trdel]');if(td){td.closest('.trow').remove();return}
    const md=e.target.closest('[data-memdel]');if(md){paintMem(memList().filter(n=>n!==md.dataset.memdel));return}
    if(!e.target.closest('.pick'))form.querySelectorAll('.pickpop').forEach(x=>x.hidden=true);
  });
  form.addEventListener('input',e=>{const p=e.target.closest('.pickpop');if(p)paintPick(p.parentElement,e.target.value);if(e.target.id==='inv-level'){delete e.target.dataset.auto;$('#lvhint').textContent=''}});
  form.addEventListener('change',e=>{if(e.target.name==='hasTrain'){const t=form.querySelector('[name=train]');t.disabled=!e.target.checked;form.querySelector('.trainbox').hidden=!e.target.checked;if(e.target.checked)t.focus()}
    if(e.target.name==='heldXt'||e.target.name==='heldYt')return});
  form.onsubmit=e=>{e.preventDefault();const fd=new FormData(form),d={};for(const [k,v] of fd)if(k!=='_memadd'&&k!=='hasTrain')d[k]=String(v).trim();delete d[''];
    const err=m=>{$('#ferr').textContent=m};
    for(const [k,label,type,req] of T.fields){if(req&&!d[k])return err(`Preencha "${label}".`);if(type==='number'&&d[k]!==''&&d[k]!=null&&!(+d[k]>=0))return err(`"${label}" precisa ser um número.`);if(type==='number')d[k]=d[k]===''||d[k]==null?'':+d[k]}
    if(tab==='mons'){d.train=fd.get('hasTrain')&&d.train!==''&&d.train!=null?+d.train:'';if(d.train!==''&&!(d.train>=0))return err('Nível de treino precisa ser um número.');
      d.trainStats=[];if(d.train!==''){for(const r of form.querySelectorAll('.trow')){const g=k=>r.querySelector(`[data-tr=${k}]`).value.trim(),st=g('s'),lv=g('lv'),pct=g('pct');
        if(!st&&!lv&&!pct)continue;if(!st)return err('Dê um nome a cada treino (ex.: Atacar).');
        if(lv!==''&&!(+lv>=0))return err(`Level do treino "${st}" precisa ser um número.`);if(pct!==''&&!(+pct>=0&&+pct<=100))return err(`A % do treino "${st}" vai de 0 a 100.`);
        d.trainStats.push({s:st,lv:lv===''?'':+lv,pct:pct===''?'':+pct})}}
      try{d.memory=/ditto/i.test(d.name)?JSON.parse(d.memory||'[]'):[]}catch{d.memory=[]}
      if(!d.heldX)delete d.heldXt;if(!d.heldY)delete d.heldYt}
    if(T.fields.some(x=>x[2]==='mon')){const r=byName(d.name);if(!r)return err('Escolha um Pokémon da lista.');d.name=r.name}
    if(item){Object.assign(item,d);logInv(`Editou ${T.one}: ${d.name}`)}
    else{L.push({id:uid(),at:Date.now(),...d});logInv(`Adicionou ${T.one}: ${d.name}`)}
    if(tab==='mons'){const r=byName(d.name);if(r&&!owned(r)){coll[xid(r)]=true;store.set(STORE,coll)}} // quem está no inventário conta como possuído
    store.set(INV_KEY,inv);$('#dlg').close();done?.()};
  $('#dlg').showModal();
}
V.inventario=async el=>{
  const [DB,CAT]=await Promise.all([get('DATABASE'),get('CATALOG')]);D.CAT=CAT;
  const itemSlug=new Map(DB.itens.filter(i=>i.icone).map(i=>[norm(i.name),i.slug]));
  const M=inv.mons,count=f=>M.filter(x=>f(byName(x.name)||{shiny:/^Shiny /.test(x.name)})).length;
  el.innerHTML=`<section class="dexhead"><div class="row" style="flex-wrap:nowrap;gap:14px"><span class="bagico" aria-hidden="true"></span><div><h1>Meu Inventário</h1><p class="muted">Gerencie seus Pokémon capturados, vistos, anotações e finalidades.</p></div></div>
    <div class="dexstats"><div><span>Total</span><b>${M.length}</b></div><div><span>Normal</span><b>${count(r=>!r.shiny)}</b></div><div><span>Shiny</span><b class="gold">${count(r=>r.shiny)}</b></div>
    <div><span>Slots</span><b class="blue${M.length>inv.slots?' over':''}">${M.length} / <input id="slots" type="number" min="1" value="${inv.slots}" aria-label="Total de slots" class="slotin"></b></div></div></section>
    <div class="invtabs" role="tablist">${Object.entries(INV_TABS).map(([k,t])=>`<button role="tab" data-tab="${k}" aria-selected="${invTab===k}">${t.label}${k!=='log'?` (${inv[k].length})`:''}</button>`).join('')}</div>
    <div id="toast" class="toast" role="status" hidden></div><div id="tab"></div>`;
  const tabEl=el.querySelector('#tab'),T=INV_TABS[invTab],L=inv[invTab];
  const addBtn=invTab==='log'?`<button class="btn ghost" data-act="clearlog">Limpar registros</button>`:`<button class="btn" data-act="add">+ Adicionar ${T.one}</button>`;
  if(invTab==='mons')listView(tabEl,{head:`<div class="spread" style="margin-top:14px">${addBtn}<button class="btn ghost" data-act="bulk">+ Adicionar vários (lista)</button></div>`,
    controls:search('Buscar Pokémon…')+sel('ord','Ordenar',[['lvd','Nível (↓)'],['lva','Nível (↑)'],['new','Mais recentes'],['name','Nome'],['id','Número']])
      +sel('gen','Geração',[['','Todas'],...Object.entries(REGIONS).map(([g,n])=>[g,`Gen ${g} · ${n}`])])+sel('type','Tipo',[['','Todos os tipos'],...TYPES])
      +sel('purpose','Finalidade',[['','Todas'],...new Set([...PURPOSES,...M.map(x=>x.purpose).filter(Boolean)])])+sel('fav','Mostrar',[['','Todos'],['1','Só favoritos']]),
    items:()=>M,layout:'grid mons',
    match:(x,v)=>{const r=byName(x.name)||{types:[]};return (!v.q||norm(x.name+' '+(x.nick||'')+' '+(x.notes||'')).includes(v.q))&&(!v.gen||r.gen==v.gen)&&(!v.type||r.types.includes(v.type))&&(!v.purpose||x.purpose===v.purpose)&&(!v.fav||x.fav)},
    sort:v=>({lvd:(a,b)=>b.level-a.level,lva:(a,b)=>a.level-b.level,new:(a,b)=>b.at-a.at,name:(a,b)=>a.name.localeCompare(b.name),id:(a,b)=>(byName(a.name)?.id||0)-(byName(b.name)?.id||0)})[v.ord],
    card:invCard});
  else if(invTab==='log')tabEl.innerHTML=`<div class="spread" style="margin:14px 0">${addBtn}</div><div class="list">${L.map(l=>`<div class="li" style="grid-template-columns:auto minmax(0,1fr)"><span class="small muted">${new Date(l.at).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}</span><span>${esc(l.text)}</span></div>`).join('')||'<p class="empty">Nenhum registro ainda. Tudo que você adicionar, editar ou excluir aparece aqui.</p>'}</div>`;
  else listView(tabEl,{head:`<div class="spread" style="margin-top:14px">${addBtn}</div>`,controls:search('Buscar…'),items:()=>L,layout:'list',
    match:(x,v)=>!v.q||norm(Object.values(x).join(' ')).includes(v.q),sort:()=>(a,b)=>a.name.localeCompare(b.name),
    card:x=>rowCard(x,invTab,invTab==='helds'?`<img class="ico" src="${esc(heldIcon(x.name))}" alt="">`:invTab==='seen'?img(sprite(x.name)):invTab==='bag'&&itemSlug.has(norm(x.name))?img(asset('item',itemSlug.get(norm(x.name)))):'')});
  if(!L.length&&invTab!=='log')tabEl.querySelector('#out').innerHTML=`<p class="empty">Nada aqui ainda. Use “Adicionar ${T.one}” para começar.</p>`;

  const toast=(t,undo)=>{const b=el.querySelector('#toast');b.innerHTML=esc(t)+(undo?' <button class="btn ghost" data-act="undo">Desfazer</button>':'');b.hidden=false;clearTimeout(b._t);b._t=setTimeout(()=>b.hidden=true,8000)};
  const openForm=item=>invForm(invTab,item,()=>V.inventario(el));
  el.onclick=e=>{
    const t=e.target.closest('[data-tab]');if(t){invTab=t.dataset.tab;V.inventario(el);return}
    const a=e.target.closest('[data-act]');if(!a)return;const act=a.dataset.act,item=L.find(x=>x.id===a.dataset.id);
    if(act==='add')openForm(null);
    if(act==='bulk')bulkForm(()=>V.inventario(el));
    else if(act==='edit'&&item)openForm(item);
    else if(act==='del'&&item){const i=L.indexOf(item);L.splice(i,1);lastDel={tab:invTab,item,i};logInv(`Excluiu ${T.one}: ${item.name}`);V.inventario(el).then(()=>toast(`${item.name} excluído.`,true))}
    else if(act==='undo'&&lastDel){inv[lastDel.tab].splice(lastDel.i,0,lastDel.item);logInv(`Restaurou: ${lastDel.item.name}`);lastDel=null;V.inventario(el)}
    else if(act==='clearlog'){inv.log=[];store.set(INV_KEY,inv);V.inventario(el)}
  };
  el.onchange=e=>{
    const id=e.target.dataset.invfav;if(id!=null){const x=inv.mons.find(m=>m.id===id);if(x){x.fav=e.target.checked;store.set(INV_KEY,inv)}}
    if(e.target.id==='slots'&&+e.target.value>0){inv.slots=+e.target.value;store.set(INV_KEY,inv);V.inventario(el)}
  };
};

/* ---------- Minha jornada ---------- */
const PASSO_CATS={mon:['🐾','Caçar Pokémon','pokemon','Caçar '],item:['🎒','Coletar item','drops','Coletar '],hunt:['🗺️','Ir a uma hunt','hunts','Ir à '],npc:['🏙️','Visitar cidade / NPC','npcs','Visitar ']};
V.passos=async el=>{
  const [GEO,DB,CH]=await Promise.all([get('GEO_DB'),get('DATABASE'),get('DROP_CHANCE')]);
  const itemSlug=new Map(DB.itens.filter(i=>i.icone).map(i=>[norm(i.name),i.slug]));
  const huntMob=new Map(Object.values(GEO).flatMap(v=>(v.hunts||[]).map(h=>[h.name,h.mobs?.[0]])));
  const CIDADES=[...new Set(DB.npcs.map(n=>n.city).filter(Boolean))];
  // cada opção: [nome, url da imagem ou '']
  const OPT={mon:D.ACTIVE.map(r=>[r.name,sprite(r.name)]),
    item:[...new Map([...DB.itens.map(i=>i.name),...CH.I].map(n=>[norm(n),n])).values()].map(n=>[n,itemSlug.has(norm(n))?asset('item',itemSlug.get(norm(n))):'']),
    hunt:[...huntMob].map(([n,m])=>[n,m?sprite(m):'']),
    npc:[...DB.npcs.map(n=>[n.n,n.img?asset('npc',n.s):'']),...CIDADES.map(c=>[c,''])]};
  const find=(c,ref)=>OPT[c]?.find(o=>norm(o[0])===norm(ref));
  let L=store.get('sd-passos',[]),cat='mon',hi=-1,shown=[];const QTY=['mon','item'];
  const save=()=>{store.set('sd-passos',L);draw()};
  const pic=(c,ref)=>{const o=c&&find(c,ref);return o&&o[1]?`<img src="${esc(o[1])}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'pico',textContent:'${c?PASSO_CATS[c][0]:'✏️'}'}))">`:`<span class="pico" aria-hidden="true">${c?PASSO_CATS[c][0]:'✏️'}</span>`};
  const link=p=>{const c=PASSO_CATS[p.cat];if(!c||!find(p.cat,p.ref))return '';
    return p.cat==='mon'?`<button class="linkbtn small" data-mon="${esc(p.ref)}">ver ficha</button>`:`<button class="linkbtn small" data-go="${c[2]}|${esc(p.ref)}">ver em ${c[2]==='drops'?'Drops':c[2]==='hunts'?'Hunts':'NPCs'}</button>`};
  const row=p=>`<li class="passo${p.done?' ok':''}"><label><input type="checkbox" data-tg="${p.id}"${p.done?' checked':''}>${pic(p.cat,p.ref)}<span class="ptx"><b>${esc(p.text)}</b><small>${p.cat?PASSO_CATS[p.cat][1]:'Tarefa livre'}</small></span></label><div class="pact">${link(p)}<button class="linkbtn small" data-del="${p.id}" aria-label="Apagar ${esc(p.text)}">✕</button></div></li>`;
  function draw(){
    const todo=L.filter(p=>!p.done),ok=L.filter(p=>p.done);
    $('#plist').innerHTML=(todo.length?`<h2>A fazer (${todo.length})</h2><ul class="passos">${todo.map(row).join('')}</ul>`:'<p class="empty">Nada pendente. Adicione o próximo passo acima.</p>')+
      (ok.length?`<h2>Feitos (${ok.length})</h2><ul class="passos">${ok.map(row).join('')}</ul><button class="btn ghost" id="pclear">Limpar feitos</button>`:'');
  }
  const add=(c,t)=>{t=t.trim();if(!t)return;const o=c&&find(c,t),ref=o?o[0]:t,q=QTY.includes(c)?Math.floor(+$('#pqty').value)||0:0;
    L.push({id:uid(),at:Date.now(),cat:o?c:(c||''),ref,qty:q||undefined,text:c?PASSO_CATS[c][3]+(q>0?q.toLocaleString('pt-BR')+' ':'')+ref:ref,done:false});$('#ptxt').value='';$('#pqty').value='';close();save();$('#ptxt').focus()};
  const close=()=>{$('#popts').hidden=true;$('#ptxt').setAttribute('aria-expanded','false');hi=-1};
  const open=()=>{const q=norm($('#ptxt').value),src=cat?OPT[cat].map(o=>[cat,...o]):Object.keys(OPT).flatMap(c=>OPT[c].map(o=>[c,...o]));
    shown=(q?src.filter(o=>norm(o[1]).includes(q)).sort((x,y)=>norm(x[1]).indexOf(q)-norm(y[1]).indexOf(q)):src).slice(0,40);hi=-1;
    $('#popts').innerHTML=shown.length?shown.map((o,i)=>`<li role="option" id="po${i}" data-i="${i}">${pic(o[0],o[1])}<span>${esc(o[1])}${cat?'':`<small>${PASSO_CATS[o[0]][1]}</small>`}</span></li>`).join(''):`<li class="pnone">Nenhum na lista. Aperte Adicionar para salvar como você escreveu.</li>`;
    $('#popts').hidden=false;$('#ptxt').setAttribute('aria-expanded','true')};
  const mark=()=>{$('#popts').querySelectorAll('[role=option]').forEach((li,i)=>li.setAttribute('aria-selected',i===hi));const c=$('#po'+hi);c?.scrollIntoView({block:'nearest'});$('#ptxt').setAttribute('aria-activedescendant',c?c.id:'')};
  const paint=()=>{const qy=$('#pqty');qy.disabled=!QTY.includes(cat);qy.placeholder=qy.disabled?'—':'Ex: 50';if(qy.disabled)qy.value='';$('#ptxt').placeholder=cat?({mon:'Busque o Pokémon ou escreva (ex: Shiny Gengar)',item:'Busque o item ou escreva',hunt:'Busque a hunt ou escreva',npc:'Busque o NPC ou a cidade'})[cat]:'Escreva qualquer coisa ou busque na lista toda';
    $('#pcat').value=cat};
  el.innerHTML=`<h1>Próximos passos</h1><p class="muted">Sua lista do que fazer no jogo. Escolha o tipo, busque na lista (com a fotinho) ou escreva o que quiser. Fica salvo neste navegador.</p>
    <form id="pform" class="card pform" autocomplete="off">
      <div class="pf"><label class="small muted" for="pcat">Tipo</label>
      <select id="pcat">${Object.entries(PASSO_CATS).map(([k,[i,n]])=>`<option value="${k}">${i} ${n}</option>`).join('')}<option value="">✏️ Livre (busca em tudo)</option></select></div>
      <div class="pf"><label class="small muted" for="ptxt">O quê?</label>
      <div class="pcombo"><input id="ptxt" type="text" role="combobox" aria-autocomplete="list" aria-controls="popts" aria-expanded="false"><ul id="popts" role="listbox" hidden></ul></div></div>
      <div class="pf"><label class="small muted" for="pqty">Quantidade</label>
      <input id="pqty" type="number" min="1" step="1" inputmode="numeric"></div>
      <button class="btn">Adicionar</button></form>
    <div id="plist"></div>`;
  paint();draw();
  const T=$('#ptxt');
  $('#pcat').onchange=e=>{cat=e.target.value;paint();T.focus();open()};
  T.onfocus=open;T.oninput=open;
  T.onblur=()=>setTimeout(close,150);
  T.onkeydown=e=>{const n=shown.length;
    if(e.key==='ArrowDown'){e.preventDefault();if($('#popts').hidden)open();hi=Math.min(hi+1,n-1);mark()}
    else if(e.key==='ArrowUp'){e.preventDefault();hi=Math.max(hi-1,-1);mark()}
    else if(e.key==='Escape')close();
    else if(e.key==='Enter'&&hi>=0&&!$('#popts').hidden){e.preventDefault();const o=shown[hi];add(o[0],o[1])}};
  $('#popts').onmousedown=e=>e.preventDefault();
  $('#popts').onclick=e=>{const li=e.target.closest('[data-i]');if(li){const o=shown[+li.dataset.i];add(o[0],o[1])}};
  el.onclick=e=>{const d=e.target.closest('[data-del]');if(d){const i=L.findIndex(p=>p.id===d.dataset.del),x=L[i];L.splice(i,1);save();flashAct('Passo apagado.','Desfazer',()=>{L.splice(i,0,x);save()});return}
    if(e.target.id==='pclear'){L=L.filter(p=>!p.done);save()}};
  el.onchange=e=>{const t=e.target.dataset.tg;if(t){const p=L.find(x=>x.id===t);p.done=e.target.checked;save()}};
  $('#pform').onsubmit=e=>{e.preventDefault();add(cat,T.value)};
};
V.colecao=el=>{
  const A=D.ACTIVE,o=A.filter(owned);
  const gens=Object.entries(REGIONS).map(([g,n])=>{const a=A.filter(r=>r.gen==g);return [n,a.filter(owned).length,a.length]});
  const semInv=o.filter(r=>!inv.mons.some(m=>m.name===r.name));
  el.innerHTML=`<h1>Minha coleção</h1><p class="muted">Aqui você vê o progresso da sua Pokédex: quantos Pokémon já marcou como <b>Possuo</b>, por região, e o backup das suas marcações.
    O <b>Meu Inventário</b> é o detalhe de cada Pokémon que você tem (nível, local, held, ball, treino). Os dois andam juntos: o que você adiciona no inventário já fica marcado como possuído.</p>
    ${semInv.length?`<div class="card linkbox"><span><b>${semInv.length}</b> Pokémon marcados como possuídos ainda não estão no Meu Inventário.</span><button class="btn" id="addAll">Adicionar todos com o nível da Pokédex</button></div>`:''}
    <div class="stats"><div class="stat"><b>${o.length}</b><span>possuídos</span></div><div class="stat"><b>${A.length-o.length}</b><span>faltando</span></div><div class="stat"><b>${o.filter(r=>r.shiny).length}</b><span>shinies</span></div></div>
    <h2>Por região</h2><div class="bars">${gens.map(([n,a,t])=>`<div class="b"><b>${n}</b><span style="width:${(a/t*100).toFixed(1)}%;min-width:4px"></span><span>${a}/${t}</span></div>`).join('')}</div>
    <h2 style="margin-top:24px">Backup</h2><p class="muted small">As marcações e o Meu Inventário ficam salvos só neste navegador. Copie o código para guardar ou levar para outro aparelho.</p>
    <div class="row"><button class="btn" id="cp">Copiar backup</button><button class="btn ghost" id="imp">Importar backup</button><span id="msg" class="small muted" role="status"></span></div>
    <textarea id="bk" rows="4" style="width:100%;margin-top:10px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:10px;font-size:16px" placeholder="Cole aqui um backup para importar"></textarea>
    <h2 style="margin-top:24px">Possuídos</h2><div class="grid">${o.map(monCard).join('')||'<p class="empty">Marque “Possuo” nos cards da Pokédex.</p>'}</div>`;
  $('#addAll')?.addEventListener('click',()=>{for(const r of semInv)inv.mons.push({id:uid(),at:Date.now(),name:r.name,level:r.level??'',loc:'',purpose:'',nick:'',notes:''});
    logInv(`Adicionou ${semInv.length} Pokémon da coleção`);store.set(INV_KEY,inv);flash(`${semInv.length} Pokémon adicionados ao Meu Inventário. Edite cada um lá para pôr local, held e treino.`);V.colecao(el)});
  $('#cp').onclick=async()=>{const t=JSON.stringify({coll,inv,done,passos:store.get('sd-passos',[])});$('#bk').value=t;try{await navigator.clipboard.writeText(t);$('#msg').textContent='Copiado.'}catch{$('#msg').textContent='Selecione o texto abaixo e copie.'}};
  $('#imp').onclick=()=>{try{const x=JSON.parse($('#bk').value);if(!x||typeof x!=='object'||Array.isArray(x))throw 0;const c=x.coll&&typeof x.coll==='object'?x.coll:x; // aceita backup antigo (só coleção)
    coll=Object.fromEntries(Object.entries(c).filter(([,v])=>v===true));store.set(STORE,coll);
    if(x.inv&&typeof x.inv==='object'){inv=invNormalize(x.inv);store.set(INV_KEY,inv)}
    if(Array.isArray(x.passos))store.set('sd-passos',x.passos.filter(p=>p&&typeof p==='object'&&typeof p.text==='string'));if(x.done&&typeof x.done==='object'){done=Object.fromEntries(Object.entries(x.done).filter(([,v])=>v===true));store.set('sd-done',done)}V.colecao(el)}catch{$('#msg').textContent='Backup inválido.'}};
};
V.conquistas=async el=>{
  const A=await get('ACH15');let prog=store.get('sd-ach',{});
  listView(el,{head:`<h1>Conquistas</h1><p class="muted">${A.length} conquistas. Anote teu progresso — fica salvo neste navegador.</p>`,
    controls:search('Nome ou objetivo',take('conquistas'))+sel('g','Grupo',[['','Todos'],...new Set(A.map(a=>a.group))])+sel('st','Status',[['','Todas'],['done','Concluídas'],['todo','Em aberto']]),
    items:()=>A,layout:'grid wide',page:40,
    match:(a,v)=>{const p=+prog[a.id]||0;return (!v.q||norm(a.n+' '+a.obj).includes(v.q))&&(!v.g||a.group===v.g)&&(!v.st||(v.st==='done')===(p>=a.goal))},
    card:a=>{const p=Math.min(+prog[a.id]||0,a.goal);return `<article class="card${p>=a.goal?' owned':''}"><div class="spread"><h3>${esc(a.n)}</h3><span class="tag">${esc(a.group)}</span></div>
      <span class="small">${esc(a.obj)}</span><span class="small muted">Recompensa: ${esc(a.reward)}</span>
      <div class="meter"><i style="width:${(p/a.goal*100).toFixed(1)}%"></i></div>
      <label class="small row">Progresso <input type="number" min="0" max="${a.goal}" value="${p||''}" data-ach="${esc(a.id)}" style="width:110px"> / ${a.goal.toLocaleString('pt-BR')}</label></article>`}});
  el.addEventListener('change',e=>{const id=e.target.dataset.ach;if(id!=null){prog[id]=+e.target.value||0;store.set('sd-ach',prog);el.querySelector('#f-q').dispatchEvent(new Event('input',{bubbles:true}))}});
};

/* ---------- busca global ---------- */
let gIndex=null;
async function buildIndex(){
  const [DB,R]=await Promise.all([get('DATABASE'),get('rockets')]);
  return [...D.ACTIVE.map(r=>({t:r.name,k:'Pokémon',mon:r.name})),...DB.itens.map(i=>({t:i.name,k:'Item',go:'itens'})),...DB.npcs.map(n=>({t:n.n,k:'NPC',go:'npcs'})),
    ...DB.quests.map(q=>({t:q.n,k:'Quest',go:'quests'})),...R.teams.map(t=>({t:'Rocket '+t.name,k:'Rocket',go:'rocket',team:t.id}))].map(x=>({...x,n:norm(x.t)}));
}
$('#gq').addEventListener('input',async e=>{
  const q=norm(e.target.value),box=$('#gres');if(q.length<2){box.hidden=true;return}
  gIndex??=await buildIndex();
  const a=gIndex.filter(x=>x.n.includes(q)).sort((x,y)=>x.n.indexOf(q)-y.n.indexOf(q)).slice(0,12);
  box.innerHTML=a.map((x,i)=>`<button data-i="${i}">${x.mon?img(sprite(x.mon)).replace('<img','<img width="32"'):''}<span>${esc(x.t)}</span><small>${x.k}</small></button>`).join('')||'<p class="muted" style="padding:12px">Nada encontrado.</p>';
  box.hidden=false;
  box.onclick=ev=>{const b=ev.target.closest('[data-i]');if(!b)return;const x=a[+b.dataset.i];box.hidden=true;e.target.value='';
    if(x.mon)openMon(x.mon);else{if(x.team)rocketTeam=x.team;else pending[x.go]=x.t;location.hash=x.go;route()}};
});
document.addEventListener('click',e=>{if(!e.target.closest('.top'))$('#gres').hidden=true});

/* ---------- eventos comuns ---------- */
document.addEventListener('change',e=>{
  const dk=e.target.dataset.done;if(dk!=null){if(e.target.checked)done[dk]=true;else delete done[dk];store.set('sd-done',done);const cd=e.target.closest('.card');if(dk.startsWith('pega:'))cd?.classList.toggle('taken',e.target.checked);else cd?.classList.toggle('owned',e.target.checked);
    const td=$('#tdone');if(td)td.textContent=Object.keys(done).filter(k=>k.startsWith('task:')).length;return}
  const f=e.target.dataset.fav;if(f!=null){if(e.target.checked)fav[f]=true;else delete fav[f];store.set('sd-fav',fav);return}
  const k=e.target.dataset.own;if(k==null)return;
  if(e.target.checked)coll[k]=true;else delete coll[k];store.set(STORE,coll);
  const r=D.ACTIVE.find(x=>xid(x)===k);
  if(e.target.checked&&r&&!inv.mons.some(m=>m.name===r.name))flashAct(`${r.name} marcado como possuído.`,'Adicionar ao Meu Inventário',()=>invForm('mons',null,()=>flash(`${r.name} adicionado ao Meu Inventário.`),{name:r.name,level:r.level??''}));
  document.querySelectorAll(`[data-own="${CSS.escape(k)}"]`).forEach(c=>{c.checked=e.target.checked;c.closest('.card')?.classList.toggle('owned',e.target.checked)});
  const n=D.ACTIVE.filter(owned).length,p=(n/D.ACTIVE.length*100).toFixed(1)+'%';
  if($('#ownN'))$('#ownN').textContent=`${n} / ${D.ACTIVE.length}`;if($('#ownP'))$('#ownP').textContent=p;if($('#ownBar'))$('#ownBar').style.width=p;
});
document.addEventListener('click',e=>{
  if(e.target.closest('[data-stop]'))return;
  const lm=e.target.closest('[data-locmap]');if(lm){openLocMap(lm.dataset.locmap);return}
  const m=e.target.closest('[data-mon]');if(m){e.preventDefault();openMon(m.dataset.mon);return}
  const c=e.target.closest('[data-cmp]');if(c){const k=c.dataset.cmp;if(cmp.has(k))cmp.delete(k);else if(cmp.size<4)cmp.add(k);cmpSave();return}
  const ca=e.target.closest('[data-cmpadd]');if(ca){for(const k of ca.dataset.cmpadd.split('|'))if(cmp.size<4)cmp.add(k);cmpSave();return}
  if(e.target.closest('[data-cmpopen]')){openCmp();return}
  if(e.target.closest('[data-cmpclear]')){cmp.clear();cmpSave();return}
  const ia=e.target.closest('[data-invadd]');if(ia){invForm('mons',null,()=>flash(`${ia.dataset.invadd} adicionado ao inventário.`),{name:ia.dataset.invadd,loc:REGIONS[byName(ia.dataset.invadd)?.gen]||''});return}
  const g=e.target.closest('[data-go]');if(g){const [s,q]=g.dataset.go.split('|');pending[s]=q;$('#dlg').close();if(location.hash==='#'+s)route();else location.hash=s}
});
$('#dlg .close').onclick=()=>$('#dlg').close();
$('#dlg').addEventListener('click',e=>{if(e.target.id==='dlg')$('#dlg').close()});
$('#menuBtn').onclick=()=>$('#side').classList.toggle('open');

/* ---------- roteador ---------- */
async function route(){
  const h=location.hash.slice(1),isP=h.startsWith('p='),name=isP?'pokedex':V[h]?h:'inicio',el=$('#main');
  document.querySelectorAll('.side a').forEach(a=>a.toggleAttribute('aria-current',a.getAttribute('href')==='#'+name));
  $('#side').classList.remove('open');
  el.onclick=el.oninput=null;el.replaceWith(el.cloneNode(false));const m=$('#main');m.innerHTML='<p class="loading">Carregando…</p>';
  try{if(isP){const [n,t]=decodeURIComponent(h.slice(2)).split('~');await V.ficha(m,n,t)}else await V[name](m)}catch(err){console.error(err);m.innerHTML='<p class="empty">Não foi possível carregar esta seção. Recarregue a página.</p>'}
  scrollTo(0,0);
}
addEventListener('hashchange',route);

(async()=>{
  try{
    const [DATA,SPRITE_SLUGS,TYPE_META,CHART]=await Promise.all(['DATA','SPRITE_SLUGS','TYPE_META','CHART'].map(get));
    D={DATA,SPRITE_SLUGS,TYPE_META,CHART,ACTIVE:DATA.filter(r=>r.name!=='?'&&r.types.length&&r.level!=null&&r.tier!=null&&r.tier!=='—')};
    D.byName=new Map(D.ACTIVE.map(r=>[norm(r.name),r]));
    // auto-checagem rápida da tabela de tipos
    console.assert(alliance(mult(['Grama','Veneno'],'Fogo'))==='1.5x'&&alliance(mult(['Terra'],'Elétrico'))==='imune','tabela de tipos');
    route();
  }catch(err){console.error(err);$('#main').innerHTML='<p class="empty">Falha ao carregar os dados. Abra o site por um servidor (não direto do arquivo).</p>'}
})();
}

/* ícones do menu lateral (traço, 24×24) */
{const P={
  inicio:'<path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10"/>',
  pokedex:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v18M4 12h8"/><circle cx="16" cy="8" r="1.5"/>',
  tiers:'<path d="M4 6h16M4 12h11M4 18h6"/>',
  balls:'<circle cx="12" cy="12" r="9"/><path d="M3 12h6m6 0h6"/><circle cx="12" cy="12" r="3"/>',
  tipos:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2m4 0h2M8 16h2m4 0h2"/>',
  hunts:'<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M11 7v8M7 11h8"/>',
  instancias:'<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/>',
  dungeons:'<path d="M12 3l3 6-3 12-3-12z M9 9h6"/>',
  batalha:'<path d="M14 4l6 0 0 6-9 9-3 1 1-3zM4 14l6 6M7 17l-3 3"/>',
  rocket:'<path d="M12 3c4 2 6 6 6 11l-3 3H9l-3-3c0-5 2-9 6-11z"/><circle cx="12" cy="10" r="2"/><path d="M9 17l-2 4M15 17l2 4"/>',
  itens:'<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
  drops:'<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  talentos:'<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
  boost:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  npcs:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  quests:'<path d="M6 3h11l2 3v15H6z"/><path d="M9 9h7M9 13h7M9 17h4"/>',
  tasks:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>',
  linked:'<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  passos:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1.5 1.5L7.5 4.5M3.5 12l1.5 1.5 2.5-3"/><circle cx="5" cy="18" r="1.5"/>',
  inventario:'<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V5h6v2M4 12h16"/>',
  colecao:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  conquistas:'<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4c0 3 2 5 4 5M16 6h4c0 3-2 5-4 5M12 13v4M8 21h8M10 17h4"/>'};
 for(const a of document.querySelectorAll('.side a')){const p=P[a.hash.slice(1)];if(p)a.insertAdjacentHTML('afterbegin',`<svg class="sico" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`)}}
