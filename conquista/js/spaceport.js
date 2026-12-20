// El puerto, los transportes y el OBJ usan coordenadas 3D y la misma cámara.
// Una unidad del escenario equivale a 1/16 de la eslora de la nave.
const Spaceport = (() => {
  const {add, sub, mul, dot, cross, unit, ease, clamp} = V;
  const {pulse, ramp} = Flight;
  const mix = (a, b, u) => add(mul(a, 1-u), mul(b, u));
  const tau = Math.PI * 2;
  const length = 16;
  const duration = 15.6;

  function manifest(s, plan) {
    return plan.bases.map((i, j, bases) => {
      const arrival = 5.1 + 2.85 * (j + 1) / bases.length;
      return {
        i, city: War.cities[i].name,
        units: s.units[i],
        lane: j % 2 ? 1 : -1,
        offset: (j % 4) * .64,
        launch: arrival - 2.91,
        arrival
      };
    });
  }

  // Los cortes se hacen después del descenso, el último embarque y el encendido.
  function shot(t, aspect, side) {
    const descent = 1 - ramp(t, 0, 3.64);
    const lift = ramp(t, 8.15, 11.6);
    const thrust = ramp(t, 8.45, 10.74);
    const distance = 6 * Math.max(0, t - 10.36) ** 2;
    const rise = .48 * distance;
    const pos = [0, 5.42 + 7.8*descent + lift*3.1 + rise + .07*Math.sin(t*2), distance - 7*descent];
    const pitch = -.09*descent + .445*ramp(t, 9.18, 11.89);
    const bank = Math.sin(t*1.6)*(.09*descent + .03) + .21*Math.sin(distance*.057)*lift;
    const tilt = side === 1 ? 1 : -1;
    const forward = [0, Math.sin(pitch), Math.cos(pitch)];
    const horizontal = [1,0,0];
    const up = unit(cross(forward, horizontal));
    const right = add(mul(horizontal,Math.cos(bank)), mul(up,Math.sin(bank)));
    const normal = unit(cross(forward, right));
    const local = (x,y,z) => add(pos, add(mul(right,x), add(mul(normal,y),mul(forward,z))));
    let eye, aim, lens;
    if (t < 3.55) {
      eye = [tilt*(25-2.31*t), 20.7-1.44*t, 17+1.6*t];
      aim = add(pos,[0,-1.24,0]);
      lens = 1.08 + t*.022;
    } else if (t < 8.16) {
      const phase = (t-3.55)/4.61;
      eye = [tilt*(-11+17*phase),2.3+2.25*phase,-24+3*phase];
      aim = [0,3.98,-3.3];
      lens = .90-.07*phase;
    } else if (t < 10.66) {
      const f = (t-8.16)/2.5;
      eye = add(pos,[tilt*(12-8*f),1.6+f*2.7,-17.5-2*f]);
      aim = add(pos,[0,-.8,-2.8]);
      lens = .97;
    } else {
      const f = clamp((t-10.66)/4.94);
      eye = [tilt*(-12 + 19*f), 4.65+rise*.22, -24+distance*.21];
      aim = add(pos,[0, -1.6-2*f, 0]);
      lens = 1.18;
    }
    const quake = .065*pulse(t,8.33,.58)+.14*pulse(t,10.66,.84)+.10*pulse(t,11.67,.67);
    eye[0] += quake*Math.cos(63*t);
    eye[1] += quake*Math.sin(91*t);
    const look = unit(sub(aim, eye));
    const xAxis = unit(cross(look,[0,1,0]));
    const yAxis = unit(cross(xAxis,look));
    const camera = v => [dot(v,xAxis),dot(v,yAxis),-dot(v,look)];
    const center = camera(sub(pos,eye));
    const scale = 3.8 / -center[2];
    const pose = {
      center: add([0,0,4.2],mul(center,scale)),
      basis: [...camera(right), ...camera(normal), ...camera(forward)],
      side, size:length*scale, power:.5+2.6*thrust, closeup:true,
      flash:.12*pulse(t,10.64,.52), broken:0
    };
    return {eye, pos, local, camera, pose, thrust, distance, lens:lens*Math.min(1, aspect/1.53)};
  }

  function build(seed) {
    let n = seed + 123457;
    const rand = () => (n = (Math.imul(n,1664525)+1013904223)>>>0) / 4294967296;
    const dust = Array.from({length: 195}, () => [rand(),rand(),rand(),rand()]);
    const stars = Array.from({length:420},() => [rand(),rand(),rand()]);
    return District.build({dust,stars});
  }

  function draw(canvas, scene, world, loads, t, p, overlay = false) {
    const ctx = canvas.getContext('2d');
    const w=canvas.width, h=canvas.height;
    const {eye, pos, local, camera, pose, thrust, distance, lens} = shot(t,w/h,p);
    const focal=lens*h;
    const color=p===1 ? '#ffae4a' : '#c185ff';
    const cyan='#6feaff';
    const scale=w/1280;
    const tools=Optics.tools(canvas);
    const yard = !overlay && Foundry.frame(tools, project, t, p, distance, !scene.low());
    const escape=ramp(t,11.12,14.4);
    const district=!overlay && District.paint({ctx,w,h,k:tools.k,project,eye,world,t,line,polygon,light,escape});
    const cut = pulse(t,10.66,.4);
    function project(a) {
      const q = camera(sub(a,eye));
      if (q[2] > -.35) return null;
      const k = -focal / q[2];
      return [w/2 + q[0]*k, h/2 - q[1]*k, k];
    }

    function line(a,b,tint,width=1,opacity=1) {
      if (!a || !b || opacity<=0) return;
      ctx.globalAlpha=clamp(opacity);
      ctx.strokeStyle=tint;
      ctx.lineWidth=Math.max(.4, width);
      ctx.beginPath();
      ctx.moveTo(a[0],a[1]);
      ctx.lineTo(b[0],b[1]);
      ctx.stroke();
    }

    function light(q, r, tint, alpha=1, stretch=1) {
      if (!q || r<=0 || alpha<=0 || q[0]<-r || q[0]>w+r || q[1]<-r || q[1]>h+r) return;
      tools.glow(q, r, tint, alpha, stretch);
    }

    function polygon(points, tint, alpha=1, edge) {
      if (points.some(x=>!x)) return;
      ctx.beginPath();
      ctx.moveTo(points[0][0],points[0][1]);
      for (let j=1; j<points.length; j++) ctx.lineTo(points[j][0],points[j][1]);
      ctx.closePath();
      ctx.globalAlpha=clamp(alpha);
      ctx.fillStyle=tint;
      ctx.fill();
      if (edge) {
        ctx.strokeStyle=edge;
        ctx.lineWidth=.68;
        ctx.stroke();
      }
    }

    // Coronas y laterales visibles de cada torre y de los brazos que sujetan el dique.
    function tower(x,z,base,top,r,lean,colors) {
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
      const ring = (y,offset,size) => corners.map(([a,b])=>project([x+a*r*size+offset,y,z+b*r*size]));
      const foot=ring(base,0,1), head=ring(top,lean,.83);
      const a=eye[0] > x ? 1:3, b=eye[2] > z ? 2:0;
      for (const k of [a,b]) {
        const j=(k+1)%4;
        polygon([foot[k],foot[j],head[j],head[k]],colors[k===a?0:1],1,colors[3]);
      }
      if (eye[1]>top) polygon(head,colors[2]);
      return head;
    }

    function pylons(front) {
      if (escape>.82) return;
      const colors=['#152333','#07111f','#7991a6','#465465'];
      for (const side of [-1,1]) for (const z of [-8,4,16,29]) {
        const x=side*11;
        const q=project([x,5,z]);
        if (!q || (q[2]>focal/Math.hypot(...sub(pos,eye))) !== front) continue;
        const collapse=ramp(t,8.33+z*.088+(side+1)*.44,11.15+z*.085);
        const angle=collapse*1.43;
        const y=1+11*Math.cos(angle);
        const tip=11*Math.sin(angle)*side;
        tower(x,z,-2,1.3,1.43,0,colors);
        const head=tower(x,z,1.3,y,1,tip,colors);
        const cap=tower(x+tip,z,y,y+1.28,.61,0,colors);
        const peak=project([x+tip+side*.32,y+2.42,z]);
        for(let i=0;i<4;i++) {
          polygon([cap[i],cap[(i+1)%4],peak], i%2?'#203448':'#0a1424',1,'#61788e');
        }
        light(peak,q[2]*.74,'#ff9944',.77+.18*Math.cos(t*7+z));
        for (let j=0;j<4;j++) {
          const X=x+tip+(j-1.5)*.24;
          line(project([X,y+.22,z-.57]),project([X,y+.99,z-.57]),cyan,.046*q[2],.87);
        }
        const tint=collapse>.12 ? '#ff4c18' : cyan;
        for (const dx of [-.54,.54]) {
          const a=project([x+dx,1,z-.85]);
          const b=project([x+tip+dx,y,z-.85]);
          line(a,b,tint,Math.max(1,q[2]*.072),.9);
          line(a,b,tint,q[2]*.38,.13);
        }
        light(head[0],q[2]*1.78,tint,.62);
        const swivel = ramp(t,7.77,9.43);
        district.clampArm(side,z,y,tip,swivel,q);
        const armEnd=project([x+tip*.61-side*(2.99-3*swivel),y*.56,z]);
        const root=project([x+tip*.61,y*.56,z]);
        line(root,armEnd,'#102133',q[2]*.95);
        line(root,armEnd,'#c38c4a',q[2]*.17);
        light(armEnd,q[2]*.59,'#ffb25d');
      }
    }

    function conduit(z) {
      const center=[0,8.5+z*.48,z];
      const q=project(center);
      if (!q) return;
      const energy=ramp(t,8.23,11);
      for (let j=0; j<54; j++) {
        const at=(a,r)=>project(add(center,[r*Math.cos(a),r*Math.sin(a),-r*.48*Math.sin(a)]));
        const a=j*tau/54;
        polygon([at(a,15),at(a+.108,15),at(a+.108,17.1),at(a,17.1)],'#0a1626',.97,'#34445d');
        line(at(a,14.97),at(a+.10,14.97),cyan,q[2]*.29,energy);
        line(at(a,15.8),at(a+.08,15.8),color,q[2]*.18,.51);
        if (j%3===0) light(at(a,15.1),q[2]*4.4,cyan,energy*.83);
      }
      yard.gate(z);
      const flash = pulse(distance,z,14);
      light(q,q[2]*22,cyan,.67*flash);
      light(q,w*.69,cyan,flash*.75,.04);
    }

    if (overlay) ctx.clearRect(0, 0, w, h);
    else {
      const sky=ctx.createLinearGradient(0,0,0,h);
      sky.addColorStop(0,'#010416');
      sky.addColorStop(.43,'#143255');
      sky.addColorStop(.71,'#ba6149');
      sky.addColorStop(1,'#130d20');
      ctx.fillStyle=sky;
      ctx.globalAlpha=1;
      ctx.fillRect(0,0,w,h);
      ctx.globalAlpha=escape;
      ctx.fillStyle='#020615';
      ctx.fillRect(0,0,w,h);
      for (const [x,y,a] of world.stars) {
        const z=(y+t*.005+escape*.64)%1;
        const X=x*w, Y=z*h;
        ctx.globalAlpha=.23+a*.7;
        ctx.fillStyle='#bbdfff';
        ctx.fillRect(X,Y,1.35*a+.45,1.35*a+.45);
    }
    light([w*.69,h*.49],w*.68,'#9886ff',.19);
    light([w*.18,h*.49],w*.56,'#62b4fc',.18);
    light([w*.72,h*.57],w*.52,'#ff9944',.51*(1-escape),.33);
    if (escape<1) {
      const city = ctx.createLinearGradient(0,.29*h,0,h*.8);
      city.addColorStop(0,'#38639300');
      city.addColorStop(.38,'#162a43bb');
      city.addColorStop(.76,'#0c182b');
      city.addColorStop(1,'#040a17');
      ctx.globalAlpha=1-escape;
      ctx.fillStyle=city;
      ctx.fillRect(0,.28*h,w,h*.72);
      district.skyline();
      for (let j=0;j<20;j++) {
        const at=project([Math.sin(54*j)*32, 4+(t*.6+j*8)%19, Math.cos(54*j)*32]);
        if (!at) continue;
        tools.puff(at,h*.19,t*.21+j,.45,false);
      }
      light([w*.5,h*.65],w*.77,'#e05a3f',.32*(1-escape),.21);
    }

    // Pista segmentada, carriles y balizas. El punto de fuga cambia con la cámara.
    if (t<13.7) {
      for (let i=0;i<42;i++) {
        const z=eye[2]>0 ? -57+i*2 : 61-i*2;
        const rect=(x,b,d)=>[project([x,0,z]),project([x+b,0,z]),project([x+b,0,z+d]),project([x,0,z+d])];
        polygon(rect(-14,28,2.01), i%2 ? '#0c1826' : '#111d2a',1,'#33465a');
        for (const sign of [-1,1]) {
          for (const x of [3.1,8.45,12]) {
            polygon(rect(x*sign,.14*sign,1.87),x===8.45 ? '#ee8839' : '#587597',.79);
          }
          polygon(rect(sign*6,sign*.9,1.72),'#273447',.82);
          if (i%2===0) {
            const q=project([sign*8.46,.06,z]);
            if (q) light(q,Math.min(q[2]*.74,36),'#ff862e',.86);
          }
          polygon(rect(.16*sign,.07*sign,1.42),cyan,.64);
        }
      }
      yard.floor();
      const shadow=project([0,.15,pos[2]]);
      if (shadow) {
        ctx.beginPath();
        ctx.ellipse(...shadow.slice(0,2),shadow[2]*7,shadow[2]*1.7,0,0,tau);
        ctx.fillStyle='#01040c';
        ctx.globalAlpha=.63*(1-escape);
        ctx.fill();
      }
    }

    if (t<12.5) district.deck(false);
    pylons(false);
    yard.haze(escape);

    // Anillos de aceleración en el corredor de lanzamiento.
    if (t>=10.66) for (const z of [99,51]) if (z>distance) conduit(z);

    }

    // La intercepción se resuelve en la órbita real antes del embarque.
    if (!overlay) {
      const ship=world.capital ? null : scene.closeup(pose,w,h,focal);
      ctx.globalAlpha=1;
      if (ship) ctx.drawImage(ship,0,0,w,h);
      if (t>=10.66) for (const z of [99,51]) if (z<=distance) conduit(z);

      const hot=thrust*(1-ramp(t,14.15,15.49));
      if (!world.capital && t>3.55) {
        const engines=p===1 ? [-5.15,-2.61,0,2.61,5.15] : [-.79,.79];
        for (const x of engines) {
          const y=p===1 ? -1.12 : -.57;
          const q=project(local(x,y,-7.53));
          if (!q) continue;
          const power=.1+.9*hot;
          const plume=power*(p===1 && Math.abs(x) < 3 ? .61 : 1)*(.95+.05*Math.sin(73*t));
          const hue=p===1 ? '#64baff':'#ce86ff';
          for (let k=14; k>=0; k--) {
            const f=k/14;
            const at=project(local(x,y,-7.54-f*plume*(t>10.66?13:4)));
            light(at,q[2]*(2.7-1.9*f)*plume,hue,.48*(1-f));
          }
          light(q,q[2]*3.8,color,.39*power);
          light(q,q[2]*7.6,hue,.86*power,.037);
        }
    }

    if (world.capital) {
      const a=clamp(t/3.5);
      const hull=Optics.color[p];
      const core=yard.citadel(district);
      if (core) {
        tools.streak(core,[core[0],0],hull,16*scale,.24);
        tools.streak(core,[core[0],0],hull,2.4*scale,.94);
        tools.glow(core,135*scale,hull,.93);
        for(let l=0;l<4;l++) {
          const r=(a*3+l/4)%1;
          const path=u=>project([(7+6*r)*Math.sin(u),.7+.8*r,(7+6*r)*Math.cos(u)]);
          for(let j=0;j<48;j++) {
            tools.streak(path(tau*j/48),path(tau*(j+.85)/48),hull,1.6*scale,1-r);
          }
        }
      }
      // Dos vuelos en V cruzan la antena a cotas diferentes.
      for (let j=0; j<5; j++) {
        const tier = (j+1)>>1;
        const sign = j%2 ? 1 : -1;
        const v = (a - .073*tier + .014*sign) * 1.24;
        if (v<0 || v>1) continue;
        const x = w*(1.24 - 1.56*v);
        const y = h*(.395 - .176*v + sign*tier*.117 + .073*Math.sin(v*Math.PI));
        const l = h*(.205 + .022*sign + .063*v);
        ctx.globalAlpha=1;
        Transport.draw(ctx,x,y,l,Math.PI+.042+.11*v,-.45,.6+v,p);
      }
    }

    }

    // Cada lanzadera corresponde a una guarnición del estado de partida.
    for (const load of loads) {
      const f = (t-load.launch)/(load.arrival-load.launch);
      if (f<0 || f>1.08) continue;
      const k=load.lane;
      const dock=local(.18*k,-2.14,-4.55);
      const point = u => {
        const a=mix([k*(4.4+load.offset),.6,-19],dock,ease(u));
        return add(a,[k*1.6*Math.sin(u*Math.PI),.62*Math.sin(Math.PI*u),0]);
      };
      const a=point(f);
      if (load.boarded===0 && f>.59) {
        // La lanzadera no alcanza el puerto. Su señal se apaga, sin simular un impacto.
        const last = project(point(.59));
        light(last, 17*scale, '#ff9340', 1-ramp(f,.59,.78));
        continue;
      }
      const q=project(a);
      if (!q) continue;
      const size=(1-ramp(f,.86,1))*3.95;
      const b=project(point(Math.min(1,f+.02)));
      if (b) {
        const heading=Math.atan2(b[1]-q[1],b[0]-q[0]);
        const arrival=point(Math.min(1,f+.02));
        const forward=unit(sub(arrival,a));
        const pitch=Math.asin(Math.max(-1,Math.min(1,camera(forward)[2])));
        ctx.globalAlpha=1;
        Transport.draw(ctx,q[0],q[1],Math.min(w*.42,size*q[2]),heading,pitch,k*.48+1.26,p);
      }
      light(project(dock),q[2]*2.1,cyan,pulse(f,1,.09));
    }
    if (!overlay) {
      // Primer plano rasante del último transporte. Se aleja con el resto de la formación.
      if (!world.capital && t>3.63 && t<5.24 && loads.length) {
        const u=(t-3.63)/1.61;
        const screen=[w*(-.33+1.77*u),h*(.72-.195*u-.058*Math.sin(Math.PI*u))];
        Transport.draw(ctx,...screen,Math.min(w*.53,h*.83)*(1-.68*u),-.13,-.41,.84+.55*u,p);
    }
    pylons(true);
    if (t<12.5) district.deck(true);

    // Chispas y metralla siguen parábolas; el empuje dispersa los restos.
    for (let j=0; j<world.dust.length; j++) {
      const [a,b,c,d]=world.dust[j];
      const side=j%2 ? -1 : 1;
      const age=(t+3*b)%2.68;
      const z=-9+31*d;
      const start=7.65+z*.081+(side+1)*.43;
      const u=t-start;
      if (u>0 && u<2.8 && a>.31) {
        const path=v=>project([side*(10.5+(a-.6)*22*v),5+17*b*v-10*v*v,z+7*v*(c-.6)]);
        line(path(u),path(u-.042),'#ffa24c',.75+2*scale*c,1-u/2.8);
        if (j%8===0) light(path(u),11*scale,'#ff4c12',.84);
        if (j%9===0) {
          const origin=project([side*10.6,6,z]);
          light(origin,(1.6+u*5)*(origin?.[2]||0),'#ff5218',.8*pulse(u,.25,.64));
        }
      } else if (t<11.33) {
        const q=project([side*(4+9*a)+age*2,age*(2+3*c),z]);
        if (q) light(q,scale*(2+6*a),'#ff813b',.72*Math.sin(Math.PI*age/2.68));
      } else {
        const r=(age/2.68)**2;
        const at=f=>[w/2+w*Math.cos(c*tau)*f,h/2+h*Math.sin(c*tau)*f];
        line(at(r),at(r*1.19),'#acdfff',a*1.5,clamp((t-11)*.42)*d);
      }
    }
    }
    if (overlay) return;
    const q=project(pos);
    light(q,w*.71,cyan,cut*.44,.2);
    light(q,w*.8,cyan,pulse(t,14.76,.49),.028);
    light(q,w*.2,'#dcdfff',pulse(t,14.76,.48));
    ctx.globalAlpha=Math.max(1-ramp(t,0,.54),ramp(t,14.78,duration));
    ctx.fillStyle='#02030a';
    ctx.fillRect(0,0,w,h);
    ctx.globalAlpha=1;
  }
  return {build, shot, draw, manifest, duration};
})();
