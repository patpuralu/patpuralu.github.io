// La energía orbital se contabiliza aparte de las órdenes de superficie.
// El movimiento estratégico se valida por ronda, incluso sin energía.
const Orbital = (() => {
  const limits = Object.freeze({ shield: 30, energy: 6, recharge: 2, jump: 3 });

  const specs = {
    shield: [2, 2, 'Escudo orbital', 'Orbital shield'],
    precision: [3, 2, 'Bombardeo de precisión', 'Precision strike'],
    cover: [2, 3, 'Cobertura defensiva', 'Defensive cover'],
    deploy: [3, 3, 'Desembarco', 'Landing pods'],
    heavy: [4, 3, 'Bombardeo pesado', 'Heavy barrage'],
    salvo: [4, 3, 'Saturación', 'Saturation'],
    intercept: [3, 2, 'Interceptar', 'Intercept'],
    rebuild: [0, 0, 'Reparar nave', 'Repair ship'],
    repair: [2, 2, 'Reparación', 'Repair']
  };
  const sets = [[], ['shield', 'precision', 'cover', 'deploy', 'repair'], ['heavy', 'salvo', 'intercept', 'deploy', 'repair']];
  const names = ['', 'ARK', 'NEMESIS'];
  const position = (s, p) => s.ships[p].pos;
  const map = s => Cities.maps[s.level];

  // El sector real manda sobre la patrulla dibujada. Las posiciones iniciales y
  // los guardados sin maniobras usan el centro de ciudad más próximo.
  function sector(s, p) {
    const ship = s.ships[p];
    if (ship.sector >= 0) return ship.sector;

    let best = -Infinity;
    let nearest = 0;
    for (const city of map(s)) {
      const alignment = V.dot(ship.pos, city.xyz);
      if (alignment > best) {
        best = alignment;
        nearest = city.i;
      }
    }
    return nearest;
  }

  function adjacent(s, a, b) {
    const city = map(s)[a];
    return !!city && (a === b || city.links.includes(b));
  }

  // La maniobra, el piloto rival y el combate consultan el mismo enlace.
  function contactAt(s, p, destination) {
    return live(s, 1) && live(s, 2)
      && !disengaged(s, 1) && !disengaged(s, 2)
      && adjacent(s, destination, sector(s, 3 - p));
  }

  function contact(s) {
    return contactAt(s, 1, sector(s, 1));
  }

  function canDuel(s) {
    return s.over === null && s.skirmish !== s.round && contact(s);
  }

  const distance = (s, p, i) => V.angle(position(s, p), map(s)[i].xyz);
  const live = (s, p) => !s.ships[p].recovery && s.ships[p].offline < s.round;
  const covers = (s, p, i) => live(s, p) && distance(s, p, i) <= Sectors.reach(s,p);
  const protectedCity = (s, i) => s.owner[i] !== 0 && s.guard[i] >= s.round;
  const defence = (s, i) => s.units[i] + (protectedCity(s, i) ? 2 : 0)
    + Sectors.defense(s,i,s.units[i],protectedCity(s,i));

  function jumpReady(s,p,i) {
    if (!s.jump[p]) return false;
    if (live(s,p) ? s.ships[p].power < limits.jump : !s.left) return false;
    return s.owner[i] === p ? s.units[i] >= 2 : s.units[i] <= 3;
  }

  function create(p) {
    return {
      pos: p === 1 ? V.from(.71, .15) : V.from(-.49, 1.91),
      escaped: false,
      protectedUntil: 0,
      sector: -1,
      moved: 0,
      hull: 100,
      shield: limits.shield,
      engines: 100,
      weapons: 100,
      power: limits.energy,
      reserve: 6,
      offline: 0,
      cooldown: {}
    };
  }

  // Un único salto de rescate por partida. Prima una base aliada fuera de contacto.
  function haven(s, p) {
    const ship = s.ships[p];
    if (!live(s,p) || ship.escaped || ship.hull > 45 || s.over !== null) return null;
    const rival = sector(s, 3 - p);
    const safe = map(s).filter(c => !adjacent(s, c.i, rival)
      && distance(s, 3 - p, c.i) >= 1.42 && distance(s, p, c.i) > .25);
    const value = c => (s.owner[c.i] === p ? 6 : s.owner[c.i] ? 0 : 3) + distance(s,3-p,c.i);
    const choice = safe.sort((a,b) => value(b)-value(a))[0];
    return choice ? choice.i : null;
  }

  function disengaged(s,p) {
    return s.ships[p].protectedUntil >= s.round;
  }

  function check(s, p, cmd) {
    const {
      type,
      i
    } = cmd;
    const ship = s.ships[p];
    const own = s.owner[i] === p;
    const enemy = s.owner[i] === 3 - p;
    const result = {
      type,
      i,
      ok: false,
      orbital: true,
      cost: 0
    };

    function deny(reason) {
      return {
        ...result,
        reason
      };
    }
    if (type === 'rebuild') {
      const job = ship.recovery;
      if (!job || job.sector !== i) return deny('wrong');
      if (!own) return deny('ally');
      if (job.started) return deny('wait');
      return {...result, ok:true};
    }
    if (!live(s, p)) return deny('offline');
    if (type === 'escape') {
      if (ship.escaped) return deny('spent');
      if (ship.hull > 45) return deny('healthy');
      if (i !== haven(s,p)) return deny('unsafe');
      return {...result, ok:true};
    }
    if (type === 'orbit') {
      if ((disengaged(s,p) || disengaged(s,3-p)) && adjacent(s, i, sector(s, 3 - p))) return deny('truce');
      if (ship.moved === s.round) return deny('moved');
      if (distance(s, p, i) < .015) return deny('here');
      if (distance(s, p, i) > (ship.engines < 50 ? 1.28 : ship.engines < 75 ? 2.14 : Math.PI)) return deny('range');
      return {
        ...result,
        ok: true,
        cost: 0
      };
    }
    if (disengaged(s,p) && ['intercept','precision','heavy','salvo'].includes(type)) return deny('truce');
    if (!sets[p].includes(type)) return deny('wrong');
    if (ship.cooldown[type] > s.round) return deny('wait');
    if (ship.power < specs[type][0]) return deny('power');
    if (type === 'repair') {
      if (contact(s) && live(s, 3 - p)) return deny('unsafe');
      if (ship.hull === 100 && ship.shield === limits.shield && ship.engines === 100 && ship.weapons === 100) return deny('intact');
    } else if (type === 'intercept') {
      if (!contact(s) || !live(s, 3 - p)) return deny('noContact');
    } else {
      if (!covers(s, p, i)) return deny('range');
      if (['shield', 'cover', 'deploy'].includes(type)) {
        if (!own) return deny('ally');
        if (type === 'deploy' && (!ship.reserve || s.units[i] >= Cities.capacity)) return deny('full');
        if (type === 'shield' && protectedCity(s, i)) return deny('guarded');
        if (type === 'cover' && ![i, ...map(s)[i].links].some(k => s.owner[k] === p && covers(s, p, k) && !protectedCity(s, k))) return deny('guarded');
      } else {
        if (!enemy) return deny('hostile');
        if (s.units[i] <= 1 && !protectedCity(s, i)) return deny('weak');
      }
    }
    return {
      ...result,
      ok: true
    };
  }

  function hit(ship, amount) {
    const absorbed = Math.min(ship.shield, amount);
    ship.shield -= absorbed;
    const damage = amount - absorbed;
    ship.hull = Math.max(1, ship.hull - damage);
    ship.engines = Math.max(10, ship.engines - Math.ceil(damage * .9));
    ship.weapons = Math.max(10, ship.weapons - Math.ceil(damage * .86));
  }

  function disable(s, p) {
    const ship = s.ships[p];
    if (ship.hull > 15 || !live(s,p)) return;
    strand(s,p);
    Chronicle.add(s,'distress',p,ship.sector,0,ship.hull);
  }

  // Una nave a la deriva queda anclada al sector donde perdió los motores.
  // El estado de la misión viaja con la nave al guardar y al simular la IA.
  function strand(s,p) {
    const ship = s.ships[p];
    const i = sector(s,p);
    ship.sector = i;
    ship.pos = map(s)[i].xyz.slice();
    ship.recovery = {sector:i, started:0};
    ship.shield = 0;
    ship.offline = s.round;
  }

  function checkControl(s) {
    for (const p of [1,2]) {
      const job = s.ships[p].recovery;
      if (!job?.started || s.owner[job.sector] === p) continue;
      job.started = 0;
      Chronicle.add(s,'interrupted',p,job.sector);
    }
  }

  // Se resuelve al inicio del turno del propietario. Ambos bandos tienen
  // exactamente un turno completo para interrumpir al rival.
  function returnToService(s,p) {
    const ship = s.ships[p];
    const job = ship.recovery;
    if (!job?.started || job.started >= s.round || s.owner[job.sector] !== p) return false;
    ship.hull = 50;
    ship.shield = 10;
    ship.engines = Math.max(60, ship.engines);
    ship.weapons = Math.max(58, ship.weapons);
    ship.offline = 0;
    ship.protectedUntil = s.round;
    ship.relaunched = s.round;
    delete ship.recovery;
    Chronicle.add(s,'online',p,job.sector,0,50,10);
    return true;
  }

  // Misma previsión para el bombardeo independiente y el apoyo de un asalto.
  function survivors(s, p, i, type) {
    const power = {precision: 2, heavy: 4, salvo: 2}[type];
    const penalty = Number(Sectors.has(s,i,'bunker')) + Number(s.ships[p].weapons < 55) + (protectedCity(s, i) ? 2 : 0);
    return Math.max(1, s.units[i] - Math.max(0, power - penalty));
  }

  function support(s, p, i) {
    const type = p === 1 ? 'precision' : 'heavy';
    const action = check(s, p, {type, i});
    const energy = specs[type][0];
    const units = action.ok ? survivors(s,p,i,type) : s.units[i];
    const remaining = action.ok ? units+Sectors.defense(s,i,units,false) : defence(s,i);
    return {...action, energy, remaining, units};
  }

  function apply(s, p, a) {
    const {
      type,
      i
    } = a;
    const ship = s.ships[p];
    if (type === 'orbit' || type === 'escape') {
      if (type === 'escape') {
        ship.escaped = true;
        ship.protectedUntil = s.round + 1;
      }
      ship.pos = map(s)[i].xyz.slice();
      ship.moved = s.round;
      ship.sector = i;
      return;
    }
    if (type === 'rebuild') {
      ship.recovery.started = s.round;
      return;
    }
    const [cost, turns] = specs[type];
    ship.power -= cost;
    ship.cooldown[type] = s.round + turns;
    const strength = ship.weapons < 55 ? 1 : 0;
    switch (type) {
      case 'repair':
        for (const key of ['hull', 'engines', 'weapons']) ship[key] = Math.min(100, ship[key] + 20);
        if (Sectors.owns(s,p,'dock')) ship.hull = Math.min(100,ship.hull+5);
        ship.shield = Math.min(limits.shield, ship.shield + 10);
        break;
      case 'shield':
        s.guard[i] = s.round + 1;
        break;
      case 'cover':
        for (const k of [i, ...map(s)[i].links]) {
          if (s.owner[k] === p && covers(s, p, k)) s.guard[k] = Math.max(s.guard[k], s.round);
        }
        break;
      case 'deploy':
        {
          const amount = Math.min(Sectors.has(s,i,'reserve')?4:3, ship.reserve, Cities.capacity - s.units[i]);
          s.units[i] += amount;
          ship.reserve -= amount;
          break;
        }
      case 'intercept':
        hit(s.ships[3 - p], strength ? 14 : 27);
        disable(s, 3 - p);
        break;
      default:
        {
          for (const k of type === 'salvo' ? [i, ...map(s)[i].links] : [i]) {
            if (s.owner[k] !== 3 - p || !covers(s, p, k)) continue;
            const old=s.units[k];
            s.units[k] = survivors(s, p, k, type);
            if (i!==k) Chronicle.add(s,type,p,k,s.owner[k],old-s.units[k]);
            s.guard[k] = 0;
            s.damage[k] = Sectors.has(s,k,'salvage') ? 1 : 2;
          }
        }
    }
  }

  function begin(s) {
    for (const p of [1,2]) {
      const ship=s.ships[p];
      if (ship.recovery) continue;
      ship.power = Math.min(limits.energy, ship.power + limits.recharge
        + Number(s.round%2===0 && Sectors.owns(s,p,'fuel')));
      if (!contact(s)) ship.shield = Math.min(limits.shield, ship.shield + (Sectors.owns(s,p,'coil') ? 8:5));
    }
  }

  // Una intercepción automática por ronda, simultánea y reproducible.
  function duel(s) {
    if (!canDuel(s)) return null;
    const hits = [0, 0, 0];
    for (const p of [1, 2]) {
      const attacker = s.ships[3 - p];
      const evasion = s.ships[p].engines >= 60 && (s.round + p) % 3 === 0;
      hits[p] = Math.round((attacker.weapons >= 55 ? 21 : 13) * (evasion ? .6 : 1));
    }
    s.skirmish = s.round;
    for (const p of [1, 2]) {
      hit(s.ships[p], hits[p]);
      disable(s, p);
    }
    s.battles = (s.battles || 0) + 1;
    Chronicle.add(s,'duel',s.side,-1,3-s.side,hits[1],hits[2]);
    return hits;
  }
  return {
    create,
    strand,
    checkControl,
    returnToService,
    sector,
    adjacent,
    contactAt,
    contact,
    canDuel,
    live,
    covers,
    position,
    distance,
    defence,
    support,
    protectedCity,
    check,
    apply,
    begin,
    duel,
    specs,
    sets,
    names,
    limits,
    jumpReady,
    haven,
    disengaged
  };
})();
