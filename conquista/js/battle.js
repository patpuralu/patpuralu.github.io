// Coordenadas en píxeles CSS. Las rutas de ataque se proyectan desde el espacio del planeta.
const Battle = (() => {
  const canvas = document.getElementById('fx');
  const ctx = canvas.getContext('2d');
  const ground = document.getElementById('scars');
  const terrain = ground.getContext('2d');
  const {
    arc,
    project,
    aim
  } = Geometry;
  const tau = Math.PI * 2;
  const clip = x => Math.min(1, Math.max(0, x));
  const random = n => Math.abs(Math.sin(n * 713.87 + 16.44));

  function surface(cv, c) {
    const w = cv.clientWidth,
      h = cv.clientHeight,
      ratio = Math.min(devicePixelRatio || 1, Graphics.preset.ratio);
    const W = Math.round(w * ratio),
      H = Math.round(h * ratio);
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
    }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    return {
      w,
      h
    };
  }

  function clear() {
    surface(canvas, ctx);
    canvas.parentElement.style.transform = '';
  }

  function line(c, x, y, X, Y, width, alpha, color) {
    c.globalAlpha = clip(alpha);
    c.strokeStyle = color;
    c.lineWidth = Math.max(.15, width);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  }

  function flare(c, x, y, r, alpha, shade) {
    if (r <= 0 || alpha <= 0) return;
    c.globalAlpha = clip(alpha);
    c.drawImage(Optics.halo(shade), x-r,y-r,2*r,2*r);
  }

  function ellipse(x, y, r, sy, color, alpha, width = 2, angle = 0, length = tau) {
    if (r <= 0) return;
    ctx.globalAlpha = clip(alpha);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * sy, 0, angle, angle + length);
    ctx.stroke();
  }

  // Los equipos sin WebGL usan una depresión proyectada según la inclinación
  // de la superficie y el zoom. Los fragmentos conservan su posición al girar.
  function scars(points, damage, flat, lite, view) {
    const {w,h} = surface(ground, terrain);
    if (!flat && !lite) return;
    for (const [i,level] of damage.entries()) {
      if (!level || !points[i].show) continue;
      for (let site=0; site<3; site++) {
        const {x,y,depth}=Geometry.impact(i,site,points,flat,view,w,h);
        if (!flat && depth<.21) continue;
        const factor = flat ? .52 : view.zoom*Math.min(w,h)/530;
        const radius = (level===2 ? 20 : 13)*factor;
        terrain.save();
        terrain.translate(x,y);
        if (!flat) {
          terrain.rotate(Math.atan2(y-h/2,x-w/2));
          terrain.scale(Math.max(.23,(depth-.22)/.78),1);
        }
        const rim=terrain.createRadialGradient(0,0,radius*.14,0,0,radius*1.17);
        rim.addColorStop(0,'#1a1012f0');
        rim.addColorStop(.55,'#050810ea');
        rim.addColorStop(.72,'#181e26cf');
        rim.addColorStop(1,'#0c182000');
        terrain.fillStyle=rim;
        terrain.fillRect(-radius*1.2,-radius*1.2,radius*2.4,radius*2.4);
        for (let j=0;j<52;j++) {
          const a=j*2.39996+i;
          const d=radius*(.29+random(i*53+j)*.72);
          terrain.save();
          terrain.translate(Math.cos(a)*d,Math.sin(a)*d);
          terrain.rotate(a+random(j)*.8);
          const size=radius*(.052+random(i+j)*.078);
          terrain.fillStyle=d<radius*.58 ? (j%3?'#3e2522':'#cf612b') :
            ['#192435','#31404d','#192128','#425566'][j%4];
          terrain.fillRect(-size*.5,-size,size,size*2);
          terrain.fillStyle=j%4?'#08131f':'#a2b1b9';
          terrain.fillRect(-size*.5,-size,size,1);
          terrain.restore();
        }
        terrain.restore();
      }
    }
  }

  // Proyectiles volumétricos con estela discreta y ondas térmicas transversales.
  function plasma(sample, t, color, size) {
    if (t < 0 || t > 1.18) return;
    const steps=Graphics.mode==='lite' ? 10 : 18;
    for (let k = steps-1; k >= 0; k--) {
      const u = t - k * .009;
      if (u < 0 || u > 1) continue;
      const pos = sample(u);
      if (pos.occluded) continue;
      const fade = 1 - k / steps;
      const spread = k * .31 * size;
      const r = (2.3 + 6 * fade) * size;
      const x = pos.x + Math.sin(k * 21 + t * 17) * spread;
      const y = pos.y + Math.cos(k * 11 + t * 13) * spread;
      flare(ctx, x, y, r, .54 * fade, color);
      if (k === 0) {
        flare(ctx, x, y, 27 * size, 1, color);
        ellipse(x, y, 11 * size, .81, color, .82, 1.6, t * 8, 4.3);
      }
    }
  }

  function occupation(x, y, phase, size, side) {
    const color = side === 1 ? '#ff8b72' : '#c697ff';
    const u = clip((phase + .42) / 1.42),
      power = Math.sin(u * Math.PI);
    const r = 80 * size;
    const shaft = Math.sin(u*Math.PI)**2;
    const apex = y-r*1.52*shaft;
    line(ctx,x,y,x,apex,11*size,.21*shaft,color);
    line(ctx,x,y,x,apex,2*size,.94*shaft,'#e1faff');
    flare(ctx,x,apex,27*size,shaft,color);
    for(let beacon=0;beacon<20;beacon++) {
      const angle = beacon*2.4+u;
      const d = size*(27+21*random(beacon));
      const dx = x+Math.cos(angle)*d;
      const dy = y+Math.sin(angle)*d*.42;
      const rise = r*shaft*(.24+.63*random(beacon+36));
      line(ctx,dx,dy,dx,dy-rise,.94*size,shaft*.64,color);
    }
    for (let i = 0; i < 3; i++) {
      const f = (u + i / 3) % 1;
      ellipse(x, y, r * f, .48, '#70f9ff', power * (1 - f), 2);
    }
    for (let k = 0; k < 19; k++) {
      const a = k * tau / 19;
      const X = x + Math.cos(a) * r * .78,
        Y = y + Math.sin(a) * r * .34;
      const height = (.35 + .65 * random(k)) * r * u;
      line(ctx, X, Y, X, Y - height, 3 * size, power * .85, color);
      flare(ctx, X, Y - height, 9 * size, power, color);
    }
    ellipse(x, y - r * u, r * .75, .37, '#a5ffff', power, 2);
    if (phase >= 0) {
      const emblem = document.querySelector(side === 1 ? '#red img' : '#purple img');
      const d = (side === 1 ? 101 : 69) * size;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.sin(phase * Math.PI);
      ctx.shadowColor = color;
      ctx.shadowBlur = 15;
      ctx.drawImage(emblem, x - d / 2, y - d / 2 - r * .55, d, d);
      ctx.restore();
    }
  }

  function route(from, to, points, flat, view, w, h, lane, site) {
    if (!flat) {
      const start = War.cities[from].xyz,
        goal = site===null ? War.cities[to].xyz : Geometry.sites(to)[site].axis;
      return u => {
        const v = V.mul(V.sphere(start, goal, u), 1.017 + Math.sin(Math.PI * u) * (.16 + .04 * lane));
        const pt = project(v, view, w, h);
        pt.occluded = !V.visible(v, view);
        pt.y += Math.sin(Math.PI * u) * lane * 16;
        return pt;
      };
    }
    const a = points[from],
      b = site===null ? points[to] : Geometry.impact(to,site,points,true,view,w,h);
    let dx = b.x - a.x;
    if (Math.abs(dx) > w / 2) dx -= Math.sign(dx) * w;
    return u => ({
      x: (a.x + dx * u + w) % w,
      y: a.y + (b.y - a.y) * u - Math.sin(Math.PI * u) * (28 + lane * 15)
    });
  }

  function explosion(x, y, u, size, color, heavy) {
    const fade = (1 - u) ** 2,
      radius = 1 - fade,
      scale = size * (heavy ? 1.35 : 1);
    ellipse(x, y, (16 + radius * 128) * scale, .76, color, fade, 4);
    ellipse(x, y, (12 + radius * 106) * scale, .77, '#fff7ce', fade, 1.4);
    flare(ctx, x, y, 120 * scale, fade * 1.25, '#ffac4d');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, .08);
    flare(ctx, 0, 0, 250 * scale, fade, '#ffe7b0');
    ctx.restore();

    // La onda exterior arrastra trazas radiales y detona varias bolsas secundarias.
    for (let j = 0; j < (heavy ? 12 : 5); j++) {
      const t = clip((u - .22 * random(j + 20)) * 1.48);
      if (t <= 0 || t >= 1) continue;
      const a = j * 2.39996;
      const d = (18 + 64 * random(j)) * radius * scale;
      const X = x + d * Math.cos(a),
        Y = y + d * Math.sin(a) * .78 - t * 23 * scale;
      const power = (1 - t) ** 2;
      flare(ctx, X, Y, (14 + 35 * Math.sin(t * Math.PI)) * scale, power, '#ff782b');
      ellipse(X, Y, (8 + 34 * t) * scale, .88, '#ffce91', power * .7);
    }

    // Escombros con velocidad radial, gravedad y giro.
    for (let j = 0; j < (heavy ? 82 : 42); j++) {
      const theta = j * 2.39996,
        dx = Math.sin(theta),
        dy = Math.cos(theta);
      const d = radius * (40 + 116 * random(j)) * scale;
      const X = x + dx * d,
        Y = y + dy * d + u * u * 73 * scale;
      line(ctx, X, Y, X - dx * 19 * fade, Y - dy * 19 * fade, 1.6, 1 - u, j % 3 ? '#ffc372' : color);
      if (j % 4 === 0) {
        ctx.save();
        ctx.translate(X, Y);
        ctx.rotate(theta + u * 7);
        ctx.globalAlpha = 1 - u;
        ctx.fillStyle = '#ff8d4a';
        ctx.beginPath();
        ctx.moveTo(-2, -3);
        ctx.lineTo(7, -1);
        ctx.lineTo(4, 4);
        ctx.lineTo(-4, 1);
        ctx.fill();
        ctx.fillStyle = '#291e2c';
        ctx.fillRect(-2, -2, 6, 4);
        ctx.restore();
      }
    }
    for (let j = 0; j < 12; j++) {
      const px = x + Math.sin(j * 39) * radius * 58 * scale,
        py = y + (Math.cos(j * 11) * 46 - 50 * u) * scale;
      flare(ctx, px, py, (15 + 45 * u) * scale, fade * .9, '#ff6a18');
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let j = 0; j < 11; j++) {
      const r = (11 + u * 40) * scale;
      const X = x + Math.sin(j * 41) * radius * 54 * scale,
        Y = y - (u * 90 + Math.cos(j * 65) * radius * 37) * scale;
      const smoke = ctx.createRadialGradient(X, Y, 0, X, Y, r);
      smoke.addColorStop(0, '#2c2630');
      smoke.addColorStop(1, '#32222c00');
      ctx.globalAlpha = Math.sin(u * Math.PI) * .44;
      ctx.fillStyle = smoke;
      ctx.fillRect(X - r, Y - r, 2 * r, 2 * r);
    }
    const shake = fade * scale * (heavy ? 5 : 2.4);
    canvas.parentElement.style.transform = 'translate(' + Math.sin(u * 82) * shake + 'px,' + Math.cos(u * 68) * shake + 'px)';
  }

  // El mismo reloj programa las bocas de fuego y los canales de audio.
  const release = index => .41 + index*.059;

  function formation(bases, shares, i, p, phase, points, flat, view, w, h, color, size) {
    const time = phase+1;
    const axis = War.cities[i].xyz;
    const target = flat ? points[i] : project(axis,view,w,h);
    bases.forEach((from, n) => {
      const row = n%2 ? 1 : -1;
      const launch = n*.044;
      const fire = release(n);
      const site = n%3;
      const path = route(from,i,points,flat,view,w,h,row*.69,site);
      const u = clip((time-launch)/(2-launch));
      if (u<=0 || u>=1) return;
      const origin = War.cities[from].xyz;
      const orbit = V.unit(V.cross(origin,axis));
      const fly = f => {
        const rise = Math.sin(Math.PI*f);
        const travel = .76*rise;
        if (flat) {
          const point = path(travel);
          point.y += row*size*30*Math.sin(f*Math.PI*2);
          return point;
        }
        // El viraje después de lanzar evita cruzar la vertical del impacto.
        const lateral = V.mul(orbit, row*.156*Math.sin(f*Math.PI*2));
        const surface = V.unit(V.add(V.sphere(origin,axis,travel),lateral));
        const height = 1.034+rise*(.276+n*.023);
        const point = V.mul(surface,height);
        return {...project(point,view,w,h),occluded:!V.visible(point,view),point};
      };
      const a = fly(u);
      if (!a.occluded) {
        Fleet.shuttle(ctx,fly,u,size*(1.12+.043*Math.min(5,shares[n])),p,row*.96);
        const glare = Flight.pulse(time,fire,.14);
        if (glare) flare(ctx,a.x,a.y,42*size,glare,color);
      }

      // Los proyectiles salen del lugar donde estaba la nave al disparar.
      const start = fly((fire-launch)/(2-launch));
      const end = Geometry.impact(i,site,points,flat,view,w,h);
      const arrival = Geometry.sites(i)[site].axis;
      const trajectory = f => {
        if (flat) {
          let dx=end.x-start.x;
          if (Math.abs(dx)>w/2) dx-=Math.sign(dx)*w;
          return {x:(start.x+dx*f+w)%w, y:start.y+(end.y-start.y)*f};
        }
        const point = V.add(V.mul(start.point,1-f),V.mul(arrival,1.016*f));
        return {...project(point,view,w,h),occluded:!V.visible(point,view)};
      };
      const flight = (time-fire)/(1-fire);
      plasma(trajectory, flight, color, 1.29*size);
      if (flight>=0 && flight<1) {
        const front=trajectory(flight);
        const tail=trajectory(Math.max(0,flight-.18));
        if (!front.occluded && !tail.occluded && Math.abs(front.x-tail.x)<w*.5)
          line(ctx,front.x,front.y,tail.x,tail.y,1.69*size,.96,'#fff6ee');
      }
    });
    if (phase<0) {
      const lock = Flight.ramp(phase,-1,-.38);
      for (let j=0;j<4;j++) {
        const a = j*Math.PI/2+.24;
        ellipse(target.x,target.y,size*(60-24*lock),.8,color,.81*lock,2,a,.46);
      }
    }
  }

  function effect({
    type,
    i,
    from,
    p,
    bases,
    shares,
    carrier,
    amount
  }, phase, view, points, flat) {
    const {
      w,
      h
    } = surface(canvas, ctx);
    if (!w || !h) return;
    const color = p === 1 ? '#ff3e1a' : '#aa55ff',
      goal = points[i];
    const size = Math.max(.67, Math.min(w, h) / 530);
    const friendly = ['boost', 'move', 'retreat', 'occupy'].includes(type);
    const heavy = ['combo', 'siege', 'jump'].includes(type);
    const {
      x,
      y
    } = goal;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const cyan = '#79f4ff';
    const progress = phase + 1;
    if (type === 'combo') {
      formation(bases,shares,i,p,phase,points,flat,view,w,h,color,size);
    } else if (type === 'boost') {

      // Cápsula de suministro en caída y despliegue de una cúpula hexagonal.
      if (phase < 0) {
        const descent = f => ({
          x: x + Math.sin((1 - f) * 2.3) * size * 48,
          y: y - (1 - f * f) * Math.min(y + 50, 280 * size)
        });
        Fleet.shuttle(ctx, descent, progress, size * 1.1, p, .55);
      }
      Fleet.shield(ctx, x, y, size * 79, phase, cyan);
      for (let j = 0; j < 3; j++) {
        const u = (progress + j / 3) % 1;
        ellipse(x, y - u * 68 * size, (51 - u * 10) * size, .38, cyan, Math.sin(u * Math.PI) * .8);
      }
    } else if (!carrier && phase < .26) {
      if (type === 'siege' && phase < -.6 && points[from].show) {
        const a = points[from];
        flare(ctx, a.x, a.y, (phase + 1) * 160 * size, .9, color);
        ellipse(a.x, a.y, Math.max(1, (-phase - .6) * 90 * size), .76, color, .85);
      }
      for (const origin of bases || [from]) {
        const src = points[origin];
        const count = friendly ? Math.min(3, amount || 2) : type === 'siege' ? 1 : 3;
        for (let j = 0; j < count; j++) {
          const lane = j - (count - 1) / 2;
          const delay = type === 'siege' ? .33 : j * .18;

          // Las ráfagas llegan en tres pulsos. El último coincide con el impacto principal.
          const arrival = friendly || type === 'siege' ? 1 : .76 + j * .12;
          const u = (progress - delay) / (arrival - delay);
          const sample = route(origin, i, points, flat, view, w, h, lane, friendly?null:j);
          if (friendly) {
            if (sample(clip(u)).occluded) continue;
            Fleet.shuttle(ctx, sample, u, size * (lane ? .76 : 1), p, lane);
          } else {
            if (src.show) flare(ctx, src.x, src.y, 52 * size, clip(1 - Math.abs(u) * 4), color);
            plasma(sample, u, color, size * (type === 'siege' ? 1.95 : heavy ? 1.2 : .91));
            if (u >= 1 && u < 1.28 && j < 2 && type !== 'siege') {
              const pulse = (u - 1) / .28;
              const {x:hitX,y:hitY} = sample(1);
              ellipse(hitX, hitY, 4 + 35 * size * pulse, .63, '#ffb872', 1 - pulse, 2);
              flare(ctx, hitX, hitY, 54 * size, 1 - pulse, '#ff9034');
            }
            if (u > 0 && u < 1) {
              const head = sample(u);
              if (head.occluded) continue;
              const rad = type === 'siege' ? 29 : 12;
              ellipse(head.x, head.y, rad * size, .88, color, .64, 1.2, u * tau, 4.7);
              if (type === 'siege') flare(ctx, head.x, head.y, size * 58, .92, '#ff994a');
            }
          }
        }
      }
    }
    if (friendly && phase>=0) {
      // Polvo de frenado y luces sobre tres patas de la zona de toma.
      const optics = Optics.tools(canvas);
      const n = Graphics.mode==='lite' ? 7 : 16;
      const charge = 1-phase;
      for(let j=0; j<n; j++) {
        const a=tau*j/n;
        const r=(.35+.65*random(j+51))*size*(24+74*(1-charge**3));
        const pt=[x+r*Math.cos(a),y+.52*r*Math.sin(a)-phase*size*(12+16*random(j))];
        optics.puff(pt,(10+phase*23)*size,a+phase*1.3,.57*Math.sin(phase*Math.PI),false);
        if (j%3===0) optics.glow(pt,size*11,color,.66*charge);
      }
      for(let j=0;j<3;j++) {
        const a=tau*j/3+phase*.28;
        const pt=[x+Math.cos(a)*28*size,y+Math.sin(a)*14*size];
        const high=[pt[0],pt[1]-size*36*charge];
        optics.streak(pt,high,cyan,size*1.2,charge);
        optics.glow(pt,size*13,cyan,charge);
      }
    }
    if (type === 'occupy') {
      occupation(x, y, phase, size, p);
    } else if (friendly && phase >= 0) {
      const fade = (1 - phase) ** 2;
      ellipse(x, y, 22 + phase * size * 92, .57, cyan, fade, 3);
      flare(ctx, x, y, 95 * size, fade, cyan);
    } else if (!friendly) {
      for (let k = 0; k < 4 && phase < 0; k++) {
        const angle = k * tau / 4 - .18;
        ellipse(x, y, (38 - phase * 38) * size, 1, '#fff3d4', .75, 1.5, angle, .36);
      }
      if (phase >= 0) {
        for(let n=0;n<3;n++) {
          const u=(phase-.104*n)/.79;
          if (u<0 || u>1) continue;
          const hit=Geometry.impact(i,n,points,flat,view,w,h);
          if (!flat && hit.depth<.22) continue;
          explosion(hit.x, hit.y, u, size*(n ? .43:.57), color, heavy);
          Optics.tools(canvas).blast([hit.x,hit.y],u,32*size,i*3+n);
        }
      }
    }
    ctx.restore();
  }
  return {
    aim,
    release,
    effect,
    clear,
    scars,
    project,
    arc
  };
})();
