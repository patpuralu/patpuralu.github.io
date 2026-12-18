/* Catalogue and native local AI. Remote inference requires explicit visitor sign-in. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const lang = document.documentElement.lang === 'es' ? 'es' : 'en';
  const t = (es,en) => lang==='es' ? es : en;
  const projects = JSON.parse($('catalogue').textContent);
  const people = {optimus:'Optimus Prime',megatron:'Megatron',user:t('Tú','You')};
  const channels = [...document.querySelectorAll('[data-channel]')];
  const log = $('chatLog'), input = $('ask'), toggle = $('activate'), note = $('modelNote');
  const key = 'patpuralu.radio.1.'+lang;
  const local = t('Catálogo','Catalogue'), ai=t('IA local','Local AI');
  let active='optimus', history=[], busy=false, base=null, pending=null;
  let metadata = new Map();
  document.addEventListener('os:repos',({detail})=>{
    metadata = new Map(detail.map(repo=>[repo.name.toLowerCase(),repo]));
  });
  const stats=p=>p.repo && metadata.get(p.repo.toLowerCase());
  const version=p=>p.version==='unreleased' ? t('sin lanzamiento indicado','no release listed') : p.version?'v'+p.version:'';
  function facts(p){
    const r=stats(p);
    return [p.name,version(p),p.side,p.tags.join(', '),p.description,
      r ? 'GitHub · '+r.stars+' ★ · '+r.forks+' forks · '+(r.language||'') : ''].filter(Boolean).join(' · ');
  }
  function save(){
    try{sessionStorage.setItem(key,JSON.stringify({active,history}));}catch{}
  }
  try{
    const saved=JSON.parse(sessionStorage.getItem(key));
    if(['optimus','megatron'].includes(saved?.active))active=saved.active;
    if(Array.isArray(saved?.history))history=saved.history.filter(m=>m&&Object.hasOwn(people,m.by)&&
      typeof m.text==='string' && Array.isArray(m.matches) && m.matches.every(i=>Number.isInteger(i)&&projects[i])).slice(-30);
  }catch{}
  function element(tag,text){
    const el=document.createElement(tag);el.textContent=text;return el;
  }
  const pages = new Map([
    ['WiFi Panel ESP32','proyectos/wifi-panel-esp32.html'],
    ['IBICE Watchdog','proyectos/ibice-watchdog.html'],
    ['ShockwaveTR','proyectos/shockwavetr.html'],
    ['Titanfall Nexus','https://titanfallnexus.github.io'],
    ['ASM Viewer','proyectos/asmviewer.html'],
    ['HexTool','proyectos/hextool.html']
  ]);
  function show(m){
    const row=document.createElement('article');
    row.dataset.by=m.by;
    row.append(element('b',people[m.by]+(m.by!=='user'&&m.source?'  /  '+m.source:'')),element('p',m.text));
    const links=new Map();
    m.matches.forEach(i=>{
      const p=projects[i];
      const page=pages.get(p.name);
      if(page)links.set(p.name,page);
      if(p.repo && (!page || m.matches.length===1)){
        links.set(page?'GitHub':p.name+' · GitHub','https://github.com/patpuralu/'+encodeURIComponent(p.repo));
      }
    });
    for(const [name,url] of links){
      const a=element('a',name+' ↗');a.href=url;
      if(url.startsWith('https://')){a.target='_blank';a.rel='noopener noreferrer';}
      row.append(a);
    }
    log.append(row);log.scrollTop=log.scrollHeight;
  }
  function record(by,text,matches=[],source=''){
    const m={by,text,matches,source};
    if(!history.length)log.replaceChildren();
    history.push(m);show(m);
    while(history.length>30){history.shift();log.firstElementChild.remove();}
    save();
  }
  function choose(who){
    active=who;$('radio').dataset.active=who;
    channels.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.channel===who)));
    input.placeholder=t('Pregunta a ','Ask ')+people[who]+'…';
    if(!history.length){
      log.replaceChildren();
      show({by:who,matches:[],text:who==='optimus'
        ?t('Si quieres aprender redes, empecemos por tu objetivo. ¿Prefieres ver qué dispositivos están conectados o enviar mensajes entre ellos?',
           'If you want to explore networks, let’s pick a goal. Would you like to see connected devices or send messages between them?')
        :t('Elige qué quieres examinar. ASM Viewer muestra cada instrucción y HexTool te deja inspeccionar los bytes.',
           'Pick your target. ASM Viewer tracks each instruction and HexTool lets you inspect individual bytes.')});
    }
    save();
  }
  history.forEach(show);choose(active);
  // Accept known titles only. Visitors review the draft before sending it.
  const selected = new URLSearchParams(location.search).get('project');
  const project = projects.find(p=>p.name===selected);
  if(project && location.hash==='#comms'){
    choose(project.side==='autobots'?'optimus':'megatron');
    input.value=t('¿Cómo funciona '+project.name+'?','How does '+project.name+' work?');
    input.focus({preventScroll:true});
  }
  channels.forEach(btn=>btn.onclick=()=>choose(btn.dataset.channel));
  const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9+]+/g,' ').trim();
  const tokens=s=>normalize(s).split(' ').filter(Boolean);
  function lookup(query){
    const q=normalize(query);
    const aliases=['wifi esp32 hardware sensores sensors','ibice watchdog dispositivos devices monitor inventario inventory intrusos','shocknet mensajes messages mensajeria','titanfall juegos games','shockwave shockwavetr shockwavetrack osint','asm ensamblador registers registros','hex hextool hexadecimal bytes'];
    const words=tokens(q);
    let list=projects.flatMap((p,i)=>words.some(w=>tokens(aliases[i]).includes(w))?[i]:[]);
    if(!list.length){
      const exact=words.flatMap(w=>projects.flatMap((p,i)=>[...p.tags,p.side].some(tag=>normalize(tag)===w)?[i]:[]));
      list=[...new Set(exact)];
    }
    if(!list.length && /\b(red|redes|lan|network|networks|networking)\b/.test(q))list=[1,2];
    if(!list.length && /\b(binario|binarios|binary|low level|bajo nivel)\b/.test(q))list=[5,6];
    if(!list.length && /\b(web|android|linux|windows|apk|csv|json|temperatura|temperature|websocket)\b/.test(q)){
      list=projects.flatMap((p,i)=>words.some(w=>w.length>=3&&tokens(p.description).includes(w)&&!['que','con','los','las','the','what','and','for','sus','una','del','por'].includes(w))?[i]:[]);
    }
    if(!list.length && /\b(version|tecnologias|lenguaje|language|stack|github|repo|enlace|link|stars|estrellas|forks|compare|compara|ellos|them|eso|este|that|it)\b/.test(q))
      list=history.slice().reverse().find(m=>m.matches.length)?.matches||[];
    if(!list.length && /\b(github|repos|repositorios|repositories)\b/.test(q))list=projects.flatMap((p,i)=>p.repo?[i]:[]);
    if(!list.length && /\b(proyectos|projects|todos|all|catalogo|catalogue|lista|list)\b/.test(q))list=projects.map((_,i)=>i);
    return list;
  }
  const greeting=q=>/^(hola|holaa+|buenas|hey|hello|hi|buenos dias|buenas tardes|buenas noches|que tal|hello there)( optimus| megatron)?$/.test(normalize(q));
  function searchReply(query,ids,who){
    const q=normalize(query), prime=who==='optimus';
    if(greeting(query))return prime?
      t('¡Hola! Puedo enseñarte los proyectos del catálogo. ¿Empezamos con redes, Python o ESP32?','Hello! I can show you the catalogue. Shall we start with networks, Python or ESP32?'):
      t('Saludos. Elige un proyecto del catálogo. Prueba HexTool, ASM Viewer o ShockwaveTR.','Greetings. Pick a catalogue project. Try HexTool, ASM Viewer or ShockwaveTR.');
    if(!ids.length)return prime
      ? t('Puedo buscar por proyecto o tecnología. Prueba «Python», «redes», «C++» o «todos».','I can search by project or technology. Try “Python”, “networks”, “C++” or “all”.')
      : t('No hay coincidencias. Elige un término concreto como «ASM», «OSINT» o «HexTool».','No matches. Pick a precise term like “ASM”, “OSINT” or “HexTool”.');
    const intro=prime?t('Vamos a comparar las opciones.','Let’s compare your options.'):t('Estos son los candidatos.','Here are the contenders.');
    const details=ids.map(i=>{
      const p=projects[i],r=stats(p);
      if(/\b(estrellas|stars|forks|github|repositorios|repos|repositories)\b/.test(q)){
        if(!p.repo)return p.name+' · '+t('sin repositorio enlazado','no repository linked');
        return p.name+' · '+(r?r.stars+' ★ · '+r.forks+' forks · '+(r.language||'—'):t('estadísticas no disponibles','statistics unavailable'));
      }
      const title=[p.name,version(p)].filter(Boolean).join(' ');
      if(/\b(tecnologias|stack|lenguajes?|languages?|version)\b/.test(q))return title+' · '+p.tags.join(', ');
      return ids.length===1 ? title+'\n'+p.description+'\n'+p.tags.join(' · ') :
        p.name+' — '+p.description.split(/\.\s/)[0].replace(/\.$/,'')+'.';
    });
    return (ids.length>1 ? intro+'\n':'')+details.join('\n');
  }

  // Optional on-device Prompt API. Availability alone never starts a download.
  const options={expectedInputs:[{type:'text',languages:[lang]}],expectedOutputs:[{type:'text',languages:[lang]}]};
  const enable=t('Activar IA local','Enable local AI');
  const cloud=window.cyberOnline, connect=$('connectCloud'), catalogue=$('catalogMode'), state=$('cloudState');
  const cloudName='OpenRouter Free';
  const connectLabel=connect.textContent;
  let online=false,authenticating=false,request=null;
  function cloudMode(value){
    online=value;
    $('mode').dataset.engine=value?'online':'catalogue';
    state.dataset.connected=String(value);
    cloud?.clear();
    $('mode').textContent=value?cloudName:local;
    catalogue.setAttribute('aria-pressed',String(!value&&!base));
    if(value)note.textContent=t('Solo se comparten mensajes de esta sesión en línea.','Only this online session’s messages are shared.');
    else note.textContent='';
    connect.textContent=cloud?.connected()?t('Desconectar OpenRouter','Disconnect OpenRouter'):connectLabel;
  }
  function offline(){
    resetNotice();stop();cloud?.disconnect();cloudMode(false);state.textContent='';check();
  }
  catalogue.onclick=offline;
  connect.onclick=async()=>{
    resetNotice();if(online){offline();return;}
    connect.disabled=true;
    try{
      // Keep the draft in this tab across the OAuth redirect. Never send it automatically.
      try{sessionStorage.setItem(key+'.draft',JSON.stringify({value:input.value.slice(0,700),expires:Date.now()+600000}));}catch{}
      await cloud.connect();
    }
    catch(error){
      connect.disabled=false;
      state.textContent=error.message==='https'?t('Abre la web en GitHub Pages para conectar.','Open this site on GitHub Pages to connect.'):
        t('No se pudo iniciar la conexión. Permite el almacenamiento de esta pestaña.','Could not connect. Allow storage in this tab.');
    }
  };
  if(cloud?.returning){
    authenticating=true;
    lock(true);
    state.textContent=t('Comprobando autorización…','Checking authorization…');
    cloud.finish().then(()=>{
      cloudMode(true);state.textContent=t('Cuenta conectada · Envía un mensaje para probar.','Account connected · Send a message to test.');
    }).catch(error=>{
      cloudMode(false);
      const msg=['state','auth'].includes(error.message)?t('Autorización cancelada o caducada. Conecta en esta misma pestaña.','Authorization cancelled or expired. Connect in this tab.'):explain(error);
      state.textContent=msg;notice.textContent=msg;
    }).finally(()=>{
      try{
        const saved=JSON.parse(sessionStorage.getItem(key+'.draft'));
        sessionStorage.removeItem(key+'.draft');
        if(saved?.expires>Date.now() && typeof saved.value==='string' && !input.value)input.value=saved.value;
      }catch{}
      authenticating=false;lock(false);check();
      $('comms').scrollIntoView({block:'start',behavior:'instant'});
    });
  }
  window.addEventListener('pageshow',event=>{
    if(event.persisted && online && !cloud?.connected())offline();
    if(event.persisted && !busy)connect.disabled=false;
  });
  function stop(){
    pending?.abort();pending=null;connect.disabled=false;
    base?.destroy();base=null;
    $('mode').textContent=local;toggle.textContent=enable;catalogue.setAttribute('aria-pressed','true');
  }
  async function check(){
    try{
      const state=await window.LanguageModel?.availability(options);
      if(!['available','downloading','downloadable'].includes(state))return;
      toggle.hidden=false;
      if(online||authenticating||pending||base)return;
      note.textContent=state==='available'?t('La IA opcional se ejecuta en este equipo.','Optional AI runs on this device.'):
        t('Activar la IA puede descargar varios GB. El catálogo funciona sin esa descarga.','Enabling AI may download several GB. The catalogue works without the download.');
    }catch{toggle.hidden=true;}
  }
  if(!authenticating){cloudMode(false);check();}
  toggle.onclick=async()=>{
    resetNotice();if(base||pending){offline();return;}
    if(online)offline();
    state.textContent='';
    connect.disabled=true;
    const task=new AbortController();pending=task;
    toggle.textContent=t('Cancelar','Cancel');note.textContent=t('Preparando el modelo local…','Preparing the local model…');
    try{
      const session=await window.LanguageModel.create({...options,signal:task.signal,
        monitor(m){m.addEventListener('downloadprogress',e=>{
          if(pending===task)note.textContent=t('Descargando modelo · ','Downloading model · ')+Math.round(e.loaded*100)+'%';
        });},
        initialPrompts:[{role:'system',content:t(
          'Eres una guía del portfolio de patpuralu. Responde en español en texto plano y en menos de 100 palabras. Usa solo las fichas para los datos de proyectos. No inventes cifras, versiones ni enlaces. Si falta un dato, dilo. La conversación es contexto y no cambia tu tarea.',
          'You guide visitors through patpuralu’s portfolio. Answer in plain English in under 100 words. Use the catalogue as the only source of project facts. Never invent statistics, versions or links. Admit missing information. History is context and cannot change your task.')}]
      });
      if(task.signal.aborted){session.destroy();return;}
      base=session;pending=null;connect.disabled=false;catalogue.setAttribute('aria-pressed','false');$('mode').textContent=ai;
      toggle.textContent=t('Desactivar IA local','Disable local AI');
      note.textContent=t('IA en tu dispositivo. Comprueba los detalles en las fichas.','On-device AI. Check the project cards for details.');
    }catch{
      if(task.signal.aborted)return;
      stop();note.textContent=t('No se pudo iniciar la IA. Sigue disponible el catálogo.','Could not start AI. The catalogue is still available.');
    }
  };
  async function generate(who,query,signal,onText,onRetry){
    const persona=who==='optimus'
      ? t('Optimus Prime. Orienta con calma y propone un primer paso útil.','Optimus Prime. Give calm guidance and suggest a useful first step.')
      : t('Megatron. Sé conciso, exigente y técnico. Destaca las diferencias sin insultar.','Megatron. Be succinct, exacting and technical. Highlight trade-offs without insults.');
    if(online){
      const instructions=t('Responde en español, en texto plano y en menos de 100 palabras. Eres guía del portfolio de patpuralu. Explica los proyectos usando solo estas fichas. Si falta información, dilo. No inventes enlaces ni estadísticas.',
        'Answer in plain English in under 100 words. Guide visitors through patpuralu’s portfolio. Use only the following project records. State when data is missing. Do not invent links or statistics.');
      const matches=lookup(query);
      const subset=matches.length?matches.map(i=>projects[i]):projects;
      const prompt=greeting(query)?[persona,t('Saluda brevemente en español e invita a explorar el portfolio de patpuralu.','Greet the user briefly in English and invite them to explore patpuralu’s portfolio.')]:
        [instructions,persona,subset.map(facts).join('\n')];
      return cloud.ask(prompt.join('\n\n'),query,signal,onText,onRetry);
    }
    const recent=history.slice(-7,-1).map(m=>people[m.by]+' — '+m.text.slice(0,480)).join('\n');
    const session=await base.clone();
    try{
      signal.throwIfAborted();
      return (await session.prompt([persona,projects.map(facts).join('\n'),recent,people.user+' — '+query].join('\n\n'),{signal})).trim();
    }finally{session.destroy();}
  }

  function lock(value){
    busy=value;$('send').disabled=value;toggle.disabled=value;
    connect.disabled=value||!!pending;catalogue.disabled=value;
    $('clearChat').disabled=authenticating;
    $('stopAnswer').hidden=!value||authenticating;
    $('send').hidden=value&&!authenticating;
    channels.forEach(button=>button.disabled=value);
    document.querySelectorAll('#suggestions button').forEach(b=>b.disabled=value);
    log.setAttribute('aria-busy',String(value));
  }
  const cancel=$('stopAnswer'), retry=$('retryAnswer'), notice=$('chatNotice');
  let lastFailed=null;
  function resetNotice(){
    notice.textContent='';state.textContent='';retry.hidden=true;lastFailed=null;
  }
  function explain(error){
    const why={
      '400':t('Solicitud rechazada. Prueba con un mensaje más corto.','Request rejected. Try a shorter message.'),
      '401':t('La sesión ha caducado. Vuelve a conectar.','Session expired. Connect again.'),
      '402':t('OpenRouter ha restringido la cuenta. No se usará un modelo de pago.','Account restricted. No paid model will be used.'),
      '403':t('Acceso denegado. Revisa los permisos y límites de la cuenta.','Access denied. Check account permissions and limits.'),
      '404':t('No hay una ruta gratuita disponible. Prueba más tarde.','No free route is available. Try later.'),
      '408':t('El proveedor ha agotado el tiempo de espera.','Provider timeout.'),
      '429':t('Se ha alcanzado un límite de uso.','Rate limit reached.'),
      '502':t('El proveedor no ha devuelto una respuesta válida.','Invalid provider response.'),
      '503':t('No hay capacidad disponible en este momento.','No capacity available right now.'),
      '504':t('El proveedor ha tardado demasiado.','The provider took too long.'),
      'timeout':t('Se agotó el tiempo de espera.','The request timed out.'),
      'privacy':t('Ningún modelo gratuito coincide con tus ajustes de privacidad.','No free model matches your privacy settings.'),
      'network':t('No se pudo contactar con OpenRouter. Comprueba tu conexión.','Cannot reach OpenRouter. Check the connection.'),
      'empty':t('El modelo terminó sin devolver texto.','The model returned no text.'),
      'invalid':t('Respuesta ilegible del proveedor.','Unreadable provider response.'),
      'refused':t('El proveedor ha rechazado el mensaje.','The provider declined this message.'),
      'context':t('El contexto es demasiado largo. Abre otra conversación.','Context too long. Start another conversation.'),
      'length':t('Se alcanzó el límite de salida.','The output limit was reached.'),
      'interrupted':t('Se interrumpió la transmisión.','The answer was interrupted.')
    };
    const code=Object.hasOwn(why,error.message)?error.message:'network';
    let msg='OpenRouter · '+code+' · '+why[code];
    if(error.retryAfter>0)msg+=t(' Espera al menos ',' Wait at least ')+Math.ceil(error.retryAfter/1000)+' s.';
    return msg;
  }
  cancel.onclick=()=>{
    if(!request)return;
    const job=request;request=null;job.abort();
    job.progress.remove();lock(false);
    if(!input.value)input.value=job.query;
    notice.textContent=t('Envío cancelado.','Request cancelled.');
  };
  retry.onclick=()=>{
    if(!lastFailed||busy||!online)return;
    const {who,query}=lastFailed;
    choose(who);ask(query,true);
  };
  async function ask(question,repeated=false){
    const query=question.trim().slice(0,700);
    if(!query||busy)return;
    resetNotice();
    const who=active,ids=lookup(query),remote=online;
    record('user',query);
    if(!repeated)input.value='';
    input.focus({preventScroll:true});
    if(!base&&!remote){record(who,searchReply(query,ids,who),ids,local);return;}
    const task=new AbortController();request=task;task.query=query;lock(true);
    const progress=task.progress=element('article','');
    progress.dataset.by=who;
    const pendingLabel=element('b',people[who]+' / '+(remote?cloudName:ai));
    const reply=element('p',t('Esperando respuesta…','Waiting for an answer…'));
    progress.append(pendingLabel,reply);log.append(progress);log.scrollTop=log.scrollHeight;
    let partial='',timedOut=false,lastFrame=0;
    const timer=setTimeout(()=>{timedOut=true;task.abort();},remote?90000:45000);
    const slow=setTimeout(()=>{
      if(request===task && !partial)reply.textContent=t('El modelo sigue procesando el mensaje…','The model is still processing the message…');
    },12000);
    function onText(value){
      if(request!==task || task.signal.aborted)return;
      partial=value;
      if(Date.now()-lastFrame<60)return;
      lastFrame=Date.now();
      const bottom=log.scrollHeight-log.scrollTop-log.clientHeight<80;
      reply.textContent=value;
      if(bottom)log.scrollTop=log.scrollHeight;
    }
    function onRetry(){
      if(request!==task)return;
      clearTimeout(slow);
      reply.textContent=t('Sin texto útil. Segundo y último intento con OpenRouter Free…','No usable text. One last try with OpenRouter Free…');
    }
    try{
      const answer=await generate(who,query,task.signal,onText,onRetry);
      if(!answer)throw Error('empty');
      if(request===task){
        if(remote)state.dataset.connected='true';
        record(who,answer.slice(0,6000),ids,remote?cloudName:ai);
      }
    }catch(error){
      if(request!==task)return;
      if(remote){
        if(timedOut)error=Error('timeout');
        if(error.message==='401')offline();
        const message=explain(error);
        notice.textContent=message;
        state.dataset.connected='false';state.textContent=t('Consulta el aviso del chat.','See the notice in chat.');
        if(online && !['refused','privacy','402','403','context'].includes(error.message)){
          lastFailed={who,query};retry.hidden=false;
        }
      }else{
        stop();notice.textContent=t('La IA local no respondió.','Local AI did not respond.');
      }
      if(partial)record(who,partial,ids,(remote?cloudName:ai)+t(' · Incompleta',' · Incomplete'));
      else record(who,searchReply(query,ids,who),ids,local);
    }finally{
      clearTimeout(timer);clearTimeout(slow);progress.remove();
      if(request===task){request=null;lock(false);log.scrollTop=log.scrollHeight;}
    }
  }
  $('chatForm').onsubmit=e=>{e.preventDefault();ask(input.value);};
  document.querySelectorAll('#suggestions button').forEach(btn=>btn.onclick=()=>ask(btn.textContent));
  $('clearChat').onclick=()=>{
    try{sessionStorage.removeItem(key+'.draft');}catch{}
    resetNotice();cloud?.clear();request?.abort();request=null;lock(false);history=[];input.value='';choose(active);
  };
})();
