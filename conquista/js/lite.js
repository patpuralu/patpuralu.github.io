/* Software sphere renderer for browsers without WebGL2.
   Its six texture faces are baked from the portfolio GLB in object coordinates. */
const LitePlanet = async () => {
  const img = document.getElementById('baked');
  img.src = window.cybertronSkin;
  await img.decode();
  const sheet = document.createElement('canvas'),
    face = img.naturalWidth / 3;
  sheet.width = 3 * face;
  sheet.height = 2 * face;
  const source = sheet.getContext('2d', {
    willReadFrequently: true
  });
  source.drawImage(img, 0, 0);
  const texture = source.getImageData(0, 0, sheet.width, sheet.height).data;
  const cv = document.getElementById('lite'),
    ctx = cv.getContext('2d');
  let centers = new Float32Array(War.cities.flatMap(c => c.xyz));
  const territory = new Uint8Array(texture.length / 4),
    edge = new Uint8Array(territory.length);
  const colors = [[24, 86, 145], [253, 39, 22], [153, 51, 255]];
  let frame, rays;

  // Trace only the visible side of a unit sphere, viewed from (0,0,4.2).
  function setup(size) {
    cv.width = cv.height = size;
    frame = ctx.createImageData(size, size);
    rays = new Float32Array(size * size * 5);
    for (let i = 0, k = 0; i < size * size; i++, k += 5) {
      const x = ((i % size + .5) / size - .5) / 1.56,
        y = (.5 - (Math.floor(i / size) + .5) / size) / 1.56;
      const d = 1 - 16.64 * (x * x + y * y);
      if (d < 0) continue;
      const t = (4.2 - Math.sqrt(d)) / (1 + x * x + y * y),
        X = x * t,
        Y = y * t,
        Z = 4.2 - t;
      rays[k] = X;
      rays[k + 1] = Y;
      rays[k + 2] = Z;
      rays[k + 3] = .36 + .84 * Math.max(0, -.64 * X + .56 * Y + .59 * Z);
      rays[k + 4] = Math.pow(1 - Math.sqrt(d), 3.2);
    }
  }

  function cache(idx, x, y, z) {
    let high = -2,
      second = -2,
      best = 0;
    for (let j = 0; j < centers.length; j += 3) {
      const dot = centers[j] * x + centers[j + 1] * y + centers[j + 2] * z;
      if (dot > high) {
        second = high;
        high = dot;
        best = j / 3;
      } else if (dot > second) second = dot;
    }
    territory[idx] = best + 1;
    edge[idx] = Math.floor(230 * Math.exp(-105 * (high - second)));
  }
  return ({
    yaw,
    pitch,
    zoom
  }, owners, moving = false) => {
    if (centers.length !== owners.length * 3) {
      centers = new Float32Array(War.cities.flatMap(c => c.xyz));
      territory.fill(0);
    }
    const box = document.getElementById('stage');
    const side = zoom * Math.min(box.clientWidth, box.clientHeight);
    const preset = Graphics.preset;
    const size = moving ? preset.motion : Math.max(64, Math.min(preset.limit, 880,
      Math.round(side * Math.min(preset.ratio,devicePixelRatio || 1))));
    cv.style.width = cv.style.height = side + 'px';
    if (cv.width !== size || !frame) setup(size);
    const data = frame.data,
      cs = Math.cos(yaw),
      sn = Math.sin(yaw),
      a = Math.cos(pitch),
      b = Math.sin(pitch);
    for (let k = 0, i = 0; k < rays.length; k += 5, i += 4) {
      const light = rays[k + 3];
      if (!light) continue;
      const X = rays[k],
        Y = rays[k + 1],
        Z = rays[k + 2],
        z0 = -b * Y + a * Z;
      const x = cs * X - sn * z0,
        y = a * Y + b * Z,
        z = sn * X + cs * z0;
      const ax = Math.abs(x),
        ay = Math.abs(y),
        az = Math.abs(z);
      let u, v, f;
      if (az >= ax && az >= ay) {
        f = z > 0 ? 0 : 2;
        u = x / z;
        v = -y / az;
      } else if (ax >= ay) {
        f = x > 0 ? 1 : 3;
        u = -z / x;
        v = -y / ax;
      } else {
        f = y > 0 ? 4 : 5;
        u = x / ay;
        v = z / y;
      }
      const ix = f % 3 * face + Math.min(face - 1, Math.floor((1 + u) * face * .5));
      const iy = (f > 2 ? face : 0) + Math.min(face - 1, Math.floor((1 + v) * face * .5));
      const idx = iy * face * 3 + ix,
        off = idx * 4;
      if (!territory[idx]) cache(idx, x, y, z);
      const team = owners[territory[idx] - 1],
        c = colors[team],
        rim = rays[k + 4];
      const strength = (team ? .23 : .07) + edge[idx] / 240;
      data[i] = texture[off] * light + c[0] * strength + 42 * rim;
      data[i + 1] = texture[off + 1] * light + c[1] * strength + 115 * rim + edge[idx] * .23;
      data[i + 2] = texture[off + 2] * light + c[2] * strength + 192 * rim;
      data[i + 3] = 255;
    }
    ctx.putImageData(frame, 0, 0);
  };
};
