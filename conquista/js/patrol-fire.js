// Artillería secundaria del mapa. Su reloj pertenece a la vista, nunca al guardado.
// Se detiene al dejar de dibujar el globo. No hay temporizadores en segundo plano.
const PatrolFire = (() => {
  const {add, mul, sub, unit, dot, clamp, visible} = V;
  const colors = ['', '#ff5231', '#bb5cff'];

  function eligible(s) {
    return !!s.side && s.over === null && s.skirmish === s.round &&
      s.ships[1].weapons > 0 && s.ships[2].weapons > 0 &&
      s.ships[1].hull > 0 && s.ships[2].hull > 0 && Orbital.contact(s);
  }

  // Si el segmento conecta dos patrullas muy separadas por la curvatura,
  // su punto más bajo se eleva sobre la corteza. Nunca cruza el planeta.
  function path(a, b) {
    const delta = sub(b, a);
    const closest = clamp(-dot(a, delta) / Math.max(1e-8, dot(delta, delta)));
    const clearance = Math.hypot(...add(a, mul(delta,closest)));
    const lift = Math.max(0, 1.07 - clearance);
    return u => {
      const q = add(a, mul(delta,u));
      if (!lift) return q;
      return mul(unit(q), Math.max(1.035,Math.hypot(...q) + lift*4*u*(1-u)));
    };
  }

  function clock() {
    let owner = null, last = 0, start = 0, cycle = 0, round = 0;
    let salvo = null;

    function reset() {
      owner = null;
      salvo = null;
    }

    function sample(s, now, allowed) {
      if (!allowed || !eligible(s)) {
        reset();
        return null;
      }
      if (s !== owner || s.round !== round || now-last > 550 || now < last) {
        owner = s;
        last = now;
        round = s.round;
        cycle = 0;
        start = now+2900;
        salvo = null;
      }
      last = now;
      if (now < start) return null;
      if (now-start > 1200) {
        // Separación de 3,4 a 5,2 s entre ráfagas. Nunca se recuperan disparos omitidos.
        start += 3400 + (cycle*971 + round*347) % 1801;
        cycle++;
        salvo = null;
        return null;
      }
      if (!salvo) {
        const first = 1 + ((round+cycle)&1);
        const shot = (p,delay,lane) => ({p,delay,lane});
        salvo = [shot(first,0,-1),shot(first,139,1),
          shot(3-first,345,1),shot(3-first,506,-1)];
        if (cycle%3===1) salvo.push(shot(first,625,0));
      }
      return {elapsed:now-start, salvo};
    }

    return {sample,reset};
  }

  function paint(frame, view, width, scale, project, light, segment) {
    if (!frame || view.poses.length !== 2) return;
    const poses = view.poses;
    for (const shot of frame.salvo) {
      const {p, delay, lane} = shot;
      const age = frame.elapsed - delay;
      if (age < 0 || age > 545) continue;
      const ship = poses[p-1], target = poses[2-p];
      if (ship.side!==p || ship.condition.outage || target.condition.outage) continue;
      if (!shot.from) {
        const facing = dot(ship.bank, sub(target.position,ship.position)) < 0 ? -1 : 1;
        shot.from = Ships.point(ship, facing*(p===1?.24:.119), .069, .13+lane*.098);
        shot.to = Ships.point(target, -.05*lane, .122, .16*lane);
        shot.at = path(shot.from, shot.to);
        const gap = Math.hypot(...sub(shot.from,shot.to));
        shot.duration = 243 + Math.min(gap,2)*77;
        // Efecto corto y seco, solo al inicio de cada pareja y si está a la vista.
        if (age<105 && (delay===0 || delay===345) && visible(shot.from,view)) {
          const x = project(shot.from).x;
          if (x>=0 && x<=width) SFX.play('tracer', 2*x/width-1, 2*project(shot.to).x/width-1, 1, p);
        }
      }
      const u = age/shot.duration;
      const color = colors[p];
      if (age<125 && visible(shot.from,view)) {
        const gun=project(shot.from);
        light(gun.x,gun.y,13*scale,color,.9*(1-age/125));
      }
      if (u>1.3) continue;
      const lead = shot.at(Math.min(1,u));
      const tail = shot.at(Math.max(0,u-.155));
      if (!visible(lead,view) || !visible(tail,view)) continue;
      const a=project(tail), b=project(lead);
      const fade=clamp((1.16-u)/.16);
      segment(a,b,color,6*scale,.18*fade);
      segment(a,b,color,2.4*scale,.94*fade);
      segment(a,b,'#fff5ff',Math.max(.7,scale*.86),.92*fade);
      light(b.x,b.y,6*scale,color,.83*fade);
      if (u>1) light(b.x,b.y,10*scale,color,.83*clamp((1.3-u)/.3));
    }
  }

  return {clock,eligible,path,paint};
})();
