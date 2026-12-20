// Posición estratégica estable + órbita de patrulla. La cobertura se mide desde el centro de patrulla.
const Ships = (() => {
  const {
    add,
    mul,
    sub,
    unit,
    cross,
    east,
    dot,
    sphere,
    camera
  } = V;
  const colors = ['', '#ffb347', '#c679ff'];
  const state = {
    animation: null,
    time: 0,
    fallen: 0,
    departed: 0,
    freeze: false
  };

  // El campo térmico depende de puntos físicos del casco. El escudo no
  // produce quemaduras. El taller y la vuelta al servicio enfrían las placas.
  function damage(s, p, event) {
    const ship = s.ships[p];
    const before = event?.beforeHull?.[p] ?? ship.hull;
    const age = event?.t ?? 0;
    const progress = event?.kind === 'duel' ? Flight.ramp(age,.31,.89) :
      event?.kind === 'intercept' ? Flight.ramp(age,.63,.94) : 1;
    const hull = before + (ship.hull-before)*progress;
    const wear = V.clamp((100-hull)/100);
    const engines = V.clamp(1-ship.engines/100);
    const systems = V.clamp(1-ship.weapons/100);
    const outage = !Orbital.live(s,p);
    const flicker = state.freeze ? .75 : .64+.23*Math.sin(state.time*9.17+p)+
      .13*Math.sin(state.time*21.51);
    return {
      wear, engines, systems, outage,
      heat: Flight.ramp(wear,.09,.91),
      thrust: outage ? .04 : 1 - engines*(.39+.61*flicker),
      lamps: outage ? .05 : 1-systems*(.28+.72*flicker)
    };
  }

  function pose(s, p, view) {
    const ship = s.ships[p];
    const other = s.ships[3 - p];
    const event = state.animation;
    const t = event?.t || 0;
    const active = event?.p === p;
    const final = active && event.kind === 'final';
    const escape = active && event.kind === 'escape';
    const move = active && event.kind === 'orbit';
    const duel = event?.kind === 'duel';
    const sortie = active && event.kind === 'sortie' ? Flight.frame(t, event) : null;
    const strike = sortie && !sortie.home;
    const intercept = active && event.kind === 'intercept';
    const firing = duel || intercept;
    const banking = duel ? Flight.ramp(t,0,.24) * (1-Flight.ramp(t,.74,1)) : 0;
    const dodge = duel ? .32 * Math.sin(t * Math.PI) : 0;
    let axis = sortie ? sortie.axis : move ? sphere(event.start, event.end, V.ease(t)) : ship.pos;
    if (final && event.anchor) axis = event.anchor;
    const side = p === 1 ? 1 : -1;
    if (escape) axis = sphere(event.start, event.end, Flight.ramp(t,.21,.76));
    const drift = state.time * .27 + side;
    const condition = damage(s, p, event);
    const restarting = active && event.kind === 'online';
    const launch = restarting ? Flight.ramp(t,.26,.81) : 1;
    const disabled = ship.recovery && !final && !move && !duel;
    const list = disabled ? 1 : 1-launch;
    const idle = 1 - .78*list;
    const orbit = east(axis);
    const north = unit(cross(axis, orbit));

    // Dos naves sobre la misma ciudad mantienen una separación lateral.
    const arrival = event?.kind === 'orbit' && !active ? sphere(event.start, event.end, V.ease(t)) : other.pos;
    const separation = strike ? 0 : .205 * V.ease(1 - V.angle(axis, arrival) / .49);
    const dx = Math.cos(drift) * .081 * idle + Math.sin(t * 6.28) * dodge * .25 * side + side * separation;
    const dy = Math.sin(drift) * .052 * idle + Math.sin(t * 7.45) * dodge * .29 * side;
    axis = unit(add(axis, add(mul(orbit, dx), mul(north, dy))));
    let radius = 1.32 - .138*list + .02 * Math.sin(drift) + .13 * dodge;
    const falling = final ? Flight.ramp(t, .46, .855) : 0;
    if (strike) radius += .084;
    if (final) {
      axis = unit(add(axis, mul(orbit, .32 * falling * side)));
      radius -= .385 * falling;
    }
    let position = mul(axis, radius);
    const facing = unit(sub(other.pos, mul(axis, dot(axis, other.pos))));

    // Girar en el plano tangente antes de acelerar y recuperar la patrulla al frenar.
    const course = mul(orbit, side);
    const drive = move ? V.ease(t * 6) * V.ease((1 - t) * 6) : 0;
    let direction = facing;
    let turn = 0;
    if (duel) turn = .91 * banking;
    if (active && event.kind === 'intercept') turn += .72 * Math.sin(Math.PI * t);
    if (move) {
      const along = V.ease(t);
      const next = sphere(event.start, event.end, along + .002);
      direction = unit(sub(next, sphere(event.start, event.end, along)));
      turn = drive;
    }
    if (strike) {
      direction = unit(sub(event.end, mul(axis, dot(axis, event.end))));
      turn = 1;
    }
    const tangent = unit(cross(axis, course));
    const heading = Math.atan2(dot(tangent, direction), dot(course, direction));

    // Evitar saltos de 360° al cruzar el meridiano posterior de la nave.
    let unwrapped = heading;
    if (event && turn > 0) {
      if (!event.headings) event.headings = {};
      const last = event.headings[p] ?? heading;
      unwrapped = last + Math.atan2(Math.sin(heading - last), Math.cos(heading - last));
      event.headings[p] = unwrapped;
    }
    const yaw = unwrapped * turn;
    let forward = unit(add(mul(course, Math.cos(yaw)), mul(tangent, Math.sin(yaw))));
    const salvo = firing ? [.14,.27,.39,.55,.69].reduce((sum, at) =>
      sum + Flight.pulse(t, at + .028*p, .045), 0) : 0;
    const kick = strike && !event.peaceful ? Flight.pulse(t, event.fire ?? .47, .064) : salvo;
    if (strike) forward = unit(sub(event.end, position));
    position = sub(position, mul(forward, .027*kick));
    const right = unit(cross(axis, forward));
    const up = unit(cross(forward, right));
    const roll = side*.37*list + .08 * Math.sin(2 * drift) + dodge * Math.sin(t * 14) * .72 +
      (final ? t*t*4.8 + .14*Math.sin(t*35)*t : strike ? .33*side : 0);
    const bank = add(mul(right, Math.cos(roll)), mul(up, Math.sin(roll)));
    const normal = unit(cross(forward, bank));
    const warp = escape ? 1 - Flight.ramp(t,.08,.23) + Flight.ramp(t,.73,.92) : 1;
    const size = .41 * (sortie ? sortie.size : warp);
    const broken = final ? Flight.ramp(t, .18, .77) : 0;
    const fragments = broken ? Flight.fracture(t, event.matrices) : null;
    const failure = final ? (1 - Flight.ramp(t, .18, .56)) * (.57 + .43*Math.cos(t*92)) : 1;
    const power = condition.thrust * (1 - .88*list) * (1 - falling) * (1 + .8*drive + .53*banking) * failure;
    const flash = final ? Flight.pulse(t,.12,.08) + Flight.pulse(t,.32,.068) +
      Flight.pulse(t,.53,.105) + Flight.pulse(t,.745,.084) :
      .58*kick + (sortie ? sortie.flare : 0);
    return {
      condition,
      center: camera(position, view),
      side: p,
      position,
      axis,
      bank,
      normal,
      forward,
      size,
      power,
      broken,
      fragments,
      sortie,
      flash,
      basis: [...camera(bank, view), ...camera(normal, view), ...camera(forward, view)],
      debris: final && t > .84,
      hidden: p === state.fallen || p === state.departed || size < .009
    };
  }

  function poses(s, view, now) {
    if (!state.freeze) state.time = now * .001;
    return [pose(s, 1, view), pose(s, 2, view)].filter(x => !x.hidden);
  }

  function point(pose, x, y, z) {
    let v = add(mul(pose.bank, x), mul(pose.normal, y));
    v = add(v, mul(pose.forward, z));
    return add(pose.position, mul(v, pose.size));
  }
  return {
    state,
    poses,
    damage,
    point,
    colors
  };
})();
