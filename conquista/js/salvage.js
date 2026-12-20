// Lanzaderas de rescate, balizas, arcos de soldadura y salida de los transportes.
// Todas las posiciones parten de la base o de puntos locales del casco.
const Salvage = (() => {
  const {add,sub,mul,visible,camera} = V;
  const {ramp,pulse} = Flight;
  const tau = Math.PI*2;

  function draw(canvas, view, pose, job, event, now, small) {
    if (!job && !event || !visible(pose.position,view)) return;
    const tools = Optics.tools(canvas);
    const {ctx,w,h,k,glow,puff,streak}=tools;
    const p = pose.side;
    const hue = p===1 ? '#6fdfff' : '#c281ff';
    const contact = p===1 ? '#ffb84f' : '#ff79c9';
    const t = Ships.state.freeze ? 0 : now/1000;
    const u = event?.t || 0;
    const up = event?.kind==='online';
    const work = event && !up;
    // Los auxiliares siguen en su puesto al acabar la orden de despliegue.
    // La salida solo se inicia cuando la nave recupera los motores.
    const arrival = work ? ramp(u,0,.42) : 1;
    const departure = up ? ramp(u,.26,.92) : 0;
    const deployed = !!event || !!job?.started;
    const phase = !deployed ? 0 : work ? ramp(u,.25,.48)*(1-.32*ramp(u,.75,1)) :
      up ? .68*(1-ramp(u,.14,.4)) : .68;
    const at = (x,y,z) => Ships.point(pose,x,y,z);
    const project = v => {
      if (!visible(v,view)) return null;
      const a = Geometry.project(v,view,w,h);
      return [a.x,a.y];
    };
    const reactor = project(at(0,.01,-.21));
    const center = project(pose.position);
    const scale = Math.min(w,h)*view.zoom*.19;
    const base = mul(pose.axis,1.016);
    const s = project(base);
    const beat = Ships.state.freeze ? .75 : .64+.36*Math.cos(4.4*t);
    const beacon = phase ? hue : '#ff803b';
    if (!center) return;
    ctx.save();
    glow(reactor,.4*scale,beacon,.52*beat);
    if (s && !up) {
      const flares = event ? 3 : 1;
      for(let j=0;j<flares;j++) {
        const f=(t*.68+j/3)%1;
        const to=project(add(base,mul(sub(pose.position,base),f)));
        glow(to,7*k,beacon,.65*Math.sin(Math.PI*f));
      }
      glow(s,.25*scale,beacon,.48*beat);
    }
    for (const sign of [-1,1]) {
      const light = project(at(sign*(p===1?.26:.17),.102,-.04));
      glow(light,13*k,beacon,beat);
      if (!deployed || departure>=1) continue;

      const travel = (t*.31+(sign===1 ? .5 : 0))%1;
      const z = .248*Math.sin(t*1.14+sign*1.6);
      const tip = project(at(sign*.091,.08,z));
      const range = 1-arrival+departure;
      const flank = sign*(.608 + .032*Math.sin(t*1.55+sign) + range*.62);
      const height = .265+.041*Math.cos(t*1.8+sign);
      const craft = at(flank,height,z*.57-.12+sign*.09+range*(up?.73:-.66));
      const head = project(craft);
      if (!head || !tip) continue;

      // La separación y el tamaño dependen de la perspectiva del casco.
      // El mínimo conserva las siluetas a la distancia normal del tablero.
      const distance = Math.hypot(head[0]-tip[0],head[1]-tip[1]);
      const size = Math.min(87,Math.max(31,scale*.37),distance*1.13) * (1-.43*range);
      if (size<8) continue;
      const facing = Math.atan2(tip[1]-head[1],tip[0]-head[0]) + sign*Math.PI*departure;
      const opacity = arrival*(1-departure);
      const dx = Math.cos(facing), dy = Math.sin(facing);
      const nose = [head[0]+size*.405*dx, head[1]+size*.405*dy];
      const engine = [head[0]-size*.41*dx, head[1]-size*.41*dy];

      ctx.save();
      ctx.globalCompositeOperation='source-over';
      Transport.draw(ctx,head[0],head[1],size,facing,-.24,1.05+sign*.17,p,opacity);
      ctx.restore();
      glow(engine,size*.28,hue,.78*opacity);
      if (phase<=0) continue;
      const power = phase*(.76+.15*Math.cos(t*31)+.09*beat);
      glow(nose,size*.18,hue,power);
      streak(nose,tip,hue,k*5,.15*power);
      let a=nose;
      for (let j=1; j<=7; j++) {
        const b=Optics.mix(nose,tip,j/7);
        b[1] += j===7?0:k*3.1*Math.sin(t*33+j*2.15);
        streak(a,b,hue,k*2.4,.74*power);
        streak(a,b,'#efffff',k*.88,power);
        a=b;
      }
      glow(tip,34*k,hue,power);
      glow(tip,51*k,contact,power,.061);
      for(let j=0; j<(small?7:16); j++) {
        const age = (travel*8+j*.313)%1;
        const rad = .32*age*scale;
        const q=[tip[0]+rad*sign*Math.cos(j*2.4),tip[1]-rad*Math.sin(j*2.4)+rad*age*.54];
        streak(Optics.mix(tip,q,.72),q,contact,k*1.3,phase*(1-age));
      }
    }
    if (event) {
      const t0 = up ? 1-u : u;
      const plane = (t0-.5)*1.23;
      const light = Math.sin(Math.PI*u);
      const atRing = a => at(.48*Math.cos(a),.31*Math.sin(a),plane);
      for(let j=0;j<52;j++) {
        const a=tau*j/52+u;
        const v=atRing(a);
        if(camera(sub(v,pose.position),view)[2]<0) continue;
        const from=project(v);
        streak(from,project(atRing(a+.106)),hue,k*2.46,.79*light);
        if(j%4===0) glow(from,9*k,hue,.69*light);
      }
    }
    if (up) {
      const thrust = ramp(u,.22,.52)*(1-ramp(u,.72,1));
      for (const x of p===1 ? [-.304,-.147,0,.147,.304] : [-.063,.063]) {
        const socket=project(at(x,-.06,-.46));
        const trail=project(at(x,-.06,-.46-thrust*.48));
        streak(socket,trail,hue,10*k,.39*thrust);
        streak(socket,trail,'#e1fbff',3*k,thrust);
        glow(socket,scale*.33,hue,thrust);
        glow(socket,scale*.76,hue,thrust*.64,.049);
      }
      const flash = pulse(u,.50,.23);
      glow(reactor,scale*1.47,hue,.57*flash);
      glow(reactor,scale*1.77,'#fff5cd',flash,.021);
      for(let j=0;j<12;j++) {
        const age = ramp(u,.23+.015*j,.98);
        const q=project(at(.29*Math.cos(j*2.37)*age,.28*age,-.45-.7*age));
        puff(q,scale*.19*age,j+age*.88,.51*Math.sin(Math.PI*age),false);
      }
    }
    ctx.restore();
  }

  return {draw};
})();
