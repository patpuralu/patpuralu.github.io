// Rasterización por software de las mismas caras OBJ. La profundidad inicial es
// la primera intersección del rayo de cámara con la esfera del modo ligero.
const ShipLite = (() => {
  let image, depth, width, height, scale;
  // El lienzo del mapa no cambia de tamaño en las tomas de primer plano.
  // Una superficie por bando evita alternar continuamente dos resoluciones.
  const frames = new Map();
  let ctx;

  function prepare(view, shot, side) {
    const key = shot ? side : 0;
    let layer = frames.get(key);
    if (!layer) {
      const canvas = shot ? document.createElement('canvas') : document.getElementById('shipCanvas');
      layer = {canvas, ctx: canvas.getContext('2d')};
      frames.set(key, layer);
    }
    const canvas = layer.canvas;
    const ratio = shot ? 1 : Math.min(1, 960 / canvas.clientWidth);
    const w = shot ? shot.w : Math.round(canvas.clientWidth * ratio);
    const h = shot ? shot.h : Math.round(canvas.clientHeight * ratio);
    if (!w || !h) return false;
    ctx = layer.ctx;
    width = w;
    height = h;
    if (!layer.depth || canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      layer.depth = new Float32Array(w*h);
      layer.image = ctx.createImageData(w,h);
    }
    image = layer.image;
    depth = layer.depth;
    scale = shot ? shot.focal : Math.min(width, height) * 1.56 * view.zoom;
    depth.fill(-20);
    image.data.fill(0);
    return true;
  }

  function transform(mesh, pose) {
    const {
      data: d,
      projected: v
    } = mesh;
    const {
      center: c,
      basis: b,
      size,
      fragments: m
    } = pose;
    const wear = pose.condition?.wear || 0;
    const radius = .033*wear*wear;
    const light = n => -.48 * b[n] + .76 * b[n + 1] + .59 * b[n + 2];
    const lx = light(0),
      ly = light(3),
      lz = light(6);
    for (let k = 0, j = 0; k < d.length; k += 9, j += 6) {
      const a = d[k], h = d[k+1], u = d[k+2];
      let x = a*size, y = h*size, z = u*size;
      let nx = d[k+3], ny = d[k+4], nz = d[k+5];
      if (m) {
        const i = 12*d[k+8];
        x = (m[i]*a + m[i+1]*h + m[i+2]*u + m[i+3])*size;
        y = (m[i+4]*a + m[i+5]*h + m[i+6]*u + m[i+7])*size;
        z = (m[i+8]*a + m[i+9]*h + m[i+10]*u + m[i+11])*size;
        nx = m[i]*d[k+3] + m[i+1]*d[k+4] + m[i+2]*d[k+5];
        ny = m[i+4]*d[k+3] + m[i+5]*d[k+4] + m[i+6]*d[k+5];
        nz = m[i+8]*d[k+3] + m[i+9]*d[k+4] + m[i+10]*d[k+5];
      }
      const Z = c[2] + b[2] * x + b[5] * y + b[8] * z;
      const f = scale / (4.2 - Z);
      v[j] = width / 2 + f * (c[0] + b[0] * x + b[3] * y + b[6] * z);
      v[j + 1] = height / 2 - f * (c[1] + b[1] * x + b[4] * y + b[7] * z);
      v[j + 2] = Z;
      v[j + 3] = d[k + 6];
      v[j + 4] = d[k + 7];
      const key = Math.max(0, lx * nx + ly * ny + lz * nz);
      const edge = 1 - Math.min(1, Math.abs(b[2]*nx + b[5]*ny + b[8]*nz));
      let shade = pose.closeup ? .214 + 1.21*key + .91*edge**4 : .66 + 1.53*key;
      if (wear>.012) {
        const d2 = Math.min((a-.094)**2+(u+.252)**2,
          (a+.076)**2+(u-.042)**2+.002, (a-.045)**2+(u-.28)**2+.005);
        if (d2 < radius) shade *= 1-.86*(1-d2/radius);
      }
      v[j+5] = shade;
    }
  }

  function raster(mesh, pose) {
    const {
      indices,
      projected: v,
      maps
    } = mesh;
    const [base, glow, normal] = maps;
    const size = mesh.mapSize;
    const mask = size - 1;
    const light = (mesh.engine ? 2 + pose.power * 2 : 2) * (pose.condition?.lamps ?? 1);
    const out = image.data;
    const closeup = pose.closeup;
    const px = width / 2, py = height / 2;
    const inverse = 1 / (scale * scale);
    for (let n = 0; n < indices.length; n += 3) {
      const a = indices[n] * 6,
        b = indices[n + 1] * 6,
        c = indices[n + 2] * 6;
      const ax = v[a],
        ay = v[a + 1],
        bx = v[b],
        by = v[b + 1],
        cx = v[c],
        cy = v[c + 1];
      const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(det) < .01) continue;
      const left = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const right = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
      const top = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      const bottom = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
      if (right < left || bottom < top) continue;
      const za = 1 / (4.2 - v[a+2]), zb = 1 / (4.2 - v[b+2]), zc = 1 / (4.2 - v[c+2]);
      const ux = (by - cy) / det, uy = (cx - bx) / det;
      const qx = (cy - ay) / det, qy = (ax - cx) / det;
      for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
          const u = ux * (x + .5 - cx) + uy * (y + .5 - cy);
          if (u < 0) continue;
          const q = qx * (x + .5 - cx) + qy * (y + .5 - cy);
          const r = 1 - u - q;
          if (q < 0 || r < 0) continue;
          const pixel = y * width + x;
          const Z = v[a + 2] * u + v[b + 2] * q + v[c + 2] * r;
          if (Z <= depth[pixel]) continue;
          if (!closeup) {
            const d2 = ((x - px) ** 2 + (y - py) ** 2) * inverse;
            const disc = 1 - 16.64 * d2;
            if (disc >= 0 && Z < 4.2 - (4.2 - Math.sqrt(disc)) / (1 + d2)) continue;
          }
          depth[pixel] = Z;
          // Interpolación en perspectiva. Evita que las placas resbalen en los giros.
          const div = 1 / (u*za + q*zb + r*zc);
          const A = u*za*div, B = q*zb*div, C = 1-A-B;
          const U = Math.floor((A*v[a+3] + B*v[b+3] + C*v[c+3]) * size) & mask;
          const W = Math.floor((A*v[a+4] + B*v[b+4] + C*v[c+4]) * size) & mask;
          const p = (U + W*size) * 4;
          const shade = A*v[a+5] + B*v[b+5] + C*v[c+5] + (normal[p+1] - normal[p]) * .0027;
          const rim = closeup ? Math.max(0, .89-shade) * 25 : 0;
          const spec = closeup ? Math.max(0, shade-1.28)**2 * 83 : 0;
          const warmth = pose.side === 1;
          out[4*pixel] = base[p]*shade + glow[p]*light + pose.flash*235 + spec + rim*.39;
          out[4*pixel+1] = base[p+1]*shade + glow[p+1]*light + pose.flash*115 + spec + rim*(warmth?.89:.49);
          out[4*pixel+2] = base[p+2]*shade + glow[p+2]*light + pose.flash*36 + spec + rim*1.72 + (closeup ? 7 : 0);
          out[4 * pixel + 3] = 255;
        }
      }
    }
  }

  function draw(view, poses, shot = null) {
    if (!prepare(view, shot, poses[0]?.side || 1)) return;
    for (const pose of poses) {
      if (pose.debris) continue;
      for (const part of ShipModels.meshes[pose.side]) {
        transform(part, pose);
        raster(part, pose);
      }
    }
    ctx.putImageData(image, 0, 0);
    return ctx.canvas;
  }
  return {
    draw
  };
})();
