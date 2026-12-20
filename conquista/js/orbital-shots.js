// Montaje de la órbita. Las tomas leen el resultado del motor; no causan daño.
const OrbitalShots = (() => {
  const {color,mix,random} = Optics;
  const {ramp,pulse} = Flight;
  const {clamp} = V;
  const tau=Math.PI*2;

  // Una única descarga en cuatro planos. Los tiempos se expresan en segundos.
  // El mismo guion genera el vídeo local y dibuja en directo si falta el códec.
  function duel(canvas, scene, t) {
    const {ctx,w,h,k,sky,vessel,glow,streak,blast,puff} = Optics.tools(canvas);
    const opening = t < 1.48;
    const reverse = t >= 1.48 && t < 2.45;
    const closeHit = t >= 3.94 && t < 5.18;
    const wide = !opening && !reverse && !closeHit;
    const impact = pulse(t,3.37,.25) + .92*pulse(t,3.59,.23) + .66*pulse(t,3.98,.2);
    const recoil = pulse(t,2.68,.17) + pulse(t,2.89,.16);
    const settle = ramp(t,3.75,6.65);
    const quake = k*(impact*7 + recoil*2);
    const shakeX = quake*Math.sin(t*84);
    const shakeY = quake*Math.sin(t*65);
    const sun = opening ? .23-.14*t : reverse ? -.21 : closeHit ? .155 : -.086+.025*(t-3);
    const sunX = opening ? .59 : reverse ? .175 : closeHit ? .89 : .594;
    sky(t, sun, sunX);
    OrbitalYard.orbit(Optics.tools(canvas), t, sun, sunX);

    // Siluetas de restos a distintas distancias de la cámara.
    function debris(front) {
      const drift = opening ? t*.37 : reverse ? -.24*t : t*.056;
      for (let i=0; i<(front ? 21 : 110); i++) {
        const seed = i + (front ? 771 : 265);
        const d = random(seed+87);
        const x = w*((3+random(seed) - drift*(.2+.65*d)*(front ? 1.7 : .22))%1);
        const y = h*(random(seed+41)+.022*t*(d-.45));
        if (front && y > .2*h && y < .78*h) continue;
        const size = k*(front ? 2+15*d*d : .45+3*d*d);
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(seed + t*(.19+d));
        ctx.fillStyle = '#070a14';
        ctx.beginPath();
        ctx.moveTo(-size,0);
        ctx.lineTo(-.24*size,-.49*size);
        ctx.lineTo(.96*size,-size*.24);
        ctx.lineTo(.42*size,.44*size);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = i%5 ? '#566381' : '#f8ae69';
        ctx.lineWidth = .55*k;
        ctx.stroke();
        ctx.restore();
      }
    }
    debris(false);

    // El acercamiento de cámara no cambia el alcance del motor.
    const actors = [];
    for (const p of (reverse || closeHit ? [1,2] : [2,1])) {
      const sign = p === 1 ? 1 : -1;
      const burn = pulse(t,p===1 ? 2.68 : 2.89,.15);
      const shock = pulse(t,p===1 ? 3.59 : 3.37,.24) + .48*pulse(t,3.98,.27);
      let x = .5 - sign*(.297-.032*ramp(t,2.4,3.36)+.039*settle);
      let y = .455 + sign*(.062+.048*settle);
      let span = Math.min(w*.355,h*.831)*(1-.163*settle);
      let yaw = sign*(1.79-.087*(t-2.5) + .32*settle);
      let pitch = sign*(.097+.14*settle);
      let roll = sign*(.4 + .1*Math.sin(t*1.35) + .27*settle);
      if (opening) {
        const v = t/1.48;
        x = p===1 ? .07+.214*v : .84-.068*v;
        y = p===1 ? .654-.131*v : .288+.037*v;
        span = w*(p===1 ? 1.18-.51*v : .172+.041*v);
        yaw = p===1 ? 2.74-.54*v : -1.74;
        pitch = p===1 ? .185-.134*v : -.067;
        roll = p===1 ? .28+.32*v : -.38;
      } else if (reverse) {
        const v = (t-1.48)/.97;
        x = p===2 ? .797-.143*v : .132+.024*v;
        y = p===2 ? .394+.105*v : .59;
        span = w*(p===2 ? .765+.057*v : .188);
        yaw = p===2 ? -1.12-.33*v : 1.78;
        roll = p===2 ? -.81+.25*v : .45;
      } else if (closeHit) {
        if (p===1) continue;
        const v = (t-3.94)/1.24;
        x = .703-.232*v;
        y = .446+.045*v;
        span = w*(1.18-.46*v);
        yaw = -1.89+.44*v;
        pitch = -.164+.08*v;
        roll = -.46-.32*v;
      }
      x -= sign*(.009*burn+.014*shock);
      roll += sign*.041*shock;
      const center = [x*w+shakeX,y*h+shakeY];
      const {project} = vessel(scene,p,...center,span,yaw,pitch,roll,
        .21*burn+.31*shock,0,.62+.66*settle+.24*Math.cos(t*2.7));
      actors[p] = {project,span,center};
    }

    // Los raíles se iluminan en secuencia antes de liberar la salva.
    for (const p of [1,2]) {
      if (!actors[p]) continue;
      const {project:q,span} = actors[p];
      const tint = color[p];
      const load = ramp(t,.65+p*.23,2.49+.12*p) * (1-ramp(t,2.77+.12*p,3.13+.12*p));
      if (load <= 0) continue;
      for (let j=-1;j<=1;j++) {
        const column = p===1 ? j*.071 : j*.036;
        const height = p===1 ? .042 : .005;
        const gun = q(column,height,.316);
        glow(gun,span*.084,tint,load);
        if (j===0) {
          for (let m=0;m<21;m++) {
            const f = (random(m+31) + t*1.52)%1;
            const angle = m*2.39+f;
            const radius = (1-f)*.117;
            const ion = q(radius*Math.sin(angle),height+radius*Math.cos(angle),.13+.186*f);
            streak(ion,mix(ion,gun,.23),tint,k*1.7,f*load);
          }
        }
        glow(gun,span*.235,tint,.64*load,.031);
        for (let i=0;i<8;i++) {
          const s = .17+i*.017;
          const ready = clamp(load*1.35 - .052*i);
          streak(q(column,height,s),q(column,height,s+.011),tint,span*.0046,ready*.87);
        }
      }
    }

    // Única andanada. Las trazas terminan al alcanzar el fuselaje.
    if (wide && t < 3.94) for (const p of [1,2]) {
      const source = actors[p].project;
      const target = actors[3-p].project;
      for (let i=0; i<9; i++) {
        const lane = i%3-1;
        const fire = (p===1 ? 2.666 : 2.87) + .124*Math.floor(i/3) + .032*(i%3);
        const duration = .695 + random(i+13)*.052;
        const u = (t-fire)/duration;
        if (u < -.12 || u > 1.06) continue;
        const from = source(lane*(p===1 ? .071 : .036), p===1 ? .042 : .005, .316);
        const to = target(.076*Math.sin(i*3.93), .038*(i%4-1.5), .31-.059*i);
        const tint = color[p];
        const radius = lane===0 ? 1.52 : .82;
        const kick = pulse(t,fire+.016,.095);
        glow(from, 84*k*radius, tint, kick);
        glow(from, 187*k*radius, tint, kick*.73,.031);
        if (u < 0) continue;
        const head = mix(from,to,clamp(u));
        const trail = mix(from,to,clamp(u-.42));
        const end = mix(from,to,clamp(u-.14));
        const fade = clamp((1.06-u)*16);
        streak(trail,head,tint,1.3*k*radius,.36*fade);
        streak(end,head,tint,15*k*radius,.102*fade);
        streak(end,head,tint,4.2*k*radius,.87*fade);
        streak(end,head,'#ffefe3',1.31*k*radius,fade);
        glow(head,20*k*radius,tint,fade);
      }
    }

    // Una cascada de impactos, fragmentos y humo residual sobre la malla.
    for (const p of [1,2]) {
      if (!actors[p]) continue;
      const {project:q,span} = actors[p];
      const first = p===1 ? 3.585 : 3.368;
      for (let j=0;j<7;j++) {
        const age = t - first - j*.064;
        if (age<0 || age>3.1) continue;
        const pt = q(.101*Math.sin(j*3.93),.061*(j%3-1),.316-.071*j);
        const size = span*(.069+.059*random(j+61));
        if (age < 1.16) blast(pt,age/1.16,size,j+5*p);
        // Onda de plasma adherida al casco. No se emiten disparos tras la salva.
        if (age < .61 && j%2===0) {
          const u = age/.61;
          const radius = size*(.36+1.67*Math.sqrt(u));
          const from = a => [pt[0]+radius*Math.cos(a),
            pt[1]+radius*(.29*Math.sin(a)-.11*Math.cos(a))];
          for(let m=0;m<41;m++) {
            const a = m*tau/41;
            streak(from(a),from(a+.147),color[3-p],k*2.5,(1-u)**2*.67);
          }
          glow(pt,size*2.46,color[3-p],.66*(1-u)**3);
          glow(pt,size*2.18,'#ffb25d',.94*(1-u)**3,.05);
        }
        if (j%2===1 && age<1.46) {
          for (let m=0; m<8; m++) {
            const a=m*2.39+j;
            const v=1-(1-age/1.46)**3;
            const x=pt[0]+span*Math.cos(a)*v*.34;
            const y=pt[1]+span*Math.sin(a)*v*.226;
            const r=span*(.004+.008*random(m*18+j))*(1-age/1.46);
            ctx.save();
            ctx.translate(x,y);
            ctx.rotate(12*age+a);
            ctx.fillStyle='#192134';
            ctx.fillRect(-r,-.32*r,r*2,r*.76);
            ctx.fillStyle='#ffae4e';
            ctx.fillRect(-r,-.31*r,r*2,.21*r);
            ctx.restore();
          }
        }
        const decay = clamp(1-age/3.1);
        const side = p===1 ? -1 : 1;
        for(let i=0;i<8;i++) {
          const f = (i+1)/8;
          const a = i*2.39+j;
          const tip = [pt[0]+span*age*f*(side*.077+.025*Math.cos(a)),
            pt[1]+span*f*age*(-.064+.025*Math.sin(a))];
          puff(tip,size*(.21+.53*f+.17*age),a+age*.63,.65*decay,false);
          if (i<3) puff(tip,size*.264,a-age,.78*decay,true);
        }
        glow(pt,size*.94,'#ff7133',decay*(.75+.24*Math.sin(t*24+j)));
        if (age > 1.7) continue;
        for (let m=0;m<14;m++) {
          const seed=m*51+j;
          const theta=random(seed)*tau;
          const dx=Math.cos(theta)*span*(.08+random(seed+7)*.34);
          const dy=Math.sin(theta)*span*(.09+random(seed+5)*.24);
          const trajectory=f=>[pt[0]+dx*f,pt[1]+dy*f];
          const tip=trajectory(age);
          const fade=clamp(1-age/1.7);
          streak(trajectory(age*.93),tip,'#ff861a',k*(1+random(seed+2)),fade);
          if(m%3===0) glow(tip,k*5,'#ffb25e',fade);
        }
      }
    }

    if (opening || reverse) {
      const side = opening ? 1 : 2;
      for (let j=0;j<3;j++) {
        const v = (t-(opening ? .14 : 1.42)-.158*j)/1.02;
        if (v<=0 || v>=1) continue;
        const x = opening ? -.19+1.16*v : 1.19-1.1*v;
        const y = .79-.41*v+.068*j;
        Transport.draw(ctx,x*w,y*h,h*(.05+.285*(1-v)**2),
          opening ? -.19 : Math.PI+.17,-.55,.62+.81*v,side);
      }
    }
    debris(true);
    glow([w*.53,h*.455],w*.68,'#ffaf70',impact*.118);
  }

  function repair(canvas,scene,t,p) {
    const {w,h,k,sky,vessel,glow,streak,blast} = Optics.tools(canvas);
    const ark = p === 1;
    const advance = ramp(t, 0, 4.42);
    const arc = ark ? '#56d6ff' : '#b464ff';
    const core = ark ? '#d2ffff' : '#ffd4ff';
    const hot = ark ? '#ffae55' : '#ff66cd';
    sky(t, ark ? .16-.08*advance : -.23+.13*advance, ark ? .749 : .19);
    const span = Math.min(w*.61,h*.99) * (.93 + .093*Math.sin(advance*Math.PI));
    const yaw = ark ? 1.01+.84*advance : -1.90+.88*advance;
    const roll = ark ? .63+.25*advance : -.38-.42*advance;
    const q=vessel(scene,p,w*(ark?.48:.52),h*.537,span,yaw,ark?.07:-.046,roll,
      .08*pulse(t,3.65,.43),0,.38+ramp(t,3,4)*1.24).project;
    const progress=ramp(t,.28,3.91);
    for(let i=0;i<3;i++) {
      const sign=i===0?-1:1;
      const u=ramp(t,i*.14,.83+i*.18)*(1-ramp(t,3.33+i*.1,4.32));
      const travel = ark ? progress : 1-progress;
      const z = travel*.55 - .313 + i*.041;
      // El baño de soldadura avanza sobre las placas y se enfría tras el dron.
      const track = (i-1) * (ark ? .124 : .076);
      for (let j = 0; j < 17 && u > .15; j++) {
        const d = j / 17;
        const tip = z + (ark ? -1 : 1)*.17*d;
        if (tip < -.313 + i*.041 || tip > .237 + i*.041) break;
        const a = q(track,.074,tip);
        const b = q(track,.074,tip-.0084);
        streak(a,b,j < 5 ? core : hot,k*3.7,(1-d)*u*.8);
        if (j % 4 === 0) glow(a,13*k,hot,.36*(1-d)*u);
      }
      const socket=q(track,.077,z);
      const a=q((i-1)*.275,.305+.055*Math.cos(t*2.7+i),z+(ark?-.12:.12));
      // Los brazos de soporte quedan dentro del encuadre incluso en la
      // órbita alta. La abrazadera central viaja por la parte superior.
      const offset = (i-1) * (ark ? 1 : -1);
      const crane = [a[0]*.63 + socket[0]*.37 + offset*span*.17,
        Math.max(h*(i===1 ? .12 : .236), a[1] + .026*h)];
      const pad = [i===1 ? w*.5 : w*(offset<0 ? -.21 : 1.21), i===1 ? -h*.35 : h*.38];
      const b = mix(pad, crane, u);
      const hand = mix(b,socket,.14);
      glow(hand,18*k,arc,.46*u);
      if (u>.73) {
        for(let j=0;j<3;j++) {
          const tip=q(track+(j-1)*.012,.077,z+.004*Math.sin(t*37+j));
          let start=hand;
          for(let m=1; m<=8; m++) {
            const end=mix(hand,tip,m/8);
            end[1]+=(random(m+Math.floor(t*28)+i+j)-.5)*k*(m===8?0:8);
            streak(start,end,arc,k*5,.25*u);
            streak(start,end,core,k*1.1,u);
            start=end;
          }
        }
        glow(socket,42*k,arc,.64+.24*Math.cos(t*53));
        glow(socket,104*k,core,.85,.043);
        for (let j=0;j<19;j++) {
          const age=(t*2.4+random(j))%1;
          const tip=[socket[0]+k*age*66*Math.sin(j*2.44),socket[1]+k*age*67*Math.cos(j*2.44)];
          streak(mix(socket,tip,.73),tip,hot,1.25*k,(1-age)*u);
        }
      }
      Transport.draw(canvas.getContext('2d'),b[0],b[1],span*.161,Math.atan2(socket[1]-b[1],socket[0]-b[0]),-.35,1.04,p);
    }
    for(let j=0;j<8;j++) {
      const z=(ark ? 1:-1)*(progress*.94-.46-j*.009);
      for(let i=0;i<19;i++) {
        const f=i/19;
        const at=v=>q(.42*Math.cos(Math.PI*v),.18*Math.sin(Math.PI*v),z);
        streak(at(f),at(f+.047),arc,1.6*k,(1-j/8)*.46*Math.sin(progress*Math.PI));
      }
    }
  }

  return {duel, repair};
})();
