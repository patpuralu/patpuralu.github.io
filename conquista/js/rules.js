// Motor sin dependencias del DOM. Todas las órdenes pasan por plan(), incluidas las de la CPU.
const War = (() => {
  const cities = [];
  const activate = level => cities.splice(0, cities.length, ...Cities.maps[level]);
  const count = (s, p) => s.owner.filter(x => x === p).length;
  const allies = (s, p, i) => Cities.maps[s.level][i].links.filter(k => s.owner[k] === p);
  const city = (s, i) => Number.isInteger(i) && i >= 0 && i < s.owner.length;
  const goal = Cities.goal;

  function start(side = 0, level = 1, rules = null) {
    if (rules) level = Fronts.size(rules.rank);
    const {
      owner,
      units
    } = Cities.layout(level);
    const state = {
      side,
      level,
      owner,
      units,
      round: 1,
      left: 3,
      over: null,
      ships: [null, Orbital.create(1), Orbital.create(2)],
      skirmish: 0,
      guard: owner.map(() => 0),
      damage: owner.map(() => 0),
      jump: [false, true, true],
      log: []
    };
    if (rules) {
      Fronts.deploy(state, rules, side);
      Chronicle.add(state, 'start', side);
    }
    return state;
  }

  function transfer(s, p, from, i, n, retreat = false) {
    const amount = retreat ? s.units[from] : n;
    const ok = city(s, from)
      && city(s, i)
      && allies(s, p, i).includes(from)
      && s.owner[i] === p
      && Number.isInteger(amount)
      && amount > 0
      && amount <= s.units[from] - (retreat ? 0 : 1)
      && s.units[i] + amount <= Cities.capacity;
    return {
      type: retreat ? 'retreat' : 'move',
      i,
      from,
      amount,
      ok,
      cost: 1
    };
  }

  function assault(s, p, cmd) {
    const {
      i,
      bases,
      shares
    } = cmd;
    const jump = cmd.type === 'jump';
    const neutral = s.owner[i] === 0;
    const deny = reason => ({
      ok: false,
      reason
    });
    if (s.owner[i] === p || !Array.isArray(bases) || !Array.isArray(shares) || bases.length !== shares.length || !bases.length || new Set(bases).size !== bases.length) return deny('origin');
    if (jump && (bases.length !== 1 || !s.jump[p] || s.units[i] > 3)) return deny('jump');
    for (let j = 0; j < bases.length; j++) {
      const k = bases[j],
        n = shares[j];
      if (!city(s, k) || s.owner[k] !== p || !jump && !allies(s, p, i).includes(k)) return deny('origin');
      if (!Number.isInteger(n) || n < 1 || n >= s.units[k]) return deny('troops');
    }
    const carrier = jump && Orbital.live(s, p);
    const cost = carrier ? 0 : bases.length > 1 ? 2 : 1;
    const total = shares.reduce((a, b) => a + b, 0);
    const fire = cmd.support === true && !jump && !neutral ? Orbital.support(s, p, i) : null;
    const nominal = fire ? fire.remaining : Orbital.defence(s, i);
    const bonus = !jump && bases.some(k=>Sectors.has(s,k,'veteran')) ? 1 : 0;
    const defence = Math.max(0, nominal - bonus);
    const left = total - defence;
    const type = neutral ? 'occupy' : jump ? 'jump' : cost === 2 ? 'combo' : 'take';
    const denial = cmd.support && !fire ? 'hostile' : fire && !fire.ok ? fire.reason : '';
    const reason = denial || (carrier && s.ships[p].power < Orbital.limits.jump ? 'power' :
      cost > s.left ? 'orders' :
      left <= 0 ? 'troops' : left > Cities.capacity ? 'capacity' : '');
    return {
      type,
      i,
      from: bases[0],
      bases: bases.slice(),
      shares: shares.slice(),
      total,
      defence,
      left,
      cost,
      jump,
      carrier,
      support: !!fire,
      fire,
      ok: !reason,
      reason
    };
  }

  function plan(s, p, cmd) {
    if (!cmd || typeof cmd.type !== 'string') return {
      ok: false
    };
    const {
      type,
      i,
      from,
      amount
    } = cmd;
    if (s.over !== null || !city(s, i) || ![1, 2].includes(p)) return {
      ok: false
    };
    if (type === 'orbit' || type === 'escape' || Object.hasOwnProperty.call(Orbital.specs, type)) return Orbital.check(s, p, cmd);
    if (!s.left && ['move', 'retreat', 'boost', 'siege'].includes(type)) return { ok:false };
    if (type === 'move' || type === 'retreat') return transfer(s, p, from, i, amount, type === 'retreat');
    if (type === 'boost') {
      const extra = Number(Sectors.has(s,i,'hospital')) + Number(Sectors.near(s,i,'depot'));
      const add = Math.min(3 + extra, Cities.capacity - s.units[i]);
      return {
        type,
        i,
        cost: 1,
        add,
        ok: s.owner[i] === p && !!(add || s.damage[i])
      };
    }
    if (type === 'siege') {
      const ok = s.owner[i] === 3 - p && s.units[i] >= 4 && allies(s, p, i).includes(from) && s.units[from] >= 5;
      return {
        type,
        i,
        from,
        spent: Sectors.has(s,from,'forge') ? 1 : 2,
        losses: Math.min(s.units[i]-1, Math.max(0, (Orbital.protectedCity(s,i)?1:3)
          + Number(Sectors.has(s,from,'siege')) - Number(Sectors.has(s,i,'shelter')))),
        ok,
        cost: 1
      };
    }
    if (!['take', 'combo', 'occupy', 'jump'].includes(type)) return {
      ok: false
    };
    return assault(s, p, cmd.jump ? {
      ...cmd,
      type: 'jump'
    } : cmd);
  }

  function victory(s, p) {
    if (!count(s, p)) Chronicle.finish(s,'elimination',3-p);
    else if (!count(s, 3-p)) Chronicle.finish(s,'elimination',p);
    else if (Fronts.wins(s, p, count(s,p))) Chronicle.finish(s, s.rules?.victory || 'territory', p);
  }

  function act(s, p, cmd) {
    const a = plan(s, p, cmd);
    if (!a.ok) return false;
    const {
      type,
      i,
      from
    } = a;
    const previous = s.owner[i], stationed = s.units[i];
    if (a.orbital) Orbital.apply(s, p, a);
    else if (type === 'boost') {
      s.units[i] += a.add;
      s.damage[i] = 0;
    } else if (type === 'move' || type === 'retreat') {
      s.units[from] -= a.amount;
      s.units[i] += a.amount;
      if (!s.units[from]) {
        s.owner[from] = 0;
        s.guard[from] = 0;
      }
    } else if (type === 'siege') {
      s.units[from] -= a.spent;
      s.units[i] -= a.losses;
      s.guard[i] = 0;
      s.damage[i] = Sectors.has(s,i,'salvage') ? 1 : 2;
    } else {
      // Se confirma todo de una vez. Una orden inválida nunca gasta energía.
      if (a.fire) Orbital.apply(s, p, a.fire);
      a.bases.forEach((base, j) => {
        s.units[base] -= a.shares[j];
      });
      s.owner[i] = p;
      s.units[i] = a.left;
      s.guard[i] = 0;
      s.damage[i] = type === 'occupy' ? 0 : type === 'take' ? 1 : 2;
      if (s.damage[i] && Sectors.has(s,i,'salvage')) s.damage[i]--;
      if (a.jump) {
        s.jump[p] = false;
        if (a.carrier) s.ships[p].power -= Orbital.limits.jump;
      }
    }
    if (a.bases) Sectors.capture(s,i,p);
    Chronicle.record(s,p,a,previous,stationed);
    Orbital.checkControl(s);
    s.left -= a.cost;
    if (a.fire) s.log.unshift([p, a.fire.type, i]);
    s.log.unshift([p, type, i]);
    s.log.length = Math.min(6, s.log.length);
    victory(s, p);
    return true;
  }

  function beginTurn(s, p) {
    const online = Orbital.returnToService(s,p);
    s.owner.forEach((owner, i) => {
      if (owner !== p) return;
      s.units[i] = Math.min(Cities.capacity, s.units[i]+Sectors.production(s,i));
      if (s.damage[i]) s.damage[i]--;
    });
    const rank = Fronts.difficulty(s);
    s.left = p !== s.side && (rank===0 || rank===1 && s.round<=2) ? 2 : 3;
    return online;
  }

  function evacuation(s,p) {
    const bases = s.owner.map((owner,i) => owner === p ? i : -1).filter(i => i >= 0);
    bases.sort((a,b) => s.units[b]-s.units[a]);
    const total = bases.reduce((n,i) => n+s.units[i],0);
    const port=bases[0];
    const ship=s.ships[p], rival=s.ships[3-p];
    const intercepted=!!s.rules && Orbital.live(s,3-p) && !Orbital.disengaged(s,p)
      && !Orbital.disengaged(s,3-p) && (Orbital.adjacent(s, Orbital.sector(s, p), Orbital.sector(s, 3-p)) || Orbital.covers(s,3-p,port));
    const danger=intercepted && rival.weapons>=55;
    const blocked=danger && (!Orbital.live(s,p) || ship.hull+ship.shield<=26);
    const exposed=danger && !blocked && ship.hull+ship.shield<=55;
    const rescued=blocked ? 0 : exposed ? Math.ceil(total*.67) : total;
    return {bases,total,port,intercepted,blocked,rescued};
  }

  // Una decisión por semilla. Recargar, pasar de ronda o repetir la jugada no
  // concede otra tirada. La evaluación jamás se ejecuta en la búsqueda de la IA.
  function withdrawalRoll(seed) {
    let n = (seed ^ 0x75b5c113) >>> 0;
    n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
    n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function cornered(s, p) {
    if (!s.rules || s.over !== null || s.simulating || s.side !== 3-p ||
        s.round < 4 || !s.left || count(s,p) !== 1 || count(s,3-p) < 4) return false;
    const i = s.owner.indexOf(p);
    const troops = s.units[i];
    const cities = Cities.maps[s.level];
    const adjacent = cities[i].links;
    if (troops > 4 || !adjacent.every(k => s.owner[k] === 3-p)) return false;
    const ship = s.ships[p];
    const online = Orbital.live(s,p);
    const landing = online && ship.power >= 3 && !(ship.cooldown.deploy > s.round)
      ? Math.min(ship.reserve, Sectors.has(s,i,'reserve') ? 4 : 3) : 0;
    const boost = Sectors.has(s,i,'hospital') ? 4 : 3;
    const maxTroops = Math.min(Cities.capacity, troops + landing + s.left*boost);
    const maxDefense = maxTroops + 2 + Sectors.defense(s,i,maxTroops,true);
    const attackers = adjacent.reduce((n,k) => n+s.units[k]-1, 0);

    // Damos al defensor el beneficio de las posibles reparaciones, escudos,
    // desembarcos y bajas que su artillería podría causar durante el turno.
    const shells = online && ship.power >= 3 ? (p===1 ? 2 : 4) : 0;
    if (attackers <= maxDefense + shells + 3*s.left) return false;
    const jump = s.jump[p] && (!online || ship.power>=Orbital.limits.jump);
    const veteran = Number(Sectors.has(s,i,'veteran'));
    for (const {i:k} of cities) {
      if (s.owner[k] === p) continue;
      if (jump && s.units[k]<=3 && maxTroops-1>Orbital.defence(s,k)) return false;
      if (!adjacent.includes(k)) continue;
      const assault = Math.min(Cities.capacity, troops + landing + (s.left-1)*boost) - 1 + veteran;
      if (assault > Math.max(1,s.units[k]-shells)) return false;
    }
    // Una retirada que no salvaría a nadie carece de utilidad militar.
    return evacuation(s,p).rescued > 0;
  }

  function canWithdraw(s, p) {
    return !!s.rules && withdrawalRoll(s.rules.seed) < .01 && cornered(s,p);
  }

  function surrender(s,p) {
    if (s.over !== null || !p || p !== s.side) return false;
    return closeFront(s,p,false);
  }

  function withdraw(s,p) {
    if (!canWithdraw(s,p)) return false;
    return closeFront(s,p,true);
  }

  function closeFront(s, p, retreating) {
    const plan = evacuation(s,p);
    for (const i of plan.bases) {
      s.owner[i] = 0;
      s.units[i] = 0;
      s.guard[i] = 0;
    }
    s.evacuated = plan.rescued;
    s.departure = plan;
    s.departingSide = p;
    Chronicle.add(s,retreating ? 'withdrawal' : 'surrender',p,plan.port,3-p,plan.total);
    Chronicle.add(s,plan.blocked?'blocked':'evacuate',p,plan.port,3-p,plan.rescued,plan.total);
    Chronicle.finish(s,retreating ? 'abandoned' : 'ceded',3-p);
    return true;
  }

  function finishRound(s) {
    if (s.over !== null) return;
    if (s.round >= Cities.rounds(s)) {
      const score = p => s.units.reduce((n, x, i) => n + (s.owner[i] === p ? Cities.capacity * s.units.length + 1 + x : 0), 0);
      const delta = score(1) - score(2) || s.ships[1].hull - s.ships[2].hull;
      if (delta) {
        Chronicle.finish(s,'limit',delta>0?1:2);
        return;
      }
    }
    s.round++;
    Orbital.begin(s);
    return beginTurn(s, s.side);
  }

  // Solo para radar y CPU. La interfaz nunca ejecuta esta recomendación.
  function candidates(s, p, i) {
    const origins = allies(s, p, i).filter(k => s.units[k] >= 2).sort((a, b) => s.units[b] - s.units[a]);
    if (!s.left || s.owner[i] === p) return [];
    const result = [];
    const required = Orbital.defence(s, i) + 1;
    const need = Math.max(1, required - Number(origins.some(k=>Sectors.has(s,k,'veteran'))));
    for (const k of origins) {
      const need = Math.max(1,required-Number(Sectors.has(s,k,'veteran')));
      const n = Math.min(s.units[k] - 1, need + 2);
      if (n >= need) result.push({
        type: 'take',
        i,
        bases: [k],
        shares: [n]
      });
    }
    if (s.left >= 2 && origins.length > 1) {
      const bases = [],
        shares = [];
      let remaining = need;
      for (const k of origins) {
        const amount = Math.max(1, Math.min(s.units[k] - 1, remaining));
        bases.push(k);
        shares.push(amount);
        remaining -= amount;
        if (remaining <= 0 && bases.length >= 2) break;
      }
      if (remaining <= 0 && plan(s,p,{type:'combo',i,bases,shares}).ok) result.push({
        type: 'combo',
        i,
        bases,
        shares
      });
    }
    return result;
  }

  // La versión 10 admitía 8 de energía y 45 de escudo. Conservar el resto de la partida.
  function upgrade(s) {
    if (!s || !Array.isArray(s.ships)) return s;
    if (s.battles === undefined && s.skirmish > 0) s.battles = 1;
    for (const [index,ship] of s.ships.slice(1,3).entries()) {
      if (!ship || typeof ship !== 'object') continue;
      // Importar la avería del temporizador antiguo sin perder el turno.
      if (ship.recovery === undefined && ship.offline >= s.round && ship.hull <= 15 &&
          s.round > 0 && Cities.maps[s.level] && Array.isArray(ship.pos) && ship.pos.length===3 &&
          ship.pos.every(Number.isFinite) && Number.isInteger(ship.sector) &&
          ship.sector >= -1 && ship.sector < Cities.maps[s.level].length) {
        Orbital.strand(s,index+1);
      }
      if (ship.escaped === undefined) ship.escaped = false;
      if (ship.protectedUntil === undefined) ship.protectedUntil = 0;
      if (Number.isInteger(ship.power) && ship.power <= 8) {
        ship.power = Math.min(ship.power, Orbital.limits.energy);
      }
      if (Number.isInteger(ship.shield) && ship.shield <= 45) {
        ship.shield = Math.min(ship.shield, Orbital.limits.shield);
      }
    }
    return s;
  }

  function canOrbit(s, p) {
    if (s.over !== null) return false;
    const job = s.ships[p].recovery;
    if (job) return !job.started && s.owner[job.sector] === p;
    if (!Orbital.live(s,p)) return false;
    const ship = s.ships[p];
    if (Orbital.haven(s,p) !== null) return true;
    if (ship.moved !== s.round &&
        Cities.maps[s.level].some(({i}) => Orbital.check(s, p, { type: 'orbit', i }).ok)) return true;

    if (ship.power < 2) return false;
    if (Orbital.sets[p].some(type =>
        Cities.maps[s.level].some(({i}) => Orbital.check(s, p, { type, i }).ok))) return true;

    if (!s.jump[p] || ship.power < Orbital.limits.jump) return false;
    const max = Math.max(...s.units.map((n, i) => s.owner[i] === p ? n - 1 : 0));
    return s.units.some((n, i) => s.owner[i] !== p && n <= 3 && Orbital.defence(s, i) < max);
  }

  function valid(s, archive = false) {
    if (!s || ![0, 1, 2].includes(s.level) || ![1, 2].includes(s.side)) return false;
    const n = Cities.maps[s.level].length;
    const integer = (x, max) => Number.isInteger(x) && x >= 0 && x <= max;
    const vector = (v, max) => Array.isArray(v) && v.length === n && v.every(x => integer(x, max));
    const actions = new Set(['take', 'jump', 'occupy', 'combo', 'boost', 'siege', 'move', 'retreat', 'orbit', 'escape', ...Object.keys(Orbital.specs)]);
    const validShip = (x,p) => !!x
      && Array.isArray(x.pos)
      && x.pos.length === 3
      && x.pos.every(Number.isFinite)
      && Math.abs(Math.hypot(...x.pos) - 1) < .001
      && Number.isInteger(x.sector)
      && integer(x.sector + 1, n)
      && integer(x.hull, 100)
      && x.hull > 0
      && integer(x.shield, Orbital.limits.shield)
      && integer(x.power, Orbital.limits.energy)
      && integer(x.engines, 100)
      && integer(x.weapons, 100)
      && integer(x.reserve, 6)
      && typeof x.escaped === 'boolean'
      && integer(x.protectedUntil,s.round+1)
      && integer(x.moved, s.round)
      && integer(x.offline, s.round + 1)
      && (x.relaunched === undefined || integer(x.relaunched,s.round))
      && (x.recovery === undefined || (x.recovery && x.hull <= 15 && x.sector >= 0
        && x.sector === x.recovery.sector && x.shield === 0
        && x.pos.every((v,k)=>Math.abs(v-Cities.maps[s.level][x.sector].xyz[k]) < .001)
        && integer(x.recovery.started,s.round)
        && (!x.recovery.started || s.over !== null || s.owner[x.sector] === p)))
      && !!x.cooldown
      && typeof x.cooldown === 'object'
      && !Array.isArray(x.cooldown)
      && Object.entries(x.cooldown).every(([key, t]) => Object.prototype.hasOwnProperty.call(Orbital.specs, key)
      && integer(t, s.round + 3));
    return vector(s.owner, 2)
      && vector(s.units, Cities.capacity)
      && vector(s.damage, 2)
      && vector(s.guard, s.round + 1)
      && s.owner.every((p, i) => !p || s.units[i] > 0)
      && Fronts.validMap(s)
      && Chronicle.valid(s)
      && (s.over === null || archive && [1,2].includes(s.over))
      && integer(s.round, 100000)
      && s.round > 0
      && integer(s.left, 3)
      && Array.isArray(s.jump)
      && s.jump.length === 3
      && s.jump.every(x => typeof x === 'boolean')
      && validShip(s.ships?.[1],1)
      && validShip(s.ships?.[2],2)
      && integer(s.skirmish, s.round)
      && (s.battles === undefined || integer(s.battles, s.round))
      && Array.isArray(s.log)
      && s.log.length <= 6
      && s.log.every(x => Array.isArray(x)
      && [1, 2].includes(x[0])
      && actions.has(x[1])
      && city(s, x[2]));
  }
  return {
    cities,
    activate,
    start,
    allies,
    count,
    goal,
    plan,
    transfer,
    act,
    beginTurn,
    finishRound,
    evacuation,
    surrender,
    cornered,
    canWithdraw,
    withdraw,
    candidates,
    canOrbit,
    upgrade,
    valid
  };
})();
