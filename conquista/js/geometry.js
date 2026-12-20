/* Camera and tracer geometry share the projection used by the GLB renderer. */
const Geometry = (() => {

  function project(v, view, w, h) {
    const c = Math.cos(view.yaw),
      s = Math.sin(view.yaw),
      a = Math.cos(view.pitch),
      b = Math.sin(view.pitch);
    const x = c * v[0] + s * v[2],
      z = c * v[2] - s * v[0],
      y = v[1],
      depth = b * y + a * z;
    const k = 1.56 * view.zoom * Math.min(w, h) / (4.2 - depth);
    return {
      x: w / 2 + k * x,
      y: h / 2 - k * (a * y - b * z),
      depth
    };
  }

  function arc(u, v, t, height = 0) {
    const x = u[0] * (1 - t) + v[0] * t,
      y = u[1] * (1 - t) + v[1] * t,
      z = u[2] * (1 - t) + v[2] * t;
    const r = (1 + Math.sin(t * Math.PI) * height) / Math.hypot(x, y, z);
    return [x * r, y * r, z * r];
  }

  function aim(from, i) {
    const goal = War.cities[i].xyz;
    const v = from === undefined ? goal : arc(War.cities[from].xyz, goal, .54);
    return {
      yaw: -Math.atan2(v[0], v[2]),
      pitch: Math.asin(v[1]),
      zoom: 1.12
    };
  }
  // Tres objetivos físicos por ciudad, tangentes a la esfera y separados
  // del distintivo. Una misma tabla alimenta los trazadores, el relieve y el mapa plano.
  function sites(i) {
    const city=War.cities[i];
    if (city.impacts) return city.impacts;
    const axis=city.xyz, right=V.east(axis), up=V.unit(V.cross(axis,right));
    const dist=Math.min(...city.links.map(k=>V.angle(axis,War.cities[k].xyz)));
    const radius=Math.min(.219,dist*.322);
    city.impacts=[0,1,2].map(n=>{
      const a=i*2.39+n*2.0944;
      const r=radius*(.79+.19*Math.sin(i*8+n*4));
      const x=Math.cos(a)*r, y=Math.sin(a)*r;
      return {x,y,axis:V.unit(V.add(axis,V.add(V.mul(right,x),V.mul(up,y))))};
    });
    return city.impacts;
  }

  function impact(i,n,points,flat,view,w,h) {
    const site=sites(i)[n];
    if (!flat) return project(site.axis,view,w,h);
    const scale=Math.min(w/4,h*4/points.length)*1.44;
    return {x:points[i].x+site.x*scale,y:points[i].y-site.y*scale,depth:1};
  }

  return {
    sites,
    impact,
    project,
    arc,
    aim
  };
})();
