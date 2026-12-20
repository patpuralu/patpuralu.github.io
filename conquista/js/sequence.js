// Adaptador de tiempo. El estado se confirma una única vez al llegar el impacto.

function createSequences({
  get,
  scene,
  t,
  pins,
  speed,
  commit,
  render
}) {
  const $ = id => document.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = $('stage');

  function run(duration, frame) {
    if (reduce.matches) {
      frame(1);
      return new Promise(resolve => setTimeout(resolve, 150));
    }
    const start = performance.now();
    return new Promise((resolve, reject) => {

      function tick(now) {
        try {
          const u = V.clamp((now - start) * speed() / duration);
          frame(u);
          if (u >= 1) resolve();
          else requestAnimationFrame(tick);
        } catch (error) {
          reject(error);
        }
      }
      requestAnimationFrame(tick);
    });
  }

  function banner(text, p) {
    $('readout').dataset.t = p;
    $('readout').textContent = text;
    $('readout').hidden = false;
    stage.classList.add('directing');
  }

  function clear() {
    Ships.state.animation = null;
    delete scene.view.wave;
    delete scene.view.strike;
    $('readout').hidden = $('hitReport').hidden = true;
    stage.classList.remove('directing');
    for (const pin of pins) pin.classList.remove('actor');
    stage.style.transform = '';
    Battle.clear();
    scene.refresh();
  }

  async function cut(kind, p, plan = null, s = get()) {
    if (s.rules?.cinema===false || reduce.matches) return;
    await Cinema.play(kind,{scene,s,p,plan,t,speed:speed(),reduced:reduce.matches});
    scene.draw();
  }

  // La crónica y el contador pertenecen a la guerra. Cerrar, omitir o recargar
  // durante la película no vuelve a disparar el ataque.
  async function duel() {
    const s = get();
    if (!Orbital.canDuel(s)) return;
    const first = !s.battles && !s.skirmish;
    const cinematic = first && s.rules?.cinema !== false && !reduce.matches;
    const ark = s.ships[1].pos, nemesis = s.ships[2].pos;
    const center = V.sphere(ark, nemesis, .5);
    const zoom = Math.min(1.39, .66 / Math.max(.43, Math.sin(V.angle(ark, nemesis) / 2)));

    scene.globe();
    await scene.fly(V.aim(center, zoom), 385 / speed());
    const startingShield = s.ships.map(ship => ship?.shield);
    const beforeHull = s.ships.map(ship => ship?.hull);
    const losses = Orbital.duel(s);
    if (!losses) return;
    commit();
    render();

    if (cinematic) {
      await cut('duel', s.side, losses);
      return;
    }

    const result = 'ARK −' + losses[1] + '    /    NEMESIS −' + losses[2];
    banner(reduce.matches ? result : 'ARK   ⇌   NEMESIS', s.side);
    try {
      if (reduce.matches) {
        await run(500, () => {});
        return;
      }
      // Las siguientes rondas conservan el movimiento sobre el planeta.
      const anim = {kind: 'duel', t: 0, startingShield, beforeHull};
      Ships.state.animation = anim;
      SFX.sample('contact', 1, 0, speed(), -.28);
      SFX.play('duel', -.7, .7, speed(), 1);
      SFX.play('duel', .7, -.7, speed(), 2);
      let reported = false;
      await run(2240, u => {
        anim.t = u;
        if (!reported && u >= .60) {
          reported = true;
          SFX.play('hit', 0, 0, speed());
          $('readout').textContent = result;
        }
      });
    } finally {
      clear();
    }
  }

  // La avería final se representa en las coordenadas del tablero. Los trozos
  // emplean las mismas matrices de sección en el OBJ, el humo y las chispas.
  async function destruction(p, axis) {
    const s = get();
    if (reduce.matches) {
      Ships.state.fallen = p;
      return;
    }
    const quick = s.rules?.cinema === false;
    const duration = quick ? 2100 : 5380;
    const anim = {kind:'final', p, anchor:axis, t:0, matrices:new Float32Array(24*12)};
    const cues = [[.02,'alarm'],[.096,'hit'],[.22,'fracture'],[.347,'collapse'],
      [.454,'impact'],[.532,'detonation'],[.719,'fracture'],[.796,'impact']];
    let next = 0;
    const name = Orbital.names[p];
    await scene.fly(V.aim(axis, quick ? 1.24 : 1.62), 430 / speed());
    banner(name + t(' / Fallo del reactor', ' / Reactor failure'),p);
    Ships.state.animation = anim;
    const initial = {...scene.view};
    try {
      await run(duration, u => {
        anim.t = u;
        const split = Flight.ramp(u,.16,.53);
        const drop = Flight.ramp(u,.49,.95);
        const shock = Flight.pulse(u,.536,.099) + Flight.pulse(u,.8,.084);
        scene.view.yaw = initial.yaw + (p===1 ? -1 : 1)*(.12*split-.31*drop);
        scene.view.pitch = initial.pitch + .065 * Math.sin(u*Math.PI);
        scene.view.zoom = initial.zoom + .20*split - .48*drop;
        stage.style.transform = 'translate(' + 5*shock*Math.sin(u*264) + 'px,' +
          3*shock*Math.cos(u*201) + 'px)';
        while (next < cues.length && u >= cues[next][0]) {
          const [mark, effect] = cues[next++];
          if (u-mark < .085) SFX.play(effect, -.22+.44*u, .32-u*.64, speed(), p);
        }
        const label = u>.78 ? t('Señal perdida','Signal lost') :
          u>.36 ? t('Rotura del casco','Hull breach') : t('Fallo del reactor','Reactor failure');
        $('readout').textContent = name + ' / ' + label;
        scene.refresh();
      });
    } finally {
      Ships.state.fallen = p;
      clear();
    }
  }

  async function finale(winner) {
    scene.globe();
    scene.stop();
    const s = get();
    await destruction(3-winner, s.ships[3-winner].pos);
    await scene.fly(V.aim(s.ships[winner].pos,.93),490/speed());
  }

  async function evacuate(p, plan, convoy) {
    scene.globe();
    scene.stop();
    const s = get();
    const port = War.cities[plan.port];
    const start = s.ships[p].pos;
    const end = port.xyz;
    const intercepted = plan.intercepted;
    const name = Orbital.names[p];
    const anim = {kind:'orbit', p, start, end, t:0, intercepted};
    const duration = intercepted ? 2670 : 1810;
    if (!reduce.matches) {
      await scene.fly(V.aim(start, 1.1), 335 / speed());
      Ships.state.animation = anim;
      banner(name + (p !== s.side ? t(' / Retirada enemiga', ' / Enemy withdrawal') :
        intercepted ? t(' / Corredor interceptado',' / Corridor intercepted') :
        t(' / Descenso a ',' / Descending to ') + port.name),p);
      SFX.play('orbit', -.5, .2, speed(), p);
      if (intercepted) SFX.sample('contact',3-p,.07,speed(),.56);
      let warning = false;
      await run(duration, u => {
        anim.t = u;
        const axis = V.sphere(start, end, V.ease(u));
        const approach = Flight.ramp(u,.56,1);
        const camera = intercepted ? V.sphere(axis, s.ships[3-p].pos,.34*(1-approach)) : axis;
        Object.assign(scene.view,V.aim(camera,.98 + .69*approach));
        if (intercepted && u > .61 && !warning) {
          warning = true;
          SFX.play(plan.rescued < plan.total ? 'hit' : 'flyby', .35,-.32,speed(),3-p);
          $('readout').textContent = name + ' / ' + port.name;
        }
        scene.refresh();
      });
      // El punto de espera coincide con el lugar de descenso durante el fundido.
      Ships.state.animation = {kind:'orbit',p,start:end,end,t:1};
      $('readout').hidden = true;
    }
    try {
      await cut('evacuation', p, plan, convoy);
      if (plan.blocked) await destruction(p, end);
      else Ships.state.departed=p;
    } finally {
      clear();
      Object.assign(scene.view, V.aim(end, .94));
      scene.draw();
    }
  }

  async function space(p, a, impact, replaying) {
    scene.globe();
    const s = get(),
      start = s.ships[p].pos;
    const end = a.type === 'intercept' ? s.ships[3 - p].pos : a.type === 'repair' ? start : War.cities[a.i].xyz;
    const emergency = a.type === 'escape';
    const moving = a.type === 'orbit' || emergency;
    const target = moving ? start : V.sphere(start, end, .5);
    await scene.fly(V.aim(target, moving ? .84 : 1.04), 520 / speed());
    const bombardment = ['heavy','salvo','precision'].includes(a.type);
    const duration = bombardment ? 3810 : emergency ? 2260 : moving ? 1540 : 1590;
    const arrival = bombardment ? 2.88/3.81 : .64;
    const targets = [a.i];
    if (['salvo', 'cover'].includes(a.type)) {
      targets.push(...War.cities[a.i].links.filter(k => Orbital.covers(s, p, k) && s.owner[k] === (a.type === 'cover' ? p : 3 - p)));
    }
    const anim = {
      kind: a.type,
      beforeHull: s.ships.map(ship => ship?.hull),
      fire: bombardment ? 1.82/3.81 : .11,
      arrival,
      orbital: true,
      p,
      i: a.i,
      start,
      end,
      t: 0,
      targets,
      amount: Math.min(Sectors.has(s,a.i,'reserve')?4:3, s.ships[p].reserve, Cities.capacity - s.units[a.i])
    };
    Ships.state.animation = anim;
    const effect = emergency ? 'escape' : a.type === 'shield' ? 'shieldCast' : a.type;
    if (!reduce.matches) {
      if (bombardment) {
        const from = Geometry.project(start, scene.view, stage.clientWidth, stage.clientHeight);
        const pan = V.clamp(from.x/stage.clientWidth)*1.6-.8;
        if (!SFX.sample('orbital',p,0,speed(),pan)) SFX.play(effect,pan,.19,speed(),p);
      } else {
        if (a.type==='intercept') SFX.sample('contact',p,0,speed(),-.4);
        SFX.play(effect, -.28, .19, speed(), p);
      }
    }
    let landed = false;
    let discharged = false;
    const first = scene.view.yaw;
    await run(duration, u => {
      anim.t = u;
      if (!discharged && bombardment && !reduce.matches && u>=anim.fire) {
        discharged=true;
        SFX.play('battery', p===1?-.33:.33, 0, speed(), p);
      }
      if (moving) {
        const heading = V.aim(V.sphere(start, end, emergency ? Flight.ramp(u,.21,.76) : V.ease(u)), .84);
        const delta = heading.yaw - first;
        scene.view.yaw = first + Math.atan2(Math.sin(delta), Math.cos(delta));
        scene.view.pitch = heading.pitch;
        scene.refresh();
      }
      if (['precision', 'heavy', 'salvo', 'shield', 'cover', 'deploy'].includes(a.type)) {
        const phase = u < arrival ? u/arrival-1 : (u-arrival)/(1-arrival);
        const force = ['precision', 'heavy', 'salvo'].includes(a.type) ? 1 : -1;
        scene.view.strike = [a.i, phase, p, force];
        if (force > 0 && phase >= 0 && !reduce.matches) {
          const displacement = (1 - phase) ** 2 * (a.type === 'heavy' ? 6 : 3);
          stage.style.transform = 'translate(' + displacement * Math.sin(u * 115) + 'px,' + displacement * Math.cos(u * 89) + 'px)';
        }
      }
      if (!landed && u >= (moving ? 1 : arrival)) {
        landed = true;
        impact();
        if (!moving) SFX.play(['salvo', 'precision', 'heavy', 'intercept'].includes(a.type) ? 'impact' : 'shield', 0, 0, speed(), p);
      }
    });
  }

  // Dos portales y una sola nave. El disparo o el desembarco se resuelve
  // a mitad de la secuencia. El regreso nunca consume otra maniobra.
  async function sortie(p, a, impact) {
    const flat = scene.flat();
    scene.globe();
    const start = get().ships[p].pos;
    const end = War.cities[a.i].xyz;
    const station = Flight.jumpAxis(end, p);
    const center = V.sphere(end, station, .37);
    const peaceful = a.type === 'occupy';
    const duration = peaceful ? 3020 : 5150;
    const fire = peaceful ? .47 : .61 - 1060/duration;
    const anim = {kind:'sortie', p, start, end, station, i:a.i, peaceful, fire, t:0};
    const callsign = Orbital.names[p];
    const initialContact = $('contact').textContent;
    const pan = p === 1 ? -.56 : .56;
    await scene.fly(V.aim(start, 1.26), 430 / speed());
    Ships.state.animation = anim;
    const cues = [[0,'warp'],[.795,'warp']];
    if (peaceful) cues.splice(1,0,[.29,'occupy'],[.475,'deploy']);
    else if (!reduce.matches) {
      // El primer transitorio del orbital 2 alimenta la boca del cañón.
      // El segundo, 1,06 segundos después, coincide con la toma de la ciudad.
      const delay = .61*duration/1000 - 2.88;
      const sampled = SFX.sample('orbital', p, delay, speed(), pan);
      if (!sampled) cues.splice(1,0,[.295,'charge'],[fire,'battery']);
    }
    let next = 0, arrived = false;
    try {
      await run(duration, u => {
        anim.t = u;
        const frame = Flight.frame(u, anim);
        const signal = frame.inTransit ? t('EN SALTO','JUMPING') : initialContact;
        if ($('contact').textContent !== signal) $('contact').textContent = signal;
        const camera = V.sphere(start, center, frame.camera);
        const zoom = 1.26 - .31 * Math.sin(Math.PI*frame.camera);
        Object.assign(scene.view, V.aim(camera, zoom));
        if (!reduce.matches) {
          while (next < cues.length && u >= cues[next][0]) {
            SFX.play(cues[next++][1], pan, 0, speed(), p);
          }
        }
        if (u < .32) $('readout').textContent = callsign + t(' / Salto orbital', ' / Orbital jump');
        else if (u < .61) {
          const label = peaceful ? t('Desembarco', 'Landing') : t('Cañón de plasma', 'Plasma cannon');
          $('readout').textContent = callsign + ' / ' + label;
        } else if (u > .775) {
          $('readout').textContent = callsign + t(' / Regreso a órbita', ' / Returning to orbit');
          $('hitReport').hidden = true;
        }

        if (!arrived && u >= .61) {
          arrived = true;
          impact();
          SFX.play(peaceful ? 'secure' : 'impact', 0, 0, speed(), p);
        }
        if (u > .44 && u < .79 && !reduce.matches) {
          const phase = (u - .61)/.17;
          if (scene.view.wave) scene.view.wave[1] = V.clamp(phase*1.5);
          scene.view.strike = [a.i, phase, p, peaceful ? -1 : 1];
          Battle.effect(a, phase, scene.view, scene.points(), false);
        } else {
          delete scene.view.strike;
          if (u > .79 && scene.view.wave) {
            delete scene.view.wave;
            Battle.clear();
          }
        }
        scene.refresh();
      });
    } finally {
      clear();
      $('contact').textContent = initialContact;
      if (flat) scene.toggleFlat(true);
      else await scene.fly(V.aim(end, 1.01), 440 / speed());
    }
  }

  async function ground(p, a, impact, replaying) {
    const {
      type,
      i
    } = a;
    const action = {
      kind: 'ground',
      i,
      p,
      t: 0
    };
    Ships.state.animation = action;
    const soft = ['boost', 'occupy', 'move', 'retreat'].includes(type);
    const heavy = ['combo', 'siege','jump'].includes(type);
    const target = War.cities[i].xyz;
    const origins = a.bases || (a.from === undefined ? [] : [a.from]);
    let center = V.mul(target, origins.length === 1 ? 1.13 : 2);
    for (const k of origins) center = V.add(center, War.cities[k].xyz);
    if (V.dot(V.unit(center), target) < .61) center = target;
    const framing = origins.length > 1 ? .90 : heavy ? .97 : 1.04;
    if (!scene.flat()) await scene.fly(V.aim(center, framing), 420 / speed());
    scene.draw();
    const pan = k => scene.point(k).x / stage.clientWidth * 2 - 1;
    if (!soft && !reduce.matches) {
      const delay = type==='siege' ? .32 : .055;
      if (type === 'combo') {
        banner(t('Ataque combinado','Combined attack') + '  /  ' + origins.length +
          t(' escuadras',' wings') + '  →  ' + War.cities[i].name, p);
        origins.forEach((base, n) => {
          SFX.play('flyby',pan(base),pan(i),speed(),p);
          const fire = Battle.release(n)*1.84;
          SFX.sample('ground', p, fire, speed(), pan(base));
        });
      } else if (a.jump || !SFX.sample('ground',p,delay,speed(),pan(a.from))) {
        SFX.play(type==='take' || type==='jump' ? 'shot' : type,pan(a.from),pan(i),speed(),p);
      }
    } else if (soft) SFX.play(type,pan(a.from??i),pan(i),speed(),p);
    const travel = type === 'combo' ? 1840 : heavy ? 970 : soft ? 845 : 805;
    const tail = type === 'combo' ? 1360 : type === 'occupy' ? 1100 : heavy ? 1060 : soft ? 520 : 745;
    const zoom = scene.view.zoom;
    const camera = {...scene.view};
    const aim = V.aim(target);
    const yaw = Math.atan2(Math.sin(aim.yaw-camera.yaw), Math.cos(aim.yaw-camera.yaw));
    let arrived = false;
    await run(travel + tail, u => {
      action.t = u;
      const ms = u * (travel + tail) - travel;
      const phase = ms / (ms < 0 ? travel : tail);
      if (ms >= 0 && !arrived) {
        arrived = true;
        impact();
        SFX.play(type === 'occupy' ? 'secure' : soft ? 'shield' : heavy ? 'impact' : 'hit', pan(i), pan(i), speed(), p);
      }
      if (reduce.matches) return;
      if (type === 'combo' && !scene.flat()) {
        const sweep = Flight.ramp(phase,-.92,.17);
        scene.view.yaw = camera.yaw+yaw*.73*sweep;
        scene.view.pitch = camera.pitch+(aim.pitch-camera.pitch)*.73*sweep;
        scene.view.zoom = zoom+.19*sweep-.09*Flight.ramp(phase,.25,1);
      } else scene.view.zoom = zoom + (heavy ? .091 : .035) * (1 - Math.abs(phase)) ** 2;
      if (scene.view.wave) scene.view.wave[1] = V.clamp(ms / 580);
      scene.view.strike = [i, phase, p, soft ? -1 : heavy ? 1 : 0];
      scene.refresh();
      Battle.effect(a, phase, scene.view, scene.points(), scene.flat());
    });
    if (type !== 'combo' || scene.flat()) scene.view.zoom = zoom;
  }

  // Vista orbital continua. Los tiempos de la grúa no controlan la reparación.
  async function workshop(p, online, impact) {
    const s = get();
    const ship = s.ships[p];
    if (reduce.matches || p !== s.side) {
      impact?.();
      await run(online ? 540 : 430, () => {});
      return;
    }
    scene.globe();
    const focus = V.aim(ship.pos,1.32);
    await scene.fly(focus,360/speed());
    const animation = {kind:online?'online':'rebuild',p,t:0};
    Ships.state.animation = animation;
    const cues = online ? [[0,'latch'],[.18,'engines'],[.46,'exitBurn'],[.75,'shield']] :
      [[.02,'flyby'],[.37,'latch'],[.47,'repair'],[.77,'shieldCast']];
    let next=0;
    await run(online ? 2880 : 2540, u => {
      animation.t = u;
      scene.view.yaw = focus.yaw + .245*Math.sin(u*Math.PI)*(p===1?1:-1);
      scene.view.pitch = focus.pitch - .079*Math.sin(u*Math.PI);
      scene.view.zoom = focus.zoom+.405*Math.sin(u*Math.PI);
      if (!online && u>=.47) impact();
      while (next<cues.length && u>=cues[next][0]) {
        const [mark,sound]=cues[next++];
        if (u-mark<.12) SFX.play(sound,-.31,.27,speed(),p);
      }
      scene.refresh();
    });
  }

  async function relaunch(p) {
    const name=Orbital.names[p];
    banner(name + t(' / En servicio · 50 casco · 10 escudo',' / Online · 50 hull · 10 shield'),p);
    render();
    try {
      await workshop(p,true);
    } finally {
      clear();
    }
  }

  async function order(p, command, onCommit, replaying = false) {
    const s = get(),
      a = War.plan(s, p, command);
    if (!a.ok) return false;
    a.p = p;
    const target = War.cities[a.i];
    const label = a.type === 'repair' ? Orbital.names[p] : a.type === 'intercept' ? Orbital.names[3 - p] : target.name;
    const old = s.owner[a.i];
    const stationed = s.units[a.i];
    const beforeHull = s.ships[p].hull;
    const report = $('hitReport');
    // Aprovechar el gesto que confirma la orden antes de mover la cámara.
    if (!replaying && ((a.type==='boost' && a.add) || a.type==='deploy')) {
      SFX.radio(p,s.round,p===s.side);
    }

    function outcome() {
      if (a.type === 'orbit' || a.type === 'escape') return;
      let text = '';
      if (a.type === 'rebuild') text = p===s.side ?
        t('Defiende ','Defend ')+label : t('Taller rival en ','Enemy workshop at ')+label;
      else if (a.type === 'repair') text = t('Casco ', 'Hull ') + beforeHull + ' → ' + s.ships[p].hull;
      else if (a.type === 'intercept') {
        const ship = s.ships[3 - p];
        text = Orbital.names[3 - p] + '  ⬡ ' + ship.shield + ' / ' + ship.hull + '%';
      } else if (a.type === 'cover' || a.type === 'shield') text = t('Defensa +2', 'Defense +2');
      else if (old !== s.owner[a.i]) text = t('Guarnición ', 'Garrison ') + s.units[a.i];
      else text = target.name + '  ' + stationed + ' → ' + s.units[a.i];
      report.dataset.t = p;
      report.textContent = text;
      report.hidden = false;
    }
    banner((replaying ? '↺ ' : '') + Briefing.verb(a.type, t) + ' / ' + label, p);
    for (const k of [a.i, ...(a.bases || [a.from])]) if (pins[k]) pins[k].classList.add('actor');
    let applied = false;

    function impact() {
      if (applied) return;
      applied = War.act(s, p, a);
      if (!applied) throw Error('Order changed during playback');
      if (s.owner[a.i] !== old && !reduce.matches) {
        scene.view.wave = [a.i, 0, old];
        $('readout').textContent = target.name + '  /  ' + (p === 1 ? 'AUTOBOTS' : 'DECEPTICONS');
      }
      outcome();
      if (onCommit) onCommit();
      render();
    }
    try {
      if (a.type === 'rebuild') {
        await workshop(p,false,impact);
      } else if (a.type === 'repair' && p !== s.side) {
        // La reparación rival existe en el motor y en la crónica. Su filmación
        // y la vista de mantenimiento no se muestran al jugador contrario.
        impact();
        await run(645, () => {});
      } else if (a.type==='repair' && !replaying && s.rules?.cinema!==false && !reduce.matches) {
        impact();
        await cut('repair',p,[beforeHull,s.ships[p].hull]);
      } else if (a.carrier) await sortie(p, a, impact);
      else if (a.orbital) await space(p, a, impact, replaying);
      else {
        const flat = scene.flat();
        if (a.fire) {
          banner(Orbital.names[p] + t(' / Apoyo sobre ', ' / Supporting ') + label, p);
          // La primera pasada solo ilustra el apoyo. El motor cobra una sola vez.
          await space(p, a.fire, () => {}, replaying);
          delete scene.view.strike;
          banner(Briefing.verb(a.type, t) + ' / ' + label, p);
        }
        try {
          await ground(p, a, impact, replaying);
        } finally {
          if (flat && !scene.flat()) scene.toggleFlat(true);
        }
      }
    } finally {
      clear();
    }
    if (applied && !replaying && s.owner[a.i]!==old && s.owner[a.i]===p &&
        Sectors.capital(s,a.i) && s.over===null) {
      await cut('capital',p,{port:a.i});
    }
    return applied;
  }
  return {
    order,
    relaunch,
    duel,
    finale,
    evacuate,
    clear
  };
}
