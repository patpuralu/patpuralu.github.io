// Configuración, archivo de guerras e historial. Los textos se crean con nodos DOM.
function createWarRoom({get, getRules, t, apply, getArchive, resume, start}) {
  const $ = id=>document.getElementById(id);
  const names=['Neutral','Autobots','Decepticons'];
  let draft;
  function node(tag,text,style='') {
    const el=document.createElement(tag);
    el.textContent=text;
    el.className=style;
    return el;
  }

  function setup() {
    const options=$('theaters');
    options.textContent='';
    for (const [key,def] of Object.entries(Fronts.scenarios)) {
      const b=node('button','');
      b.dataset.scenario=key;
      b.setAttribute('aria-pressed',String(key===draft.scenario));
      b.append(node('b',Fronts.name(def,t)),node('span',Fronts.describe(def,t)));
      b.onclick=()=>{
        draft.scenario=key;
        draft.neutral=Fronts.defaults(draft.rank,key,draft.seed).neutral;
        setup();
      };
      options.append(b);
    }
    $('warRank').textContent='';
    Fronts.ranks.forEach((v,i)=>$('warRank').add(new Option(Fronts.name(v,t),i)));
    $('warRank').value=draft.rank;
    $('freeCities').max=Cities.maps[Fronts.size(draft.rank)].length-4;
    $('freeCities').value=draft.neutral;
    $('warSide').value=draft.side;
    $('winRule').value=draft.victory;
    $('winRule').options[2].disabled=!draft.capitals;
    for(const id of ['perks','cinema','capitals']) $('use-'+id).checked=draft[id];
    summary();
  }

  function summary() {
    $('freeCount').textContent=draft.neutral;
    $('rankHelp').textContent=Fronts.describe(Fronts.ranks[draft.rank],t);
    const {side,...rules}=draft;
    $('deploy').disabled=$('applyRules').disabled=!Fronts.valid(rules);
    if(!Fronts.valid(rules)) return;
    const s=War.start(side,Fronts.size(draft.rank),rules);
    const parent=$('distribution');
    parent.textContent='';
    for(const p of [1,0,2]) {
      const n=s.units.reduce((sum,v,i)=>sum+(s.owner[i]===p?v:0),0);
      const box=node('div','');
      box.dataset.t=p;
      box.append(node('small',names[p]), node('b',War.count(s,p)+' / '+n));
      parent.append(box);
    }
    $('configGoal').textContent=Fronts.objective(s,t)+' · '+Cities.rounds(s)+t(' rondas',' rounds');
    const map=Cities.maps[s.level];
    $('configCapitals').textContent=s.capitals.map(i=>'★ '+map[i].name).join('    ');
  }

  $('configure').onclick=()=>{
    draft=getRules();
    setup();
    $('warSetup').showModal();
  };
  $('warSide').onchange=e=>{draft.side=+e.target.value;summary();};
  $('warRank').onchange=e=>{
    draft.rank=+e.target.value;
    draft.neutral=Fronts.defaults(draft.rank,draft.scenario,draft.seed).neutral;
    setup();
  };
  $('winRule').onchange=e=>{draft.victory=e.target.value;summary();};
  $('freeCities').oninput=e=>{draft.neutral=+e.target.value;summary();};
  for (const key of ['perks','cinema','capitals']) $('use-'+key).onchange=e=>{
    draft[key]=e.target.checked;
    if (!draft.capitals && draft.victory==='capitals') draft.victory='territory';
    setup();
  };
  function accept(play) {
    const {side,...rules}=draft;
    if (!Fronts.valid(rules)) return;
    $('warSetup').close();
    apply(side,rules);
    if (play) start();
  }
  $('applyRules').onclick=()=>accept(false);
  $('deploy').onclick=()=>accept(true);

  function describe(s) {
    return s.rules?Fronts.name(Fronts.scenarios[s.rules.scenario],t):t('Despliegue clásico','Classic deployment');
  }

  function sector(s,i) {
    const panel=$('sector');
    const home=Sectors.capital(s,i);
    const [label,body]=Sectors.describe(s,i,t);
    panel.hidden=!label && !home;
    panel.textContent='';
    if (home) {
      panel.append(node('b','★ '+t('Capital de origen','Home capital')+' · '+names[home],'capitalTag'),
        node('span',t('+1 tropa en rondas pares con suministro.','+1 supplied unit on even rounds.')));
    }
    if (label) {
      const description=node('span','');
      description.append(node('strong',label+'  '),document.createTextNode(body));
      panel.append(description);
    }
  }

  function history(s) {
    const list=$('warEvents');
    $('journalName').textContent=describe(s);
    $('journalGoal').textContent=Fronts.objective(s,t)+' · '+Fronts.name(Fronts.ranks[Fronts.difficulty(s)],t);
    const entries=s.history || [];
    function fill() {
      list.textContent='';
      const filter=$('eventFilter').value;
      const newest=$('eventOrder').checked;
      const records=newest ? entries.slice().reverse() : entries;
      for(const e of records) {
        if (filter === 'capital' && !['capital', 'recover', 'capitals'].includes(e.kind) &&
            !(e.kind === 'retreat' && Sectors.capital(s, e.i))) continue;
        if (filter==='fleet' && !['orbit','escape','duel','withdrawal','evacuate','blocked','jump',...Object.keys(Orbital.specs)].includes(e.kind)) continue;
        const [title,note]=Chronicle.line(s,e,t);
        const row=node('li','');
        row.dataset.t=e.p;
        const tag=node('b','R'+String(e.round).padStart(2,'0'));
        const block=node('div','');
        block.append(node('strong',title),node('span',note));
        row.append(tag,block);
        list.append(row);
      }
      if (!list.childElementCount) list.append(node('li',t('Sin sucesos en esta categoría.','No events in this category.')));
      list.scrollTop=0;
    }
    $('eventFilter').value='all';
    $('eventFilter').onchange=fill;
    $('eventOrder').onchange=fill;
    fill();
    $('journal').showModal();
  }

  function archive() {
    const book=getArchive(), box=$('savedWars');
    box.textContent='';
    for(const entry of book.list()) {
      const s=entry.state;
      const card=node('article','');
      card.dataset.t=s.side;
      const when=new Date(entry.updated).toLocaleString(document.documentElement.lang==='es'?'es-ES':'en-GB');
      const status=s.over ? t('Victoria de ','Winner · ')+names[s.over] : t('En curso','In progress');
      card.append(node('small',status+'   /   '+when),
        node('h3',describe(s)),node('p',names[s.side]+'  ·  R'+s.round+'  ·  '+Fronts.name(Fronts.ranks[Fronts.difficulty(s)],t)));
      const buttons=node('div','');
      if(!s.over) {
        const play=node('button',t('Continuar','Resume'),'continueWar');
        play.onclick=()=>{$('warList').close();resume(entry);};
        buttons.append(play);
      }
      const log=node('button',t('Historial','History'));
      log.onclick=()=>history(s);
      const remove=node('button',t('Eliminar','Delete'),'deleteWar');
      remove.onclick=()=>{
        if (!confirm(t('¿Eliminar esta guerra y su historial?','Delete this war and its history?'))) return;
        if (book.remove(entry.id)) {
          archive();
          resume(null);
        }
      };
      buttons.append(log,remove);
      card.append(buttons);box.append(card);
    }
    if (!box.childElementCount) box.append(node('p',t('Todavía no hay guerras guardadas.','No saved wars yet.')));
    if (!$('warList').open) $('warList').showModal();
  }
  $('archive').onclick=archive;
  $('history').onclick=$('finalHistory').onclick=()=>history(get());
  return {sector,describe};
}
