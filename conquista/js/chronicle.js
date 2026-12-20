// Un único registro por mutación real. Las simulaciones de la IA y las repeticiones
// no escriben en el archivo. Las descripciones se traducen en el momento de leerlas.
const Chronicle = (() => {
  function add(s,kind,p,i=-1,from=0,n=0,extra=0) {
    if (!s.history || s.simulating) return;
    s.history.push({round:s.round,kind,p,i,from,n,extra});
  }

  function record(s,p,a,previous,count) {
    const k=a.i;
    if (a.fire) add(s,a.fire.type,p,k,previous,count-a.fire.units);
    if (a.bases) {
      const type = Sectors.capital(s,k) ? (Sectors.capital(s,k)===p ? 'recover':'capital') : a.type;
      add(s,type,p,k,previous,a.left,a.total);
    } else if (a.type==='retreat') {
      add(s,'retreat',p,a.from,p,a.amount,k);
    } else {
      add(s,a.type,p,k,previous,a.amount ?? Math.abs(s.units[k]-count));
    }
  }

  function finish(s,reason,p) {
    if (s.over !== null) return;
    s.over=p;
    s.outcome=reason;
    add(s,reason,p,-1,3-p);
  }

  function valid(s) {
    if (s.history===undefined) return !s.rules;
    if (!Array.isArray(s.history)) return false;
    const events=new Set(['start','distress','online','interrupted','legacy','capital','recover','duel','withdrawal','abandoned','surrender','blocked','evacuate',
      'territory','elimination','capitals','limit','ceded','boost','jump','take','combo','occupy','orbit',
      'move','retreat','siege','escape',...Object.keys(Orbital.specs)]);
    return s.history.every((e,k)=>e && events.has(e.kind) &&
      Number.isInteger(e.round) && e.round>0 && e.round<=s.round &&
      (!k || s.history[k-1].round<=e.round) && [1,2].includes(e.p) && [0,1,2].includes(e.from) &&
      Number.isInteger(e.i) && e.i>=-1 && e.i<s.units.length &&
      Number.isInteger(e.n) && Number.isInteger(e.extra));
  }

  function line(s,e,t) {
    const map=Cities.maps[s.level];
    const city=map[e.i]?.name || '';
    const team=p=>p===1?'Autobots':p===2?'Decepticons':t('Neutral','Neutral');
    const captions={
      distress:t('Señal de socorro','Distress beacon'),
      interrupted:t('Rescate interrumpido','Recovery interrupted'),
      online:t('Nave operativa','Back in service'),
      start:t('Inicio de la guerra','War begins'),legacy:t('Partida anterior importada','Previous match imported'),
      capital:t('Capital conquistada','Capital captured'),recover:t('Capital recuperada','Capital recovered'),
      elimination:t('Eliminación','Elimination'),territory:t('Victoria territorial','Territorial victory'),
      limit:t('Victoria por puntos','Score victory'),capitals:t('Control de ambas capitales','Both capitals held'),
      withdrawal:t('Retirada de la flota','Fleet withdrawal'),
      abandoned:t('Victoria por retirada rival','Victory by enemy withdrawal'),
      surrender:t('Rendición','Surrender'),blocked:t('Extracción bloqueada','Evacuation blocked'),
      evacuate:t('Evacuación','Evacuation'),ceded:t('Victoria por rendición','Surrender victory')
    };
    const title=captions[e.kind] || Briefing.verb(e.kind,t);
    const takeover=['take','capital','recover','combo','occupy','jump'].includes(e.kind);
    let note=team(e.p);
    if (e.kind==='start') note=Fronts.objective(s,t);
    else if (takeover) note=team(e.from)+' → '+team(e.p)+' · '+e.extra+t(' enviadas · ',' sent · ')+e.n+t(' en destino',' arrived');
    else if (e.kind==='duel') note='ARK −'+e.n+'  /  NEMESIS −'+e.extra;
    else if (e.kind==='evacuate' || e.kind==='blocked') note+=' · '+e.n+' / '+e.extra+t(' a salvo',' rescued');
    else if (e.kind==='retreat') note+=' → '+map[e.extra]?.name+' · '+e.n;
    else if (e.kind==='surrender' || e.kind==='withdrawal') note+=' · '+e.n+t(' movilizadas',' mobilized');
    else if (e.kind==='intercept') note+=' → '+Orbital.names[3-e.p];
    else if (e.kind==='online') note=Orbital.names[e.p]+t(' · Casco 50 % · Escudo 10 %',' · Hull 50% · Shield 10%');
    else if (['rebuild','interrupted','distress'].includes(e.kind)) note=Orbital.names[e.p];
    else if (e.kind==='repair') note=Orbital.names[e.p];
    else if (e.kind==='legacy') note=t('Se conservan las órdenes disponibles.','Available orders preserved.');
    else if (e.i<0) note+=' · '+t('Victoria','Victory');
    else {
      if (e.from && e.from!==e.p) note+=' → '+team(e.from);
      if (e.n) note+=' · '+e.n+t(' tropas',' troops');
    }
    const show = city && !['repair','intercept'].includes(e.kind);
    return [title+(show?' · '+city:''),note];
  }
  return {add,record,finish,valid,line};
})();
