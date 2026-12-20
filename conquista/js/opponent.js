// Búsqueda acotada. Las propuestas pasan por las mismas validaciones que las del jugador.
const Opponent = (() => {
  const {
    count,
    candidates,
    allies
  } = War;
  const {
    distance,
    covers,
    contact
  } = Orbital;
  const map = s => Cities.maps[s.level];

  function risk(s, p, i) {
    return allies(s, 3 - p, i).some(k => s.units[k] > Orbital.defence(s, i) + 1);
  }

  function originForJump(s, p) {
    return s.units.reduce((best, n, k) => s.owner[k] === p && n > (s.units[best] || 1) ? k : best, -1);
  }

  function options(s, p) {
    const list = [];
    const rank = Fronts.difficulty(s);

    function propose(cmd, score) {
      if (!rank && !['take','occupy','boost','escape','repair','rebuild'].includes(cmd.type)) return;
      if (cmd.type==='take' || cmd.type==='combo' || cmd.type==='jump') score+=Sectors.rating(s,cmd.i);
      if (cmd.type==='boost' && Sectors.capital(s,cmd.i) && risk(s,p,cmd.i)) score+=6;
      const a = War.plan(s, p, cmd);
      if (a.ok) list.push({
        cmd: a,
        score
      });
    }
    const ship = s.ships[p];
    if (ship.recovery) propose({type:'rebuild', i:ship.recovery.sector}, 50);
    const jumpBase = originForJump(s, p);
    const emergency = Orbital.haven(s,p);
    if (emergency !== null && contact(s)) propose({type:'escape', i:emergency}, 35);
    const rival = s.ships[3-p];
    const avoidChase = rival.hull <= 45 || !Orbital.live(s,3-p) || ship.hull <= 45;
    for (const {
      i,
      links
    } of map(s)) {
      const friends = allies(s, p, i);
      const front = links.filter(k => s.owner[k] !== p);
      const enemy = s.owner[i] === 3 - p;
      const exposed = risk(s, p, i);
      const value = links.length + (covers(s, 3 - p, i) ? 1 : 0);
      if (s.owner[i] === p) {
        const unlock = front.some(k => s.units[i] <= Orbital.defence(s, k) + 1 && s.units[i] + 3 >= Orbital.defence(s, k) + 2);
        propose({
          type: 'boost',
          i
        }, 1 + Number(unlock) * 4 + (exposed ? 3 : 0) + front.length * .45 + s.damage[i]);
        if (s.level === 2) for (const k of friends) {
          if (!front.length && risk(s, p, k)) {
            propose({
              type: 'move',
              i: k,
              from: i,
              amount: Math.min(Cities.capacity - s.units[k], s.units[i] - 1)
            }, 6);
          }
          if (exposed && s.units[i] <= 2 && allies(s, 3 - p, i).length >= 2 && risk(s, p, k)) {
            propose({
              type: 'retreat',
              i: k,
              from: i
            }, 6);
          }
        }
      } else {
        for (const cmd of candidates(s, p, i)) {
          if (!s.level && cmd.type === 'combo') continue;
          propose(cmd, (enemy ? 10 : 7) + value * .52 - (cmd.type === 'combo' ? 1 : 0));
        }
        if (rank===4 && enemy && s.left && friends.length) {
          const support=Orbital.support(s,p,i);
          if (support.ok) for (const id of friends) {
            const n = Math.min(s.units[id]-1,support.remaining+3);
            if (n>support.remaining && n<=Orbital.defence(s,i)) {
              propose({type:'take',i,bases:[id],shares:[n],support:true},15+value);
            }
          }
        }
        for (const k of friends) propose({
          type: 'siege',
          i,
          from: k
        }, 4 + s.units[i] * .35);
        if (jumpBase >= 0 && (s.level || s.round > 4) && !friends.length) {
          propose({
            type: 'jump',
            i,
            bases: [jumpBase],
            shares: [Math.min(s.units[jumpBase] - 1, 6)]
          }, enemy ? 8 : 4);
        }
      }
      if (!s.level && s.round % 3 !== 0) continue;
      if (distance(s,p,i)>Sectors.reach(s,p) && ship.moved !== s.round && (s.level || s.round >= 3)) {
        if (avoidChase && (Orbital.contactAt(s, p, i) || distance(s, 3 - p, i) < 1.3)) continue;
        const priority = enemy ? friends.length * 2 + Math.min(s.units[i], 5) : exposed ? 7 : 2;
        const safe = !Orbital.contactAt(s, p, i);
        propose({
          type: 'orbit',
          i
        }, (ship.hull < 45 && safe ? 13 : 0) + priority * .56 + 1);
      }
      if (s.owner[i] === p) {
        propose({
          type: 'deploy',
          i
        }, (exposed ? 8 : 3) + front.length);
        if (exposed || front.length > 1) {
          propose({
            type: 'shield',
            i
          }, exposed ? 8 : 3);
          propose({
            type: 'cover',
            i
          }, friends.length + 4);
        }
      }
      if (enemy && s.level) {
        propose({
          type: 'precision',
          i
        }, friends.length ? 6 : 3);
        propose({
          type: 'heavy',
          i
        }, friends.length ? 7 : 3);
        propose({
          type: 'salvo',
          i
        }, 3 + allies(s, 3 - p, i).length * 2);
      }
    }
    if (s.level || ship.hull <= 45) {
      propose({
        type: 'repair',
        i: 0
      }, ship.hull < 64 ? 13 : 3);
      propose({
        type: 'intercept',
        i: 0
      }, s.level === 2 ? 10 : 5);
    }
    return list;
  }

  function simulate(s, p, a) {
    const next = JSON.parse(JSON.stringify({...s, history:undefined, simulating:true}));
    War.act(next, p, a);
    if (a.type === 'orbit') Orbital.duel(next);
    return next;
  }

  function value(s, p) {
    if (s.over === p) return 10000 + s.left;
    let score = 0;
    for (const {
      i,
      links
    } of map(s)) {
      const side = s.owner[i];
      if (!side) continue;
      const sign = side === p ? 1 : -1;
      const frontier = links.some(k => s.owner[k] !== side);
      score += sign * (16 + Sectors.rating(s,i) + links.length + Orbital.defence(s, i) * (frontier ? 1.13 : .45) - s.damage[i] - (risk(s, side, i) ? 8 : 0));
    }
    const strength = ship => ship.hull * .12 + ship.shield * .085 + ship.power * .35;
    return score + strength(s.ships[p]) - strength(s.ships[3 - p]);
  }

  // Un desplazamiento gratuito no debe competir con gastar una orden en tierra.
  // Comparar las zonas por amenazas, aliados rescatables y asedios desbloqueados.
  function reposition(s, p, pool) {
    const ship = s.ships[p];
    if (ship.moved === s.round || ship.power < 2 || s.left < 2) return null;
    const mapCities = map(s);

    function rating(axis, sector) {
      let score = 0;
      for (const {
        i,
        xyz
      } of mapCities) {
        if (V.angle(axis, xyz) > Sectors.reach(s,p) || !s.owner[i]) continue;
        if (s.owner[i] === p) {
          score += risk(s, p, i) ? 5 : allies(s, 3 - p, i).length * .65;
        } else {
          const friends = allies(s, p, i);
          if (!friends.length || s.units[i] < 2) continue;
          const stalled = !friends.some(k => s.units[k] - 1 > Orbital.defence(s, i));
          score += stalled ? 4 + .42 * s.units[i] : 1;
        }
      }
      if (ship.hull < 62 && Orbital.contactAt(s, p, sector)) score -= 6;
      return score;
    }
    const current = rating(ship.pos, Orbital.sector(s, p));
    let best = current + (s.level === 2 ? .7 : 1.55),
      dest = null;
    for (const {
      cmd
    } of pool) {
      if (cmd.type !== 'orbit') continue;
      const score = rating(mapCities[cmd.i].xyz, cmd.i);
      if (score > best) {
        best = score;
        dest = cmd;
      }
    }
    return dest;
  }

  // Un rescate es un objetivo militar. El adversario siempre usa propuestas
  // legales y respeta las mismas restricciones de alcance, órdenes y energía.
  function rescueOrder(s, p, pool, rng) {
    const own = s.ships[p].recovery;
    const rival = s.ships[3-p].recovery;
    if (!own && !rival) return null;
    const rank = Fronts.difficulty(s);
    const find = (i, types) => {
      for (const type of types) {
        const q = pool.find(({cmd}) => cmd.type === type && cmd.i === i);
        if (q) return q.cmd;
      }
    };
    if (own && s.owner[own.sector]===p && !own.started) {
      return find(own.sector,['rebuild']);
    }
    const captures = ['take','occupy','combo','jump'];
    if (rank===4 && rival?.started) {
      const cut = find(rival.sector,captures);
      if (cut) return cut;
    }
    if (own) {
      const i = own.sector;
      if (s.owner[i]!==p) {
        const retake = find(i,captures);
        if (retake) return retake;
      } else if (s.units[i]<5 || risk(s,p,i)) {
        const hold = find(i,['boost','move','deploy']);
        if (hold) return hold;
      }
    }
    if (!rival || !rank) return null;
    const i = rival.sector;
    const priority = rival.started ? [0,.16,.50,.84,1] : [0,.04,.16,.37,.7];
    if (rank<4 && rng()>=priority[rank]) return null;
    if (s.owner[i]===p) {
      if (s.units[i]<5 || risk(s,p,i)) return find(i,['shield','deploy','boost']);
      return null;
    }
    const capture = find(i,captures);
    if (capture) return capture;
    if (rank<2) return null;
    const suppress = find(i,['heavy','precision','salvo','siege']);
    if (suppress) return suppress;
    const nearby = allies(s,p,i).sort((a,b)=>s.units[b]-s.units[a]);
    if (rank===4) {
      // Si no hay paso directo, abrirlo o acercar la artillería.
      if (!nearby.length) for (const k of map(s)[i].links) {
        const approach = find(k,captures);
        if (approach) return approach;
      }
      if (!covers(s,p,i) && s.ships[p].power>=3) {
        const move = find(i,['orbit']);
        if (move) return move;
      }
    }
    for (const k of nearby) {
      const reinforcement = find(k,['deploy','boost']);
      if (reinforcement) return reinforcement;
    }
    return null;
  }

  function choose(s, p, rng = Math.random, budget = null) {
    const pool = options(s, p);
    if (!pool.length) return null;
    const mission = rescueOrder(s,p,pool,rng);
    if (mission) return mission;
    const emergency = pool.find(q => q.cmd.type === 'escape');
    if (emergency) return emergency.cmd;
    const repair = pool.find(q => q.cmd.type === 'repair');
    if (repair && s.ships[p].hull <= 45) return repair.cmd;
    // Con las tropas ya comprometidas, una última intervención aún puede ser útil.
    if (s.left === 0) {
      const remaining = pool.filter(({cmd, score}) =>
        cmd.cost === 0 && cmd.type !== 'orbit' && (cmd.jump || score >= 5));
      return remaining.sort((a,b) => b.score - a.score)[0]?.cmd || null;
    }
    if (!s.level) {
      for (const q of pool) q.score += rng() * 12;
      return pool.sort((a, b) => b.score - a.score)[0].cmd;
    }
    const ship = s.ships[p];
    if (s.level === 2 && ship.hull < 42) {
      const safe = pool.filter(x => x.cmd.type === 'orbit' && !Orbital.contactAt(s, p, x.cmd.i));
      const repair = pool.find(x => x.cmd.type === 'repair');
      if (repair) return repair.cmd;
      if (contact(s) && safe.length) return safe.sort((a, b) => b.score - a.score)[0].cmd;
    }
    if (s.level === 2 && ship.power >= 5 && s.ships[3 - p].shield <= 24 && s.left === 3) {
      const hit = pool.find(x => x.cmd.type === 'intercept');
      if (hit) return hit.cmd;
    }
    const decisive = pool.find(({
      cmd
    }) => cmd.bases && (Fronts.wins(s,p,count(s,p)+1) ||
      s.rules?.victory==='capitals' && s.capitals.every(i=>i===cmd.i || s.owner[i]===p) || s.owner[cmd.i] === 3 - p && count(s, 3 - p) === 1));
    if (decisive) return decisive.cmd;
    const move = reposition(s, p, pool);
    if (move) return move;

    // Abrir una brecha solo si, después de disparar, queda una orden para entrar.
    if (s.left >= 1) {
      const support = pool.find(({
        cmd
      }) => {
        if (!['precision', 'heavy', 'salvo'].includes(cmd.type)) return false;
        const troops = Math.max(...allies(s, p, cmd.i).map(k => s.units[k] - 1));
        if (troops <= 1 || troops > Orbital.defence(s, cmd.i)) return false;
        return troops > Orbital.defence(simulate(s, p, cmd), cmd.i);
      });
      if (support) return support.cmd;
    }
    let frontier = [{
        state: s,
        bonus: 0
      }],
      best = null;
    const expert = Fronts.difficulty(s)===4;
    // En el servidor la búsqueda puede examinar menos ramas por nivel.
    // La profundidad y las opciones de la partida local se mantienen.
    const width = budget?.width ?? (expert ? 8 : s.level === 2 ? 6 : 3);
    const breadth = budget?.breadth ?? 14;
    for (let d = 0; d < 1 + s.level; d++) {
      const branches = [];
      for (const node of frontier) {
        if (node.state.left <= 0 || node.state.over !== null) continue;
        const moves = d ? options(node.state, p) : pool;
        for (const {
          cmd,
          score
        } of moves.sort((a, b) => b.score - a.score).slice(0, breadth)) {
          const state = simulate(node.state, p, cmd);
          const bonus = node.bonus + score * .45;
          let exposure=0;
          if (expert && !state.over) {
            const reply={...state, left:3};
            for (const {i} of map(state)) {
              if (state.owner[i]===p && candidates(reply,3-p,i).length) exposure+=3+Sectors.rating(state,i);
            }
          }
          const rank = value(state, p) + bonus - exposure + rng() * (s.level === 1 ? 10 : 1);
          const entry = {
            state,
            rank,
            bonus,
            first: node.first || cmd
          };
          if (!best || rank > best.rank) best = entry;
          branches.push(entry);
        }
      }
      frontier = branches.sort((a, b) => b.rank - a.rank).slice(0, width);
    }
    return best?.first;
  }
  return {
    choose,
    options
  };
})();
