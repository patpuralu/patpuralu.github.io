// Mallas de las lanzaderas y del acelerador orbital. El eje X local apunta al morro.
const Fleet = (() => {
  const tau = 2 * Math.PI;
  const clip = n => Math.max(0, Math.min(1, n));

  function face(c, vertices, fill, edge, width = 1) {
    c.beginPath();
    for (const [x, y] of vertices) c.lineTo(x, y);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (edge) {
      c.lineWidth = width;
      c.strokeStyle = edge;
      c.stroke();
    }
  }

  function shuttle(ctx, sample, progress, size, side, bank) {
    if (progress <= 0 || progress >= 1) return;
    const pos = sample(progress);
    const start = sample(Math.max(0, progress - .018));
    const end = sample(Math.min(1, progress + .018));
    let dx = end.x - start.x;
    const width = ctx.canvas.clientWidth;
    if (Math.abs(dx) > width / 2) dx -= Math.sign(dx) * width;
    const angle = Math.atan2(end.y - start.y, dx);
    const life = Math.sin(progress * Math.PI);
    ctx.save();
    const intensity = clip(life*7);
    // Las dos estelas siguen el giro en lugar de recortar por la recta del plano.
    const trails = Graphics.mode==='lite' ? 3 : 7;
    const color = side===1 ? '#5bcaff' : '#c876ff';
    let prev=pos;
    ctx.globalCompositeOperation='lighter';
    ctx.lineWidth=Math.max(.78,size*1.35);
    ctx.strokeStyle=color;
    for (let j=1; j<=trails; j++) {
      const q=sample(Math.max(0,progress-j*.019));
      if (q.occluded || Math.abs(q.x-prev.x)>width*.5) break;
      ctx.globalAlpha=.55*intensity*(1-j/(trails+1));
      ctx.beginPath();
      ctx.moveTo(prev.x,prev.y);
      ctx.lineTo(q.x,q.y);
      ctx.stroke();
      prev=q;
    }
    Transport.draw(ctx, pos.x, pos.y, size*(47+41*life), angle, .23*Math.cos(progress*4),
      .86 + bank*.28 + Math.sin(progress*6)*.27, side, intensity);
    ctx.restore();
  }

  // Dos coronas de segmentos en contrarrotación. Las paredes internas proyectan profundidad.
  function gate(ctx, x, y, radius, phase, color, alpha) {
    if (radius < 4 || alpha <= 0) return;
    const slabs = [];
    for (const row of [0, 1]) {
      const count = row ? 8 : 14;
      const spin = phase * (row ? 1.65 : -1.08);
      for (let k = 0; k < count; k++) {
        const a = k * tau / count + spin;
        const b = a + tau / count * .86;
        const outer = row ? .76 : 1.1;
        const inner = row ? .57 : .88;
        function point(angle, r, lift) {
          const depth = Math.sin(angle) * r;
          const lens = 1 / (1 - depth * .127);
          return [
            x + radius * Math.cos(angle) * r * lens,
            y + radius * (.32 * depth + lift - row * .12) * lens
          ];
        }
        const top = [point(a, inner, 0), point(a, outer, 0), point(b, outer, 0), point(b, inner, 0)];
        const wall = [top[1], top[2], point(b, outer, .118), point(a, outer, .118)];
        const strip = [point(a, outer, .035), point(b, outer, .035),
                       point(b, outer, .059), point(a, outer, .059)];
        slabs.push({ top, wall, strip, depth: Math.sin((a + b) * .5) * outer, light: Math.cos(a) });
      }
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'source-over';
    slabs.sort((a, b) => a.depth - b.depth);
    for (const slab of slabs) {
      face(ctx, slab.wall, '#151e31', '#060917');
      face(ctx, slab.top, slab.light > 0 ? '#687f94' : '#405166', '#bed3d9', .65);
      face(ctx, slab.strip, color, color, .65);
    }
    ctx.restore();
  }

  function shield(ctx, x, y, radius, phase, color) {
    const t = clip((phase + 1) * 1.12);
    const fade = 1 - clip(phase);
    const size = radius * t;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = fade;
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, size));
    gradient.addColorStop(0, color + '0a');
    gradient.addColorStop(.82, color + '1a');
    gradient.addColorStop(1, '#c2fbff99');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, tau);
    ctx.fill();
    ctx.clip();
    for (let j = -4; j <= 4; j++) {
      for (let k = -4; k <= 4; k++) {
        const d = size / 5.5;
        const u = 1.5 * j;
        const v = Math.sqrt(3) * (k + (j & 1) * .5) - 1 + t;
        const intensity = Math.sin(phase * 9 + j * 2 + k);
        ctx.globalAlpha = fade * (.23 + .17 * intensity);
        const hexagon = [];
        for (let n = 0; n < 6; n++) {
          const X = u + .94 * Math.cos(n * tau / 6);
          const Y = v + .94 * Math.sin(n * tau / 6);
          const perspective = 1.3 - Math.min(1, (X * X + Y * Y) / 30) * .3;
          hexagon.push([X * d * perspective, Y * d * perspective]);
        }
        face(ctx, hexagon, intensity > .88 ? '#74dbe4' : '#001125', '#7ef9ff', 1);
      }
    }
    ctx.restore();
  }

  return { shuttle, gate, shield };
})();
