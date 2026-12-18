/* Public repository analytics, no credentials. UTC keeps daily and monthly bins consistent. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const panel=$('analytics');
  if(!panel)return;
  const es=document.documentElement.lang==='es', locale=es?'es-ES':'en-GB';
  const t=(a,b)=>es?a:b;
  const day=86400000, owner='patpuralu', root='patpuralu.github.io';
  const excluded=new Set(['ibiceos','obsidian-xmind','hotel-azariel']);
  const select=$('insRepo'), retry=$('insRefresh'), status=$('insStatus');
  const shortMonth=new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'});
  const longDay=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const fmt=n=>n.toLocaleString(locale);
  const label=n=>fmt(n)+(n===1?' commit':' commits');
  const el=(name,value)=>{const node=document.createElement(name);if(value!==undefined)node.textContent=value;return node;};
  let visible=false,controller,active='',profileReady=false,lastPush;
  const cache=new Map();
  function languages(rows){
    const target=$('insLanguages');
    const groups=new Map();
    for(const repo of rows){
      const name=repo.language||t('Sin clasificar','Unclassified');
      groups.set(name,(groups.get(name)||0)+1);
    }
    const colors=['var(--signal)','#6be5de','#f7bc63','#8faaff','#e9a1dc','#b1c5db'];
    target.replaceChildren();
    [...groups].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).forEach(([name,count],i)=>{
      const row=el('div'), head=el('div'),track=el('div'),bar=el('i');
      const percent=count/rows.length;
      head.append(el('span',name),el('b',fmt(count)+' · '+Math.round(percent*100)+'%'));
      bar.style.width=percent*100+'%';bar.style.background=colors[i%colors.length];track.append(bar);
      row.append(head,track);target.append(row);
    });
    $('insLangNote').textContent=rows.length?
      t('Lenguaje principal de cada repositorio público propio incluido. Total de repositorios: ','Primary language of each included public repository. Repository count: ')+rows.length+'.':
      t('Sin datos del perfil. Pulsa ↻ para reintentar.','No profile data. Press ↻ to retry.');
  }
  document.addEventListener('os:repos',event=>{
    const rows=event.detail.filter(r=>r&&!r.private&&!r.fork&&typeof r.name==='string'&&/^[\w.-]+$/.test(r.name)&&!excluded.has(r.name.toLowerCase()));
    profileReady=!!rows.length;
    languages(rows);
    if(!rows.length)return;
    const previous=select.value;
    select.replaceChildren();
    const names=[...new Set([root,...rows.map(r=>r.name).sort((a,b)=>a.localeCompare(b))])];
    for(const name of names){const opt=el('option',name);opt.value=name;select.append(opt);}
    select.value=names.includes(previous)?previous:root;
    const stamp=rows.find(r=>r.name===select.value)?.pushed;
    const changed=active===select.value && lastPush && stamp && stamp!==lastPush;
    lastPush=stamp;
    if(visible && (changed||active!==select.value))load(Boolean(changed));
  });

  function bins(dates,now){
    const today=Math.floor(now/day)*day, d=new Date(today);
    const months=Array.from({length:6},(_,i)=>({date:Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-5+i,1),count:0}));
    const days=Array.from({length:84},(_,i)=>({date:today-(83-i)*day,count:0}));
    for(const time of dates){
      if(time<months[0].date||time>now)continue;
      const date=new Date(time);
      const offset=(d.getUTCFullYear()-date.getUTCFullYear())*12+d.getUTCMonth()-date.getUTCMonth();
      if(offset>=0&&offset<6)months[5-offset].count++;
      const index=Math.floor((time-days[0].date)/day);
      if(index>=0&&index<84)days[index].count++;
    }
    return {days,months};
  }

  function render(data){
    const {days,months}=bins(data.dates,data.now);
    const peak=Math.max(1,...months.map(m=>m.count));
    const total=months.reduce((sum,m)=>sum+m.count,0);
    $('insTotal').textContent=(data.partial?'≥ ':'')+fmt(total);
    const chart=$('insMonths');chart.replaceChildren();
    months.forEach(({date,count},i)=>{
      const bar=el('div'),column=el('div'),fill=el('i');
      fill.style.height=count*100/peak+'%';
      column.append(fill);bar.append(el('b',fmt(count)),column,el('span',shortMonth.format(date)));
      bar.title=shortMonth.format(date)+' '+new Date(date).getUTCFullYear()+' · '+label(count);
      if(i===5)bar.className='current';
      chart.append(bar);
    });
    const high=Math.max(1,...days.map(d=>d.count));
    const heat=$('insHeat');heat.replaceChildren();
    const cells=[];
    function point(index){
      const cell=days[index];
      $('insDay').textContent=longDay.format(cell.date)+' · '+label(cell.count);
      cells.forEach((c,i)=>{c.tabIndex=i===index?0:-1;c.setAttribute('aria-pressed',String(i===index));});
    }
    days.forEach(({date,count},index)=>{
      const cell=el('button');cell.type='button';
      cell.title=longDay.format(date)+' · '+label(count);cell.setAttribute('aria-label',cell.title);
      cell.dataset.level=count?String(Math.ceil(4*Math.sqrt(count/high))):'0';
      cell.onclick=cell.onfocus=()=>point(index);
      cell.onkeydown=e=>{
        const offset={ArrowLeft:-7,ArrowRight:7,ArrowUp:-1,ArrowDown:1,Home:-index,End:83-index}[e.key];
        if(typeof offset==='number'){e.preventDefault();cells[Math.max(0,Math.min(index+offset,83))].focus();}
      };
      cells.push(cell);heat.append(cell);
    });
    const latest=days.map(x=>x.count>0).lastIndexOf(true);
    point(latest<0?83:latest);
    status.textContent=(data.partial?t('Muestra parcial. Solo se incluyen los commits recuperados. ','Partial sample. Only retrieved commits are included. '):'')+
      t('Rama predeterminada · Mes actual en curso · UTC','Default branch · Current month to date · UTC');
  }

  async function load(force=false){
    const name=select.value;
    if(!name||excluded.has(name.toLowerCase())||!/^[\w.-]+$/.test(name))return;
    controller?.abort();
    const job=controller=new AbortController(),now=Date.now();
    const selected=encodeURIComponent(name), previous=cache.get(name);
    active=name;
    $('insSource').href='https://github.com/'+owner+'/'+selected+'/commits/';
    if(!force && previous && now-previous.now<600000){
      render(previous);retry.disabled=false;return;
    }
    $('insMonths').replaceChildren();$('insHeat').replaceChildren();$('insDay').textContent='';
    $('insTotal').textContent='—';retry.disabled=true;
    status.textContent=t('Consultando commits…','Loading commits…');
    const since=new Date(bins([],now).months[0].date-1000).toISOString();
    const dates=new Map();
    let partial=false,limited=false;
    const timer=setTimeout(()=>job.abort(),22000);
    try{
      // Cap downloads and mark truncated histories instead of reporting them as totals.
      for(let page=1;page<=4;page++){
        const query=new URLSearchParams({since,until:new Date(now).toISOString(),per_page:'100',page:String(page)});
        const res=await fetch('https://api.github.com/repos/'+owner+'/'+selected+'/commits?'+query,
          {signal:job.signal,credentials:'omit',headers:{Accept:'application/vnd.github+json'}});
        if(res.status===409&&page===1)break;
        if(!res.ok){limited=res.status===429||res.status===403;throw Error('GitHub');}
        const rows=await res.json();
        if(!Array.isArray(rows))throw Error('commits');
        for(const row of rows){
          const stamp=Date.parse(row.commit?.committer?.date||row.commit?.author?.date);
          if(row.sha && Number.isFinite(stamp))dates.set(row.sha,stamp);else partial=true;
        }
        const link=res.headers.get('link');
        if(rows.length<100 || (link&&!link.includes('rel="next"')))break;
        if(page===4)partial=true;
      }
      if(controller!==job)return;
      const data={dates:[...dates.values()],now,partial};
      cache.set(name,data);render(data);
    }catch{
      if(controller!==job)return;
      if(previous)render(previous);
      else if(dates.size)render({dates:[...dates.values()],now,partial:true});
      status.textContent=(previous?t('Datos anteriores. ','Previous data. '):dates.size?t('Datos parciales. ','Partial data. '):'')+
        (limited?t('GitHub ha limitado el acceso. Prueba más tarde.','GitHub access is limited. Try later.'):t('No se pudo actualizar el historial. Pulsa ↻ para reintentar.','Could not update history. Press ↻ to retry.'));
    }finally{
      clearTimeout(timer);
      if(controller===job)retry.disabled=false;
    }
  }
  select.onchange=()=>{lastPush=null;load();};
  retry.onclick=()=>{if(!profileReady)document.dispatchEvent(new CustomEvent('os:reload-profile'));load(true);};
  function start(){if(visible)return;visible=true;load();}
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){observer.disconnect();start();}
    },{rootMargin:'180px'});
    observer.observe(panel);
  }else start();
})();
