// Cinemática común a WebGL y al renderizado por software.
// La maniobra usa una posición temporal, nunca modifica el sector del guardado.
const Flight = (() => {
  const {add, mul, unit, cross, east, ease, clamp} = V;
  const ramp = (t, from, to) => ease((t - from) / (to - from));
  const pulse = (t, at, duration) => Math.pow(Math.max(0, 1 - Math.abs(t - at) / duration), 2);

  function jumpAxis(target, side) {
    const right = east(target);
    const north = unit(cross(target, right));
    return unit(add(target, add(mul(right, side === 1 ? -.56 : .56), mul(north, .41))));
  }

  function frame(t, event) {
    const outbound = t < .2;
    const inbound = t > .86;
    const home = outbound || inbound;
    const size = outbound ? 1 - ramp(t, .055, .155) :
      inbound ? ramp(t, .89, .985) :
      ramp(t, .245, .35) * (1 - ramp(t, .75, .83));
    const flare = pulse(t, .13, .12) + pulse(t, .285, .1) +
      pulse(t, .81, .1) + pulse(t, .925, .085);
    return {
      axis: home ? event.start : event.station,
      size,
      home,
      flare,
      inTransit: t > .14 && t < .93,
      camera: ramp(t, .125, .295) * (1 - ramp(t, .775, .94))
    };
  }

  // Una matriz afín por sección. Cada ala, propulsor y pieza del casco tiene
  // su propio centro, impulso, eje de giro e instante de desprendimiento.
  const pieces = Array.from({length: 24}, (_, id) => {
    const side = id % 2 ? 1 : -1;
    const outer = id % 4 >= 2;
    const z = (Math.floor(id / 4) + .5) / 6 - .5;
    const a = id * 2.399963;
    return {
      center: [side * (outer ? .27 : .065), 0, z],
      spin: unit([Math.sin(a), Math.cos(a * 3), Math.sin(a * 5 + .7)]),
      velocity: [side * (outer ? .92 : .27) * (1 + .3 * Math.cos(a)), .62 * Math.sin(a), z * 1.63],
      delay: (outer ? .21 : .41) + .17 * (1 - Math.abs(z) * 2) + .035 * Math.cos(a),
      speed: (3.4 + 3 * Math.abs(Math.sin(a))) * side
    };
  });

  function fracture(t, matrices) {
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i];
      const u = clamp((t - piece.delay) / .46);
      const angle = piece.speed * u * u;
      const sine = Math.sin(angle), cosine = Math.cos(angle), d = 1 - cosine;
      const [x,y,z] = piece.spin;
      const [a,b,c] = piece.center;
      const [vx,vy,vz] = piece.velocity;
      const o = 12 * i;
      const m = matrices;
      m[o] = cosine + x*x*d;
      m[o+1] = x*y*d - z*sine;
      m[o+2] = x*z*d + y*sine;
      m[o+4] = y*x*d + z*sine;
      m[o+5] = cosine + y*y*d;
      m[o+6] = y*z*d - x*sine;
      m[o+8] = z*x*d - y*sine;
      m[o+9] = z*y*d + x*sine;
      m[o+10] = cosine + z*z*d;
      const impulse = u * (.75 + .2*u);
      m[o+3] = a + impulse*vx - (a*m[o] + b*m[o+1] + c*m[o+2]);
      m[o+7] = b + impulse*vy - (a*m[o+4] + b*m[o+5] + c*m[o+6]);
      m[o+11] = c + impulse*vz - (a*m[o+8] + b*m[o+9] + c*m[o+10]);
    }
    return matrices;
  }

  // Las mismas posiciones de los fragmentos se usan para las chispas y las estelas.
  function fragment(pose, i) {
    const m = pose.fragments;
    const [x,y,z] = pieces[i].center;
    const row = k => x*m[k] + y*m[k+1] + z*m[k+2] + m[k+3];
    return Ships.point(pose, row(i*12), row(i*12+4), row(i*12+8));
  }

  return {jumpAxis, frame, fracture, fragment, pieces, pulse, ramp};
})();
