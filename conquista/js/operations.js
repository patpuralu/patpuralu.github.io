// Operaciones online. Los cambios de puntuación y los desbloqueos vienen del Worker.
function createOperations({t, api, ready, onLaunch}) {
  const $ = id => document.getElementById(id);
  const dialog = $('ops');
  const pages = ['world','missions','profile','admin'];
  const tabs = Array.from(dialog.querySelectorAll('[data-ops]'));
  const ranks = () => [
    t('Recluta','Recruit'),t('Soldado','Soldier'),t('Sargento','Sergeant'),
    t('Teniente','Lieutenant'),t('Capitán','Captain'),t('Comandante','Commander'),
    'General',t('Leyenda de Cybertron','Cybertron legend')
  ];
  const palette = ['#9ec2dd','#87e6ff','#76e5bc','#91aaff','#c19bff','#ff957c','#ffd086','#fff2bc'];
  const names = () => [
    t('Corona','Crown'),t('Fundición','Foundry'),t('Bastión','Bastion'),
    t('Umbral','Threshold'),t('Abismo','Abyss'),t('Astillero','Shipyard'),
    t('Falla','Rift'),t('Vórtice','Vortex'),t('Núcleo','Core')
  ];
  const missions = () => [
    [t('Operación Eclipse','Operation Eclipse'),
      t('Gana sin usar órdenes de nave, saltos ni apoyo orbital. Los duelos automáticos están permitidos.',
        'Win without ship orders, jumps or orbital support. Automatic duels are allowed.')],
    [t('Última resistencia','Last stand'),
      t('Empiezas solo con tu capital y diez tropas. Gana la conquista.','Start with only your capital and ten troops. Win the conquest.')],
    [t('Superioridad aérea','Air supremacy'),
      t('Deja inactiva la nave rival al menos una vez y gana.','Disable the enemy ship at least once and win.')],
    [t('Guerra relámpago','Blitz'),
      t('Gana antes de empezar la sexta ronda.','Win before round six begins.')],
    [t('Protocolo de emergencia','Emergency protocol'),
      t('Recupera tu nave después de quedar inactiva y gana.','Bring your disabled ship back into service and win.')]
  ];
  const code = i => String(i+1).padStart(2,'0');
  const team = side => [t('Neutral','Neutral'),'Autobots','Decepticons'][side];
  const globe = createUnicron(t, selectSector);
  let data, page, timer, serial=0, world, worldAt=0, pendingWorld;
  let sector=0, mission=null, settings, lastReward, offset=0, revision, setupRank=2;
  let retryWorldAt=0, shownControl;
  const now = () => Date.now()+offset;
  // Los temporizadores usan la diferencia con el reloj de Cloudflare.
  // El servidor decide los premios incluso si cambia la hora del dispositivo.
  function rollover() {
    if (!data || now()<data.time.dayEnd) return;
    const day=Math.floor(now()/86400000);
    data.time.day=day;
    data.time.daily=day%5;
    data.time.dayEnd=(day+1)*86400000;
    data.profile.completed=false;
    if (page==='missions') renderMissions();
  }
  const paused = () => !!settings?.maintenance;
  const double = () => settings?.boostUntil > now();
  const el = (tag,text) => {
    const node=document.createElement(tag);
    node.textContent=text;
    return node;
  };

  function notice(text='') {
    $('opsMessage').textContent=text;
    $('opsMessage').hidden=!text;
  }

  function error(result) {
    notice(result.code==='VERSION_CONFLICT' ?
      t('Otra sesión ha cambiado los ajustes. Pulsa Actualizar.', 'Settings changed in another session. Refresh first.') :
      ['UNAUTHORIZED','FORBIDDEN'].includes(result.code) ?
        t('Acceso denegado. Vuelve a iniciar sesión.', 'Access denied. Sign in again.') :
        t('Sin respuesta del servidor. Vuelve a intentarlo.', 'Server unavailable. Try again.'));
  }

  function remaining(end) {
    const m=Math.max(0,Math.ceil((end-now())/60000));
    return (m>=1440 ? Math.floor(m/1440)+'d ' : '') +
      Math.floor(m%1440/60)+'h '+String(m%60).padStart(2,'0')+'m';
  }

  function labels() {
    if (!data) return;
    const p=data.profile;
    $('pilotCard').style.setProperty('--insignia',palette[p.frame]);
    $('rankName').textContent=ranks()[p.rank];
    $('warLabel').textContent=double() ? t('INFLUENCIA ×2','INFLUENCE ×2') : t('CAMPAÑA SEMANAL','WEEKLY CAMPAIGN');
    const target=data.match;
    $('pendingTarget').hidden=!Number.isInteger(target?.sector);
    if (!$('pendingTarget').hidden) {
      $('pendingTarget').textContent=names()[target.sector]+
        (Number.isInteger(target.mission) ? ' · '+missions()[target.mission][0] : '');
    }
    const info=[t(settings.es,settings.en)||settings.es||settings.en];
    if (paused()) info.unshift(t('Mantenimiento. Nuevas partidas en pausa.', 'Maintenance. New games paused.'));
    if (double()) info.push(t('Doble influencia · ','Double influence · ')+remaining(settings.boostUntil));
    $('opNotice').textContent=info.filter(Boolean).join(' · ');
    $('opNotice').hidden=!$('opNotice').textContent;
    $('playOnline').disabled=!ready() || paused() || $('onlinePanel').getAttribute('aria-busy')==='true';
    $('myAdmin').hidden=tabs[3].hidden=!data.commander.admin;
  }

  function openSession(result) {
    data=result;
    settings=result.settings;
    offset=data.time.now-Date.now();
    sector=data.time.day%9;
    mission=null;
    labels();
  }

  function clear() {
    if (dialog.open) dialog.close();
    cleanup();
    data=settings=world=pendingWorld=lastReward=null;
    worldAt=retryWorldAt=0;
    $('myAdmin').hidden=tabs[3].hidden=true;
    $('adminForm').reset();
    $('frontList').textContent=$('sectorTitle').textContent=$('influenceStats').textContent='';
    $('opControl').textContent=$('globalAuto').textContent=$('globalDec').textContent='';
    $('warTrack').textContent=$('lastWinner').textContent='';
    $('deploySector').disabled=true;
    $('deploySector').textContent=t('Elige un sector','Pick a sector');
    $('watchLast').hidden=true;
    $('opBrief').open=false;
    $('opNotice').textContent=$('pendingTarget').textContent='';
    $('opNotice').hidden=true;
    globe.set([],0,names());
    $('adminForm').hidden=true;
    $('adminStats').textContent=$('adminState').textContent='';
    $('profileName').textContent=$('pilotStats').textContent=$('rankMark').textContent='';
    $('frameList').textContent=$('medalList').textContent=$('missionGrid').textContent='';
  }

  function selectSector(index) {
    sector=index;
    if (world) {SFX.play('pick');paintWorld();}
  }

  function paintWorld() {
    const {sectors,count,previous}=world;
    const list=$('frontList');
    const titles=names();
    $('globalAuto').textContent='Autobots  '+count[1];
    $('globalDec').textContent=count[2]+'  Decepticons';
    $('weekLabel').textContent=t('SECTORES / 09','SECTORS / 09');
    $('lastWinner').textContent=previous ? t('Semana anterior · ','Last week · ')+team(previous) :
      t('Sin vencedor anterior','No previous winner');
    $('watchLast').hidden=!previous;
    $('warTrack').textContent=list.textContent='';
    sectors.forEach(([a,b],i)=>{
      const side=a===b ? 0 : a>b ? 1 : 2;
      const marker=el('i','');
      marker.dataset.t=side;
      $('warTrack').append(marker);
      const button=el('button','');
      button.append(el('small',code(i)),el('b',titles[i]));
      button.dataset.t=side;
      button.setAttribute('aria-pressed',String(sector===i));
      button.onclick=()=>selectSector(i);
      list.append(button);
    });
    const [a,b]=sectors[sector];
    const side=a===b ? 0 : a>b ? 1 : 2;
    $('sectorInfo').dataset.t=side;
    $('opControl').textContent=team(side)+(a && b ? t(' / En disputa',' / Contested'):'');
    $('sectorTitle').textContent=code(sector)+' · '+titles[sector];
    $('influenceStats').textContent='Autobots '+a+'   /   '+b+' Decepticons';
    $('warRules').textContent=t(
      'Cada victoria aporta de 1 a 5 de influencia según la dificultad. Domina el sector quien sume más. Gana la facción con más sectores el lunes a las 00:00 UTC.',
      'Earn 1–5 influence per win by difficulty. The highest influence controls the sector. Most sectors wins on Monday at 00:00 UTC.');
    $('deploySector').disabled=paused();
    $('deploySector').textContent=paused()?t('Mantenimiento','Maintenance'):t('Elegir ','Choose ')+titles[sector]+' →';
    globe.set(sectors,sector,titles);
  }

  async function refresh(force=false) {
    if (!data || page!=='world') return;
    if (!force && world && Date.now()-worldAt<45000 && now()<data.time.weekEnd) {
      paintWorld();
      $('refreshWar').disabled=false;
      return;
    }
    const token=serial;
    $('refreshWar').disabled=true;
    if (!world) notice(t('Sincronizando sectores…','Syncing sectors…'));
    if (!pendingWorld) pendingWorld=api.world();
    const response=await pendingWorld;
    if (token!==serial) return;
    pendingWorld=null;
    $('refreshWar').disabled=false;
    if (!response.success) {
      retryWorldAt=Date.now()+60000;
      error(response);
      return;
    }
    retryWorldAt=0;
    notice();
    world=response.world;
    worldAt=Date.now();
    if (data.time.day!==response.time.day) data.profile.completed=false;
    data.time=response.time;
    offset=data.time.now-Date.now();
    settings=response.settings;
    labels();
    paintWorld();
    tick();
    const side=world.count[1]===9 ? 1 : world.count[2]===9 ? 2 : 0;
    if (side && shownControl!==data.time.week+'-'+side) {
      shownControl=data.time.week+'-'+side;
      globe.finish(side,true);
    }
  }

  function tick() {
    if (!data || document.hidden) return;
    rollover();
    $('mapTimer').textContent=remaining(data.time.weekEnd);
    $('dailyTime').textContent=t('NUEVO DESAFÍO EN ','NEW CHALLENGE IN ')+remaining(data.time.dayEnd);
    if (page==='world' && !pendingWorld && Date.now()>=retryWorldAt &&
        (world || retryWorldAt) &&
        (Date.now()-worldAt>=60000 || now()>=data.time.weekEnd)) refresh(true);
  }

  function choose() {
    if (paused() || !ready()) return;
    const inSetup=!$('setupPanel').hidden;
    dialog.close();
    if (inSetup) deployment(true,setupRank,false);
    else onLaunch();
  }

  function renderMissions() {
    const list=$('missionGrid');
    list.textContent='';
    const day=data.time.daily;
    const p=data.profile;
    $('missionRules').textContent=t(
      'Cada misión completada aporta +1 de influencia. La diaria suma otros +2 una vez si la inicias y ganas hoy, antes de las 00:00 UTC.',
      'Each mission earns +1 influence. Start and win the daily challenge before 00:00 UTC for an extra +2 once per day.');
    const cards=missions();
    for (const i of [day,...cards.map((v,k)=>k).filter(k=>k!==day)]) {
      const [name,objective]=cards[i];
      const button=el('button','');
      const daily=day===i;
      button.className=daily?'today':'';
      const text=daily ? p.completed ? t('Diaria completada','Daily completed') : t('Diaria · +3','Daily · +3') :
        t('Misión ','Mission ')+code(i)+' · +1';
      button.append(el('small',text),el('b',name),el('span',objective));
      if (p.medals & (1<<i)) button.append(el('em',t('Medalla obtenida','Medal earned')));
      button.onclick=()=>{mission=i;choose();};
      button.disabled=paused();
      list.append(button);
    }
    $('normalGame').disabled=paused();
  }

  function stats(id, rows) {
    $(id).textContent='';
    for (const [label,value] of rows) {
      const item=el('div','');
      item.append(el('b',value||0),el('span',label));
      $(id).append(item);
    }
  }

  function renderProfile() {
    const p=data.profile, names=ranks(), n=p.rank, next=p.thresholds[n+1];
    const {username,points}=data.commander;
    $('rankMark').textContent=Array.from(username)[0].toUpperCase();
    $('rankMark').style.setProperty('--insignia',palette[p.frame]);
    $('profileName').textContent=username;
    $('profileRank').textContent=names[n];
    $('rankProgress').textContent=points+' pts · '+(next ?
      (next-points)+t(' para ',' to ')+names[n+1] : t('Rango máximo','Highest rank'));
    $('rankLine').firstElementChild.style.width=(next ? (points-p.thresholds[n])/(next-p.thresholds[n])*100 : 100)+'%';
    stats('pilotStats',[[t('Victorias','Wins'),p.wins],['Autobots',p.wins-p.decepticons],
      ['Decepticons',p.decepticons],[t('Misiones','Missions'),p.missions],
      [t('Diarias','Dailies'),p.daily],[t('Influencia','Influence'),p.influence]]);
    $('medalList').textContent=$('frameList').textContent='';
    const medals=missions().map(([name],i)=>[name,!!(p.medals&(1<<i))]);
    medals.push([t('Victoria en Experto','Expert victory'),p.expert>0]);
    for (const [label,won] of medals) {
      const badge=el('span',(won?'★ ':'◇ ')+label);
      badge.classList.toggle('earned',won);
      $('medalList').append(badge);
    }
    names.forEach((name,i)=>{
      const button=el('button',name);
      button.style.setProperty('--insignia',palette[i]);
      button.disabled=i>n;
      button.setAttribute('aria-pressed',String(p.frame===i));
      button.append(el('small',p.thresholds[i]+' pts'));
      button.onclick=async()=>{
        const token=serial;
        $('frameList').querySelectorAll('button').forEach(b=>b.disabled=true);
        const response=await api.profile(i);
        if (!data) return;
        if (response.success) p.frame=response.frame;
        if (token!==serial) return;
        if (!response.success) error(response);
        else notice();
        labels();
        renderProfile();
      };
      $('frameList').append(button);
    });
  }

  async function admin() {
    const token=serial;
    $('adminForm').hidden=true;
    $('refreshAdmin').disabled=true;
    $('adminState').textContent=t('Consultando D1…','Checking D1…');
    const response=await api.admin();
    if (serial!==token) return;
    $('refreshAdmin').disabled=false;
    if (!response.success) { $('adminState').textContent='';error(response);return; }
    const a=response.stats;
    settings=response.settings;
    revision=settings.revision;
    labels();
    stats('adminStats',[
      [t('Cuentas','Accounts'),a.accounts],[t('En curso','Active'),a.active],
      [t('Victorias V1.1','V1.1 wins'),a.victories],[t('Misiones','Missions'),a.missions],
      [t('Errores API hoy','API errors today'),a.failures],[t('Órdenes inválidas hoy','Invalid orders today'),a.rejected]
    ]);
    $('adminState').textContent='API + D1 · OK  /  '+(double()?'×2 · '+remaining(settings.boostUntil):t('Sin evento','No event'));
    $('newsEs').value=settings.es;
    $('newsEn').value=settings.en;
    $('pauseNew').checked=settings.maintenance;
    $('eventOp').value='keep';
    $('adminForm').hidden=false;
    $('saveAdmin').disabled=false;
  }

  $('adminForm').onsubmit=async e=>{
    e.preventDefault();
    if (!data?.commander.admin || $('saveAdmin').disabled) return;
    $('saveAdmin').disabled=$('refreshAdmin').disabled=true;
    const token=serial;
    const response=await api.admin({es:$('newsEs').value,en:$('newsEn').value,
      maintenance:$('pauseNew').checked,event:$('eventOp').value,revision});
    if (serial!==token) return;
    $('saveAdmin').disabled=$('refreshAdmin').disabled=false;
    if (!response.success) { error(response);return; }
    settings=response.settings;
    worldAt=0;
    labels();
    notice(t('Cambios publicados.','Changes published.'));
    await admin();
  };

  function cleanup() {
    serial++;
    clearInterval(timer);
    globe.hide();
    page=null;
    pendingWorld=null;
    document.body.classList.remove('viewOps');
  }

  function open(key) {
    if (!data || (key==='admin' && !data.commander.admin)) return;
    cleanup();
    page=key;
    notice();
    dialog.dataset.page=key;
    tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.ops===key)));
    pages.forEach(id=>$(id+'Page').hidden=key!==id);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
    document.body.classList.add('viewOps');
    if (key==='world') {globe.show();refresh();}
    if (key==='missions') renderMissions();
    if (key==='profile') renderProfile();
    if (key==='admin') admin();
    tick();
    timer=setInterval(tick,10000);
  }

  function deployment(show,rank,busy) {
    $('deployment').hidden=!show;
    if (!show || !data) return;
    rollover();
    setupRank=rank;
    $('sectorChoice').textContent=code(sector)+' · '+names()[sector]+' ›';
    $('missionChoice').textContent=(mission===null?t('Sin misión','No mission'):missions()[mission][0])+' ›';
    $('sectorChoice').disabled=$('missionChoice').disabled=busy;
    const daily=mission!==null && data.time.daily===mission && !data.profile.completed;
    const total=(rank+1+(mission!==null?1:0)+(daily?2:0))*(double()?2:1);
    $('objectiveExtra').textContent=(mission===null?'':missions()[mission][1]+' ')+
      t('Influencia posible +','Potential influence +')+total;
  }

  function hud(state,ended) {
    const task=state?.campaign;
    $('opBrief').hidden=!task || ended;
    $('opReward').hidden=!ended || !lastReward || !state;
    if (task && !ended) {
      const title=names()[task.sector];
      const goal=task.mission===null ? '' : ' · '+missions()[task.mission][0];
      const failed=(task.mission===0 && task.orbital) || (task.mission===3 && state.round>=6);
      const achieved=(task.mission===2 && state.history.some(e=>e.kind==='distress' && e.p!==state.side)) ||
        (task.mission===4 && state.history.some(e=>e.kind==='online' && e.p===state.side));
      const progress=failed ? t(' · Fallida',' · Failed') : achieved ? t(' · Falta ganar',' · Win to complete') : '';
      $('briefTitle').textContent=title+goal+progress;
      $('briefObjective').textContent=task.mission===null ?
        t('Gana para aportar influencia a este sector.','Win to contribute influence to this sector.') :
        missions()[task.mission][1];
      if (failed) $('briefObjective').textContent+=' '+t('La victoria sigue dando puntos e influencia base.',
        'Winning still awards points and base influence.');
    }
    if (ended && lastReward) {
      const r=lastReward;
      const items=[names()[r.sector]+t(' · Influencia +',' · Influence +')+r.influence];
      if(r.success) items.push(r.daily?t('Diaria completada','Daily challenge complete'):t('Misión cumplida','Mission complete'));
      else if (r.mission!==null) items.push(t('Misión sin completar','Mission incomplete'));
      if (r.multiplier===2) items.push(t('Evento ×2 incluido','×2 event included'));
      if(r.promoted) items.push(t('Ascenso · ','Promoted · ')+ranks()[r.rank]);
      $('opReward').textContent=items.join('  /  ');
    }
  }

  dialog.addEventListener('close',()=>{
    if (dialog.open) return;
    cleanup();
    if (data && !$('setupPanel').hidden && !$('deployment').hidden) {
      deployment(true,setupRank,false);
    }
  });
  $('opsClose').onclick=()=>dialog.close();
  tabs.forEach(b=>b.onclick=()=>open(b.dataset.ops));
  $('globalWar').onclick=$('sectorChoice').onclick=()=>open('world');
  $('myMissions').onclick=$('missionChoice').onclick=()=>open('missions');
  $('myProfile').onclick=()=>open('profile');
  $('myAdmin').onclick=()=>open('admin');
  $('refreshAdmin').onclick=()=>{notice();admin();};
  $('refreshWar').onclick=()=>refresh(true);
  $('deploySector').onclick=choose;
  $('normalGame').onclick=()=>{mission=null;choose();};
  $('watchLast').onclick=()=>globe.finish(world.previous);
  return {labels,openSession,clear,deployment,hud,paused,
    reward:r=>{lastReward=r;},options:()=>({sector,mission})};
}
