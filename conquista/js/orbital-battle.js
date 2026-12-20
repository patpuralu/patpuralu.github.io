// Cada posición de disparo parte de un punto de la malla en coordenadas 3D.
// El trazado se corta donde el rayo de cámara intersecta el planeta.
const OrbitalFX = (() => {
  const canvas = document.getElementById('orbitFx'),
    ctx = canvas.getContext('2d');
  const {
    add,
    mul,
    sub,
    unit,
    clamp,
    sphere,
    visible
  } = V;
  const tau = Math.PI * 2;
  const particles = Array.from({
    length: 96
  }, (_, j) => ({
    x: Math.cos(j * 2.39996),
    y: Math.sin(j * 2.39996),
    k: .35 + .65 * Math.abs(Math.sin(j * 89))
  }));

  // Los halos se pintan una vez por color. La estela reutiliza la misma textura.
  const sprites = new Map();

  function light(x, y, r, color, a) {
    if (r < .2 || a <= 0) return;
    if (!sprites.has(color)) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 96;
      const paint = tile.getContext('2d');
      const g = paint.createRadialGradient(48, 48, 0, 48, 48, 48);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(.14, color);
      g.addColorStop(1, color + '00');
      paint.fillStyle = g;
      paint.fillRect(0,0,96,96);
      sprites.set(color, tile);
    }
    ctx.globalAlpha = clamp(a);
    ctx.drawImage(sprites.get(color), x-r, y-r, 2*r, 2*r);
  }

  function segment(a, b, color, width, opacity) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = clamp(opacity);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function ring(x, y, r, color, alpha) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = clamp(alpha);
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * .75, 0, 0, tau);
    ctx.stroke();
  }

  function plume(x, y, u, size, heavy, smoke = true) {
    if (u <= 0 || u >= 1) return;
    const d = (1 - (1 - u) ** 2) * size;
    const fade = (1 - u) ** 2;
    light(x, y, size * .9, '#ff852a', fade * 1.6);
    ring(x, y, d, '#ffdd9e', fade);
    const count = heavy ? 96 : 25;
    for (let j = 0; j < count; j++) {
      const p = particles[j],
        X = x + d * p.k * p.x,
        Y = y + d * p.k * p.y + u * u * size * .34;
      ctx.globalAlpha = 1 - u;
      ctx.fillStyle = j % 4 ? '#ffbf6a' : '#ffeeff';
      ctx.fillRect(X, Y, 2, 2);
      if (j % 6 === 0) light(X, Y, 7, '#ff5613', 1 - u);
    }
    if (!smoke) return;
    ctx.globalCompositeOperation = 'source-over';
    for (let j = 0; j < 9; j++) {
      const p = particles[j],
        r = d * .48;
      const X = x + d * p.x * .5,
        Y = y + d * p.y * .46 - d * .54;
      const g = ctx.createRadialGradient(X, Y, 0, X, Y, r);
      g.addColorStop(0, '#322b32');
      g.addColorStop(1, '#362f3900');
      ctx.globalAlpha = Math.sin(u * Math.PI) * .67;
      ctx.fillStyle = g;
      ctx.fillRect(X - r, Y - r, 2 * r, 2 * r);
    }
    ctx.globalCompositeOperation = 'lighter';
  }

  function draw(view, s, now, preview, flat, small, patrol = null) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return [];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.clearRect(0, 0, w, h);
    const actors = view.poses,
      marks = [];
    if (flat) return marks;
    const e = Ships.state.animation;
    const project = v => Geometry.project(v, view, w, h);
    const scale = Math.min(w, h) / 520;

    function trace(a, b, u, color, size, curve = 0) {
      if (u < 0 || u > 1) return;
      for (let j = 0; j < (small ? 9 : 17); j++) {
        const f = u - j * .011;
        if (f < 0) break;
        const v = add(mul(a, 1 - f), mul(b, f));
        const xyz = add(v, mul(unit(v), Math.sin(f * Math.PI) * curve));
        if (!visible(xyz, view)) continue;
        const p = project(xyz);
        light(p.x, p.y, size * scale * (j === 0 ? 1.6 : 1 - j / 19), color, 1 - j / 17);
      }
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (!e && patrol) PatrolFire.paint(patrol, view, w, scale, project, light, segment);
    const route = e?.kind === 'orbit' ? e : preview;
    if (route) for (let j = 0; j <= 42; j++) {
      const point = mul(sphere(route.start, route.end, j / 42), 1.32);
      if (!visible(point, view)) continue;
      const {
        x,
        y
      } = project(point);
      light(x, y, 3.8, '#75faff', .66);
      if (j === 42) ring(x, y, 15, '#99faff', .9);
    }
    for (const pose of actors) {
      const {
        side: p,
        position,
        power
      } = pose;
      const color = Ships.colors[p];
      const pt = project(position);
      if (!pose.debris && !pose.sortie?.inTransit && visible(position, view)) marks.push({
        ...pt,
        p
      });
      if (pose.condition.wear > .045 && !pose.debris && !pose.sortie?.inTransit &&
          !pose.broken && visible(position, view)) vents(pose);

      const offsets = pose.debris ? [] : p === 1 ? [-.315, .315] : [-.04, .04];
      for (const dx of offsets) {
        const rear = Ships.point(pose, dx, -.065, -.46);
        if (!visible(rear, view)) continue;
        const {
          x,
          y
        } = project(rear);
        if (pose.condition.outage || (dx>0 && pose.condition.engines>.66)) continue;
        light(x, y, 12 * scale, color, .91 * power);
        trace(rear, sub(rear, mul(pose.forward, .085)), .99, '#72d8ff', 4 * power);
      }
      const blink = Ships.point(pose, .32, 0, -.17);
      if (!pose.debris && visible(blink, view)) {
        const {
          x,
          y
        } = project(blink);
        light(x, y, 5, color, pose.condition.lamps*(.65 + .34 * Math.cos(now * .006)));
      }
      const job = s.ships[p].recovery;
      const repair = e?.p===p && (e.kind==='rebuild' || e.kind==='online');
      const stationed = job && (!e || e.p !== p || e.kind === 'ground');
      if ((repair || stationed) && !pose.debris) {
        Salvage.draw(canvas,view,pose,job,repair ? e : null,now,small);
      }
      if (!e) continue;
      const t = e.t;
      const other = actors.find(a => a.side !== p);
      if (other && (e.kind === 'duel' || (e.kind === 'intercept' && e.p === p))) {
        volley(pose, other, t, color);
      }
      if (other && e.kind === 'orbit' && e.intercepted && p !== e.p) {
        // Fuego real durante la aproximación. Sus trazas no alteran las bajas.
        volley(pose, other, t, color);
      }
      if (p !== e.p) continue;
      if (e.kind === 'escape') {
        const bloom = Flight.pulse(t,.17,.19) + Flight.pulse(t,.82,.16);
        ring(pt.x,pt.y,(1-bloom)*88*scale,color,bloom);
        light(pt.x,pt.y,92*bloom*scale,'#83ecff',bloom);
      } else if (e.kind === 'sortie') {
        strike(pose, pt, t, color);
      } else if (e.kind === 'final') {
        breakup(pose, p, t, position);
      } else if (e.kind === 'repair') {
        ring(pt.x, pt.y, (28 + 35 * t) * scale, '#71ffdb', Math.sin(t * Math.PI));
        light(pt.x, pt.y, 56 * scale, '#55ffdc', Math.sin(t * Math.PI) * .65);
      } else if (e.orbital && !['orbit', 'intercept'].includes(e.kind)) {
        assist(pose, t, color);
      }
    }

    function vents(pose) {
      const {wear, systems, outage} = pose.condition;
      const clock = Ships.state.freeze ? 1.2 : now*.001;
      const tools = Optics.tools(canvas);
      const points = [[.094,.044,-.252],[-.076,.057,.042],[.045,.04,.28]];
      const size = Math.max(.45,scale*view.zoom*pose.size/.41);
      for (let j=0; j<points.length; j++) {
        const heat = Flight.ramp(wear, .045+j*.245, .62+j*.17);
        if (!heat) continue;
        const origin = Ships.point(pose, ...points[j]);
        if (!visible(origin, view)) continue;
        const at = project(origin);
        const point = [at.x,at.y];
        const count = small ? 5 : 10;
        for (let m=0;m<count;m++) {
          const u = (m/count+clock*.61+j*.7)%1;
          const tail = add(origin,add(mul(pose.forward,-u*(.055+.246*wear)),
            mul(pose.normal,.095*u+.025*u*Math.cos(j+6*u+clock))));
          const q = project(tail);
          tools.puff([q.x,q.y],size*(6+u*19),u*2+j,.84*heat*(1-u),false);
          if (u < .32) tools.puff([q.x,q.y],size*(5+6*u),j+u,.74*heat,true);
        }
        tools.glow(point, size*(8+13*heat),'#ff6516',heat*.82);
        if (Ships.state.freeze || systems < .22 && !outage) continue;
        const life = (clock*2.2+j*.24)%1;
        if (life > .37) continue;
        const hue = pose.side===1 ? '#82eaff' : '#db93ff';
        let prev = point;
        for (let k=1; k<=6; k++) {
          const v = k/6;
          const spark = particles[(k+Math.floor(clock*34)+j*13)%96];
          const next = [at.x+size*(23*v+4*spark.x),at.y+size*(v*7+6*spark.y)];
          tools.streak(prev, next, hue, 1.31*size, heat*(1-life/.37));
          prev = next;
        }
      }
    }

    function volley(pose, other, t, color) {
      // Fija la boca de salida. Corrige el punto de encuentro durante el viraje
      // y congela la posición del impacto cuando llega el proyectil.
      if (!e.shots) e.shots = new Map();
      const p = pose.side;
      const cadence = [.14, .27, .39, .55, .69];
      for (let j=0; j<cadence.length; j++) {
        const age = t - cadence[j] - .028*p;
        const u = age / (j === 3 ? .205 : .173);
        if (u < -.45 || u > 1.68) continue;
        const gun = Ships.point(pose, (j%2 ? -1 : 1)*.142, .045, .31);
        const point = project(gun);
        const weight = j === 3 ? 1.48 : .88;
        if (visible(gun, view)) {
          const charge = clamp(1 - Math.abs(u)*2.8);
          light(point.x, point.y, 31*scale*charge*weight, color, .99);
          if (u < 0) ring(point.x,point.y, -u*58*scale, color, charge);
        }
        if (age < 0) continue;
        const key = p*10 + j;
        if (!e.shots.has(key)) {
          const miss = j === 2 || (s.round === 1 && e.kind === 'duel' && j === 4);
          const aim = Ships.point(other, miss ? .83 : .11*Math.sin(j), .07, .19*Math.cos(j));
          e.shots.set(key, {gun, aim, miss});
        }
        const shot = e.shots.get(key);
        if (!shot.miss && !shot.landed) {
          shot.aim = Ships.point(other, .11*Math.sin(j), .07, .19*Math.cos(j));
          shot.landed = u >= 1;
        }
        const hue = e.kind === 'duel' ? Optics.color[p] : color;
        const arc = .061 + Math.max(0, V.angle(pose.axis, other.axis)-1.12)*.27;
        trace(shot.gun, shot.aim, u, hue, 6*weight, arc);
        if (u<=1) {
          const at = f => {
            const v = add(mul(shot.gun,1-f),mul(shot.aim,f));
            return add(v,mul(unit(v),Math.sin(f*Math.PI)*arc));
          };
          const head = at(u);
          if (visible(head,view)) {
            const start = project(at(Math.max(0,u-.147)));
            segment(start,project(head),hue,4.2*weight*scale,.45);
            segment(start,project(head),'#fff7e2',1.31*weight*scale,.96);
          }
        }
        if (shot.miss || u < 1 || !visible(shot.aim, view)) continue;
        const hit = project(shot.aim);
        const v = (u-1)/.68;
        const shielded = (e.startingShield?.[other.side] ?? s.ships[other.side].shield) > 0;
        const tint = shielded ? '#79caff' : '#ffa24e';
        if (shielded) {
          const r = (9 + v*33) * scale;
          ctx.beginPath();
          const a = Math.atan2(point.y - hit.y, point.x - hit.x);
          ctx.arc(hit.x, hit.y, r, a-.91, a+.91);
          ctx.lineWidth = 2.1*scale;
          ctx.strokeStyle = '#b4eaff';
          ctx.globalAlpha = .84*(1-v);
          ctx.stroke();
        }
        light(hit.x, hit.y, scale*(47 - 18*v), tint, 1-v);
        if (!shielded) plume(hit.x,hit.y,v,45*scale,false);
        for (let k=0; k<9; k++) {
          const spark = particles[k+j];
          const dx=spark.x*scale*43*v, dy=spark.y*scale*43*v;
          segment({x:hit.x+dx*.6,y:hit.y+dy*.6}, {x:hit.x+dx,y:hit.y+dy}, tint, 1.4, 1-v);
        }
      }
    }

    function strike(pose, pt, t, color) {
      const frame = pose.sortie;
      if (!frame) return;
      if (frame.flare > .01 && visible(pose.position, view)) {
        const gate = scale*(64+42*(1-frame.size));
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(t * 3);
        ctx.save();
        ctx.scale(1,1.97);
        Fleet.gate(ctx,0,0,gate*.9,t*4,color,frame.flare*.82);
        ctx.restore();
        for (let j=0; j<3; j++) {
          ring(0, 0, gate*(1-j*.15), j===1 ? '#c1faff' : color, frame.flare);
        }
        for (let j=0; j<32; j++) {
          const u = particles[j];
          const x = gate*u.x, y = gate*u.y*.75;
          segment({x, y}, {x:x*1.35, y:y*1.35}, color, 1.5, frame.flare);
        }
        light(0,0,gate*1.16,color,frame.flare);
        ctx.restore();
      }
      if (frame.home || t<.335 || t>.758) return;
      const end = mul(e.end,1.015);
      const gun = Ships.point(pose,0,.03,.43);
      const muzzle = project(gun);
      if (e.peaceful) {
        for (let j=-1;j<=1;j++) {
          const u=(t-.375-(j+1)*.033)/.177;
          if (u<=0 || u>=1) continue;
          const path = f => project(add(add(mul(gun,1-f),mul(end,f)),
            mul(pose.bank,j*.15*Math.sin(Math.PI*f))));
          Fleet.shuttle(ctx,path,u,scale*.86,pose.side,j);
        }
        return;
      }

      const charge = Flight.ramp(t,.315,e.fire)*(1-Flight.ramp(t,e.fire,.61));
      light(muzzle.x,muzzle.y,67*scale*charge,color,1);
      for (let j=0; j<26; j++) {
        const a = j*2.4 + t*8, r = ((t*7+.32*j)%1)*charge*52*scale;
        light(muzzle.x+r*Math.cos(a),muzzle.y+r*Math.sin(a),6*scale,color,charge);
      }
      const u = (t-e.fire)/(.61-e.fire);
      if (u<0) return;
      const tail = clamp((t-.615)/.056);
      const head = clamp(u);
      if (tail>=head) return;
      const lineAt = k => add(mul(gun,1-k),mul(end,k));
      const a = project(lineAt(tail)), b = project(lineAt(head));
      for (const [width, alpha] of [[43,.14],[22,.36],[10,.88],[3,1]]) {
        segment(a,b,width===3?'#ffffff':color,width*scale,alpha);
      }
      for (let j=0; j<14; j++) {
        const v = j/14;
        const q = project(lineAt(tail+(head-tail)*v));
        const spread = 12*Math.sin(v*Math.PI)*scale;
        light(q.x+Math.cos(j*11+t*80)*spread,q.y+Math.sin(j*23+t*70)*spread,
          8*scale,color,.84);
      }
      light(b.x,b.y,53*scale,color,.95);
    }

    function breakup(pose, p, t, position) {
      const hit = project(mul(pose.axis, 1.012));
      for (let j = 0; j < 9; j++) {
        const at = Ships.point(pose, .26 * Math.cos(j * 3), .05, .32 * Math.sin(j * 5));
        const q = project(at),
          u = (t - .04 - j * .064) / .22;
        if (visible(at, view)) plume(q.x, q.y, u, 49 * scale, false);
      }
      if (pose.fragments && t<.855) {
        for (let i=0; i<Flight.pieces.length; i++) {
          const v = t - Flight.pieces[i].delay;
          if (v<=0) continue;
          const xyz = Flight.fragment(pose, i);
          if (!visible(xyz, view)) continue;
          const at = project(xyz);
          const f = clamp(v/.17);
          const flicker = .45 + .22*Math.cos(i*13+t*122);
          light(at.x,at.y,scale*(9+8*f),'#ff7014',flicker);
          const speed = particles[i].k*(24+62*f)*scale;
          const end = project(add(xyz,mul(pose.axis,.13*f)));
          segment(at,end, '#ff7825', 2.4, .58*f);
          for (let k=0; k<(small?2:5); k++) {
            const spark = particles[(i*3+k)%96];
            const length = ((i*.32+t*5+k*.19)%1)*speed;
            const x = at.x + spark.x*length, y = at.y + spark.y*length;
            segment({x,y},{x:x-spark.x*7,y:y-spark.y*7},'#ffd590',1.8,.87*(1-length/speed));
          }
        }
      }
      const tools = Optics.tools(canvas);
      for (let j=0; j<5; j++) {
        const age = (t-.092-j*.101)/.31;
        if (age <= 0 || age > 1) continue;
        const xyz = Ships.point(pose, (j%2 ? -.14 : .12), .055, j*.145-.30);
        if (!visible(xyz, view)) continue;
        const at = project(xyz);
        tools.blast([at.x,at.y], age, scale*(20+j*3), p*11+j);
      }
      if (t>.49 && t<.71) {
        const q = project(position);
        const u = (t-.49)/.22;
        tools.blast([q.x,q.y],u,78*scale,p*39);
        tools.glow([q.x,q.y],scale*330,'#ffb474',(1-u)**3,.085);
        light(q.x,q.y,106*scale,'#ffd7a3',(1-u)**2);
      }
      if (t > .35 && t < .84) {
        for (let j = 0; j < 18; j++) {
          const tail = add(position, mul(pose.axis, j * .018));
          const point = project(tail);
          light(point.x - j * sideSign(p) * 3, point.y, scale * (24 - j), '#ff6717', .51 - j * .025);
        }
      }
      if (t > .77) {
        const u = clamp((t - .77) / .23);
        plume(hit.x, hit.y, u, 224 * scale, true);
        tools.blast([hit.x,hit.y],u,119*scale,p+37);
        for (let j=0; j<6; j++) {
          const a = j*tau/6;
          const age = (u-.034*j)/.79;
          const d = (50+10*j)*scale;
          plume(hit.x+d*Math.cos(a),hit.y+d*Math.sin(a)*.67,age,84*scale,false,j%2===0);
        }
        const streak = scale*265*Math.sin(Math.PI*Math.sqrt(u));
        segment({x:hit.x-streak, y:hit.y}, {x:hit.x+streak, y:hit.y}, '#ffe2a8', 3, (1-u)**2);
        ring(hit.x, hit.y, 260 * scale * Math.sqrt(u), '#ffdfb6', .92 * (1 - u));
        ring(hit.x, hit.y, 181 * scale * Math.sqrt(u), '#fd8136', .7 * (1 - u));
        light(hit.x, hit.y, 119 * scale, '#ffb741', (1 - u) ** 3);
      }
    }

    function assist(pose, t, color) {
      const end = mul(War.cities[e.i].xyz, 1.02);
      const dst = project(end);
      const origin = Ships.point(pose, 0, -.082, .04);
      if (e.kind === 'deploy') {
        const open = clamp(t * 6) * clamp((1 - t) * 5);
        for (const sign of [-1, 1]) {
          const door = project(Ships.point(pose, sign * .109 * open, -.1, 0));
          ctx.fillStyle = '#bad5e6';
          ctx.globalAlpha = open;
          ctx.fillRect(door.x - 2, door.y - 8, 4, 16);
        }
        for (let j = 0; j < e.amount; j++) {
          const u = clamp((t - .1 - .08 * j) / .54);
          const sample = f => project(add(add(mul(origin, 1 - f), mul(end, f)), mul(pose.bank, .12 * (j - 1) * Math.sin(f * Math.PI))));
          const base = sample(u);
          if (u > 0 && u < 1) {
            light(base.x, base.y, 22 * scale, u > .6 ? '#ff8b38' : '#4ae4ff', .85);
            Fleet.shuttle(ctx, sample, u, scale * .79, pose.side, j - 1);
          }
        }
      } else if (['shield', 'cover'].includes(e.kind)) {
        trace(origin, end, t * 1.5, '#57eeff', 11);
        for (const i of e.targets) {
          const pos = mul(War.cities[i].xyz, 1.02);
          if (!visible(pos, view)) continue;
          const q = project(pos);
          Fleet.shield(ctx, q.x, q.y, 62 * scale, 2 * t - 1, '#69eeff');
        }
      } else {
        for (const i of e.targets) {
          const u = (t-e.fire)/(e.arrival-e.fire);
          const muzzle = project(origin);
          const charge = Flight.ramp(t,.15,e.fire)*(1-Flight.ramp(t,e.fire,e.fire+.115));
          light(muzzle.x,muzzle.y,52*scale,color,charge);
          for (let j=0; j<3; j++) {
            const v = (u-j*.1)/(1-j*.1);
            const launch = add(origin,mul(pose.bank,(j-1)*.067));
            const endpoint=mul(Geometry.sites(i)[j].axis,1.017);
            trace(launch,endpoint,v,color,e.kind==='heavy'?16:9,.083);
            const q=project(endpoint);
            const age=(t-e.arrival)/(1-e.arrival);
            if(visible(endpoint,view) && age>=0) {
              plume(q.x,q.y,age,52*scale,!small);
              Optics.tools(canvas).blast([q.x,q.y],age,32*scale,j+i);
            }
          }

        }
      }
      if (t > e.arrival) ring(dst.x, dst.y, (t-e.arrival)*145*scale, color, (1-t)/(1-e.arrival));
    }
    ctx.restore();
    return marks;
  }
  const sideSign = p => p === 1 ? 1 : -1;
  return {
    draw
  };
})();
