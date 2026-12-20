// Cada vértice conserva su terna posición/UV/normal. No se suprimen caras.
const OBJ = (() => {

  function parse(text, side) {
    const positions = [],
      normals = [],
      uvs = [],
      groups = [];
    let group;
    for (const line of text.split(/\r?\n/)) {
      const [tag, ...args] = line.trim().split(/\s+/);
      if (tag === 'v') positions.push(args.map(Number));
      if (tag === 'vn') normals.push(args.map(Number));
      if (tag === 'vt') uvs.push(args.map(Number));
      if (tag === 'usemtl') {
        group = {
          name: args[0],
          faces: []
        };
        groups.push(group);
      }
      if (tag === 'f') {
        if (!group || args.length !== 3) throw Error('OBJ: invalid face');
        group.faces.push(args.map(token => token.split('/').map(x => Number(x) - 1)));
      }
    }
    if (!groups.length || !uvs.length || !normals.length) throw Error('OBJ: missing mesh data');
    const min = [Infinity, Infinity, Infinity],
      max = min.map(x => -x);
    for (const v of positions) for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], v[k]);
      max[k] = Math.max(max[k], v[k]);
    }
    const size = Math.max(...max.map((v, k) => v - min[k]));
    const direction = side === 1 ? 1 : -1;
    const axis = [direction, 1, direction];
    const vertices = positions.map(v => v.map((x, k) => axis[k] * (x - (min[k] + max[k]) / 2) / size));
    return groups.map(({
      name,
      faces
    }) => {
      const buffer = [],
        indices = [],
        lookup = new Map();
      for (const tri of faces) {

        // Agrupar por sección longitudinal y semiala permite desprender piezas enteras.
        const center = tri.reduce((sum, [i]) => sum + vertices[i][2], 0) / 3;
        const x = tri.reduce((sum, [i]) => sum + vertices[i][0], 0) / 3;
        const section = Math.max(0, Math.min(5, Math.floor((center + .5) * 6)));
        const part = section * 4 + Number(x > 0) + (Math.abs(x) > .135 ? 2 : 0);
        for (const [i, t, n] of tri) {
          const key = [i, t, n, part].join('/');
          if (!lookup.has(key)) {
            const normal = normals[n].map((x, k) => x * axis[k]);
            const uv = uvs[t];
            if (Math.abs(Math.hypot(...normal) - 1) > .02) throw Error('OBJ: invalid normal');
            lookup.set(key, buffer.length / 9);
            buffer.push(...vertices[i], ...normal, uv[0], 1 - uv[1], part);
          }
          indices.push(lookup.get(key));
        }
      }
      if (!buffer.every(Number.isFinite) || lookup.size > 65535) throw Error('OBJ: invalid data');
      return {
        name,
        data: new Float32Array(buffer),
        indices: new Uint16Array(indices)
      };
    });
  }
  return {
    parse
  };
})();
