// Planisferio polar. El centro es el norte. Las líneas de latitud sitúan cada
// fila en su propia órbita y mantienen visibles los dos hemisferios a la vez.
function makeRadar({get, select, focusShip, t}) {
  const $ = id => document.getElementById(id);
  const panel = $('radar');
  const scope = $('scope');
  const ctx = scope.getContext('2d');
  const tau = 2*Math.PI;
  const half = scope.width/2;
  const palette = ['#b2d8ec','#ff8170','#cd97ff'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const grid = document.createElement('canvas');
  const sweep = document.createElement('canvas');
  const contacts = [];
  let nodes = [], advice = [], buttons = [];
  let hover = null, selected = 0, last = -Infinity, mapSize = 0;
  let listed = false;

  function layer(canvas) {
    canvas.width = canvas.height = half*2;
    const c = canvas.getContext('2d');
    c.translate(half,half);
    return c;
  }

  function orbit(c,r,color,width=1,from=0,to=tau) {
    c.beginPath();
    c.strokeStyle=color;
    c.lineWidth=width;
    c.arc(0,0,r,from,to);
    c.stroke();
  }

  function line(c,x,y,u,v,color,width=1) {
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(u,v);
    c.strokeStyle=color;
    c.lineWidth=width;
    c.stroke();
  }

  function locateVector(v) {
    const angle=Math.atan2(v[0],v[2])-1.02-Math.PI/2;
    const latitude=Math.asin(V.clamp((v[1]+1)*.5)*2-1);
    const radius=177-latitude*100;
    return {x:Math.cos(angle)*radius, y:Math.sin(angle)*radius, radius, angle};
  }

  function buildGrid() {
    const c = layer(grid);
    nodes=War.cities.map(city => locateVector(city.xyz));
    mapSize=nodes.length;
    const bg=c.createRadialGradient(0,0,20,0,0,343);
    bg.addColorStop(0,'#082435');
    bg.addColorStop(.7,'#061b2b');
    bg.addColorStop(1,'#040f19');
    c.beginPath();
    c.arc(0,0,341,0,tau);
    c.fillStyle=bg;
    c.fill();

    for (let n=0;n<180;n++) {
      const a=n*tau/180, x=Math.cos(a), y=Math.sin(a);
      const long=n%15===0;
      const r=long?315:n%5===0?324:330;
      if (long) line(c,x*23,y*23,x*310,y*310,'#204256',1);
      line(c,x*r,y*r,x*336,y*336,long?'#b9ffff':'#427185',long?3:1.6);
    }
    for (let k=0;k<4;k++) {
      const a=k*tau/4;
      orbit(c,344,'#67dce4',3,a+.12,a+.59);
      orbit(c,345,'#2c5868',1,a+.61,a+1.49);
    }

    c.setLineDash([2,8]);
    for (let r=30;r<=300;r+=30) orbit(c,r,'#327287',1);
    c.setLineDash([]);
    for (const {i,links} of War.cities) {
      const p=nodes[i];
      if (i%4===0) orbit(c,p.radius,'#35768b',1.8);
      for (const j of links) {
        const q=nodes[j];
        if (j<=i || Math.abs(q.radius-p.radius)<1) continue;
        line(c,p.x,p.y,q.x,q.y,'#326880',3);
      }
    }
    orbit(c,18,'#578da2',2);
    c.textAlign='center';
    c.font='bold 17px monospace';
    c.fillStyle='#aaeaf4';
    c.fillText('N',0,6);
    c.fillText('S',0,354);
    const beam=layer(sweep);
    for(let k=0;k<80;k++) {
      beam.fillStyle='rgba(77,255,220,'+(.34*(1-k/80)**2)+')';
      beam.beginPath();
      beam.moveTo(0,0);
      beam.arc(0,0,313,-k*.011-.012,-k*.011);
      beam.fill();
    }
    line(beam,0,0,314,0,'#adfff2',2.2);
  }

  function drawRoute(path,time) {
    let lastPoint;
    ctx.setLineDash([7,6]);
    ctx.lineDashOffset=-time*.033;
    for (let k=0;k<=48;k++) {
      const point=locateVector(V.sphere(path.start,path.end,k/48));
      if (lastPoint && Math.hypot(lastPoint.x-point.x,lastPoint.y-point.y)<68) {
        line(ctx,lastPoint.x,lastPoint.y,point.x,point.y,'#f1ffff',3);
      }
      lastPoint=point;
    }
    ctx.setLineDash([]);
  }

  function drawCity(i,phase) {
    const s=get(), p=nodes[i], team=s.owner[i], tint=palette[team];
    const echo=V.clamp(1-((phase-p.angle+2*tau)%tau)/1.33);
    ctx.save();
    ctx.translate(p.x,p.y);
    if (echo>.01) {
      ctx.globalAlpha=echo;
      orbit(ctx,18+18*(1-echo),'#75ffeb',3);
      ctx.globalAlpha=1;
    }
    const focus=(hover ?? selected)===i;
    if (focus) {
      for (let j=0;j<4;j++) {
        const a=tau*j/4+phase*.28;
        orbit(ctx,27,'#f2ffff',4,a,a+.88);
      }
    }
    if (Sectors.capital(s,i)) {
      orbit(ctx,25,'#ffc56c',2.45);
      ctx.font='bold 20px monospace';ctx.fillStyle='#ffdc8d';ctx.fillText('★',0,-27);
    }
    if (Orbital.protectedCity(s,i)) orbit(ctx,22,'#60fff8',2.5);
    ctx.beginPath();
    const corners=team?6:4, radius=team?19:21;
    for(let j=0;j<corners;j++) {
      const a=j*tau/corners;
      ctx.lineTo(radius*Math.cos(a),radius*Math.sin(a));
    }
    ctx.closePath();
    ctx.fillStyle=focus?tint:'#06111e';
    ctx.fill();
    ctx.strokeStyle=tint;
    ctx.lineWidth=3;
    ctx.stroke();
    ctx.font='bold 23px monospace';
    ctx.fillStyle=focus?'#04111a':'#ffffff';
    ctx.fillText(s.units[i],0,8);
    if (advice[i]) {
      ctx.fillStyle=advice[i]==='!'?'#ffbf6a':'#71ffcd';
      ctx.font='bold 21px monospace';
      ctx.fillText(advice[i],p.x<0?-28:28,6);
    }
    if (s.damage[i]) line(ctx,-9,16,9,16,'#ffb25d',4);
    ctx.restore();
    contacts.push({x:p.x,y:p.y,i});
  }

  function drawShip(pose,phase) {
    const p=pose.side, s=get(), tint=palette[p];
    if (pose.debris || pose.sortie?.inTransit) return;
    const point=locateVector(pose.axis);
    const {x,y}=point;
    for (const c of War.cities) {
      if (Orbital.covers(s,p,c.i)) {
        const target=nodes[c.i];
        line(ctx,x,y,target.x,target.y,tint+'77',2.3);
      }
    }
    // El triángulo se coloca a un lado si la nave está sobre una guarnición.
    const options=[[0,0],[45,0],[-45,0],[0,46],[0,-46],[57,-31],[-57,31]];
    const [dx,dy]=options.find(([u,v])=>{
      const dist=q=>Math.hypot(q.x-x-u,q.y-y-v);
      return Math.hypot(x+u,y+v)<312 && nodes.every(q=>dist(q)>44) &&
        contacts.every(q=>dist(q)>42);
    }) || [0,0];
    line(ctx,x,y,x+dx,y+dy,tint,2);
    ctx.save();
    ctx.translate(x+dx,y+dy);
    ctx.fillStyle=tint;
    ctx.strokeStyle='#071320';
    ctx.lineWidth=3;
    orbit(ctx,22+4*Math.sin(phase*3),tint+'ac',2);
    ctx.rotate(point.angle+(p===1 ? Math.PI/2 : -Math.PI/2));
    ctx.beginPath();
    ctx.moveTo(0,-18);
    ctx.lineTo(15,14);
    ctx.lineTo(0,8);
    ctx.lineTo(-15,14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    contacts.push({x:x+dx,y:y+dy,i:-p});
  }

  function refreshReadout() {
    const i=hover ?? selected, s=get();
    const side=i<0?-i:s.owner[i];
    const label=i<0?Orbital.names[side]:War.cities[i].name;
    const faction=['Neutral','Autobots','Decepticons'][side];
    const details=i<0 ? t('Escudo ','Shield ')+s.ships[side].shield+'%  ·  '+
      t('Casco ','Hull ')+s.ships[side].hull+'%' :
      faction+'  ·  '+t('Defensa ','Defense ')+Orbital.defence(s,i);
    $('sighting').textContent=label;
    $('sighting').dataset.t=side;
    const rescue = [1,2].find(k=>s.ships[k].recovery && (i===-k || s.ships[k].recovery.sector===i));
    $('echoDetails').textContent=rescue ? Orbital.names[rescue]+t(' · Rescate en ',' · Recovery at ')+
      War.cities[s.ships[rescue].recovery.sector].name : details;
    buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
  }

  function focus(i) {
    if (hover===i) return;
    hover=i;
    refreshReadout();
    last=-Infinity;
  }

  function draw(now,poses,route,selection) {
    if (panel.hidden) return;
    if (selection!==selected) {
      selected=selection;
      refreshReadout();
      last=-Infinity;
    }
    if (now-last<32 || (reduced.matches && last>0)) return;
    last=now;
    const time=reduced.matches?0:now, phase=(time*.00152)%tau;
    ctx.clearRect(0,0,scope.width,scope.height);
    ctx.drawImage(grid,0,0);
    ctx.save();
    ctx.translate(half,half);
    ctx.textAlign='center';
    ctx.save();
    ctx.rotate(phase);
    ctx.drawImage(sweep,-half,-half);
    ctx.restore();
    contacts.length=0;
    for (const pose of poses) drawShip(pose,phase);
    if (route) drawRoute(route,time);
    for (let i=0;i<nodes.length;i++) drawCity(i,phase);
    ctx.restore();
  }

  function locate(id) {
    if (id===null || $('landTab').disabled) return;
    toggle(false);
    if (id<0) focusShip(-id);
    else select(id,true);
  }

  function refresh() {
    if (panel.hidden) return;
    const s=get();
    if (mapSize!==s.owner.length) buildGrid();
    const next={...s,units:s.units.slice(),damage:s.damage.slice()};
    War.beginTurn(next,3-s.side);
    advice=War.cities.map(({i})=>{
      const own=s.owner[i]===s.side;
      const options=War.candidates(own?next:s,own?3-s.side:s.side,i);
      if (!options.some(a=>a.type!=='combo'||(own?!!s.level:s.left>=2))) return '';
      return own?'!':'+';
    });
    $('radarTitle').textContent=t('Radar polar','Polar radar')+'  /  '+s.owner.length;
    $('radarNote').textContent=t('! Amenaza   + Captura   ▲ Nave','! Threat   + Capture   ▲ Ship');
    $('radarCities').textContent='';
    buttons=War.cities.map(({i,name})=>{
      const b=document.createElement('button');
      b.dataset.t=s.owner[i];
      b.textContent=(Sectors.capital(s,i)?'★ ':'')+name+'  '+s.units[i];
      b.onclick=()=>locate(i);
      b.onmouseenter=b.onfocus=()=>focus(i);
      b.onmouseleave=b.onblur=()=>focus(null);
      $('radarCities').append(b);
      return b;
    });
    refreshReadout();
    last=-Infinity;
  }

  function toggle(open) {
    panel.hidden=!open;
    $('scan').setAttribute('aria-pressed',String(open));
    hover=null;
    if (open) {
      SFX.play('scan');
      refresh();
    }
  }

  function nearest(event) {
    const rect=scope.getBoundingClientRect();
    const x=(event.clientX-rect.left)*scope.width/rect.width-half;
    const y=(event.clientY-rect.top)*scope.height/rect.height-half;
    let found=null, distance=35;
    for (const q of contacts) {
      const d=Math.hypot(q.x-x,q.y-y);
      if (d<distance) {found=q.i;distance=d;}
    }
    return found;
  }

  scope.onpointermove=e=>focus(nearest(e));
  scope.onpointerleave=()=>focus(null);
  scope.onclick=e=>locate(nearest(e));
  $('radarSize').onclick=()=>{
    listed=!listed;
    panel.classList.toggle('listed',listed);
    $('radarSize').setAttribute('aria-pressed',String(listed));
    $('radarSize').textContent=listed?'◎':'☷';
    last=-Infinity;
  };
  $('radarClose').onclick=()=>toggle(false);
  $('scan').onclick=()=>toggle(panel.hidden);
  return {draw,refresh,toggle};
}
