// Coordinador de una partida independiente. La lógica del tablero reside en rules.js.
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  let archive, activeId;
  let onlineMode = false, onlineRef = null, onlinePoints = 0;
  let localSetup, replaceRef, waiting = false, netBlocked = false, netCode = '';
  let enemyPlayback = null;
  let rules=Fronts.defaults();
  const copy = value => JSON.parse(JSON.stringify(value));
  let es = params.get('lang') !== 'en';
  const t = (a, b) => es ? a : b;
  const name = p => ['Neutral', 'Autobots', 'Decepticons'][p];
  const title = i => War.cities[i].name;
  let difficulty = 1,
    faction = 1,
    selected = 0,
    speed = 1;
  let ready = false,
    busy = false,
    enemy = false,
    space = false,
    ended = false,
    replaying = false;
  let s = War.start(faction,difficulty,rules),
    last = null,
    stored = null,
    storage = true;
  s.side=0;
  let trackedShip = 0;
  let lesson = -1;
  let completed = 0;
  const exercise = () => Training.exercises[lesson];
  const get = () => s;
  const locked = () => !ready || busy || enemy || netBlocked;
  const pins = [];
  const markers = createMarkers(pins, select);
  const radar = makeRadar({
    get,
    select,
    focusShip,
    t
  });
  const scene = createScene({
    get,
    markers,
    radar,
    t,
    shipClick: focusShip,
    isLocked: locked
  });
  const animations = createSequences({
    get,
    scene,
    t,
    pins,
    speed: () => speed,
    commit: save,
    render
  });
  const music = musicControl(t);
  const panel = createOrders({
    getState: () => ({
      s,
      i: selected
    }),
    submit: execute,
    t,
    title,
    pins,
    refresh: () => scene.refresh(),
    focusRoute: (a, b) => scene.fly(Geometry.aim(a, b), 330),
    stopOrbit: () => {
      scene.stop();
      radar.toggle(false);
    }
  });
  const commands = commandDesk({
    get,
    submit: execute,
    t,
    pins,
    refresh: () => scene.refresh(),
    stop: () => {
      panel.close();
      scene.stop();
      radar.toggle(false);
    }
  });
  const deck = createDeck({
    get,
    t,
    select,
    tracking: () => trackedShip,
    onJump: () => {
      cancel();
      space = false;
      render();
      commands.begin(selected, true);
    },
    submit: execute,
    locate: focusShip,
    preview: path => {
      scene.preview(path);
      if (path) {
        radar.toggle(false);
        scene.globe();
        const span = V.angle(path.start, path.end);
        scene.fly(V.aim(V.sphere(path.start, path.end, .57), span > 1.7 ? .72 : .94), 420);
      }
    }
  });

  const room=createWarRoom({
    get,t,
    getRules:()=>({...rules,side:faction}),
    apply:preview,
    getArchive:()=>archive,
    start:()=>begin(false),
    resume(entry) {
      stored=entry || archive.latest();
      if (entry) begin(true);
      else render();
    }
  });

  const network = createOnlineRoom({
    t,
    prepare: prepareOnline,
    ready: () => ready && !busy,
    onMenu: () => render(),
    chooseLocal() {
      SFX.play('open');
      render();
    }
  });

  function readSave() {
    try {
      archive=WarArchive.open(localStorage);
      stored=archive.latest();
    } catch (error) {
      archive=WarArchive.open(null);
      storage=false;
    }
  }

  function save() {
    if (onlineMode || replaying || !s.side || lesson>=0 || !activeId) return;
    storage=archive.save({id:activeId,state:copy(s),selected,enemy});
    stored=archive.latest();
  }

  function cancel() {
    commands.close();
    panel.close();
    deck.reset();
    trackedShip = 0;
    scene.stop();
  }

  function language() {
    document.documentElement.lang = es ? 'es' : 'en';
    SFX.prepareVoices();
    document.title = t('Cybertron: Conquista · V1.1', 'Cybertron: Conquest · V1.1');
    document.querySelectorAll('[data-es]').forEach(node => {
      node.textContent = node.dataset[es ? 'es' : 'en'];
    });
    $('lang').textContent = es ? 'EN' : 'ES';
    $('back').hidden = params.get('home') !== '1';
    $('back').href = es ? '../es/index-es.html#conquest' : '../en/index-en.html#conquest';
    $('prev').title = t('Anterior', 'Previous');
    $('next').title = t('Siguiente', 'Next');
    $('mix').title = t('Mezclador', 'Mixer');
    $('manual').textContent = '';
    for (const text of Briefing.guide(t)) {
      const li = document.createElement('li');
      li.textContent = text;
      $('manual').append(li);
    }
    music();
    scene.labels();
    render();
  }
  let clearGestures;

  function layout() {
    if (clearGestures) clearGestures();
    War.activate(s.level);
    markers.rebuild();
    clearGestures = addRouteGestures({
      pins,
      getState: get,
      canDrag: () => !space && !commands.active(),
      stop: scene.stop,
      connect: (from, to) => {
        if (locked() || ended || !s.left) return;
        cancel();
        space = false;
        select(from, false);
        panel.connect(from, to);
      }
    });
    scene.refresh(selected);
  }

  function preview(side, configuration) {
    if (busy || s.side || !Fronts.valid(configuration)) return;
    faction=side;
    rules={...configuration};
    difficulty=Fronts.size(rules.rank);
    s=War.start(side,difficulty,rules);
    s.side=0;
    selected=0;
    layout();
    render();
  }

  function select(i, focus = true) {
    if (locked() || ended || !War.cities[i]) return;
    if (!s.side) {
      scene.focus(i);
      return;
    }
    if (exercise()?.key === 'scan' && i === 0 && !commands.active() && !panel.route()) {
      if ($('lesson').dataset.scanned === 'true') {
        enterLesson(lesson + 1);
        return;
      }
    }
    if (commands.pick(i) || panel.pick(i)) return;
    if (space && deck.routing()) {
      selected = i;
      SFX.play('pick');
      deck.plot(i);
      render();
      return;
    }
    cancel();
    SFX.play('pick');
    selected = i;
    if (focus) scene.focus(i);
    render();
  }

  function focusShip(p) {
    if (locked() || !s.side || ended || Ships.state.fallen === p) return;
    cancel();
    space = true;
    trackedShip = p;
    if (s.ships[p].recovery) selected = s.ships[p].recovery.sector;
    scene.globe();
    scene.fly(V.aim(s.ships[p].pos, 1.12));
    render();
  }

  function homePanel() {
    network.labels();
    $('setupMode').textContent = onlineMode ? 'ONLINE / PvE' : 'V1.1 / LOCAL';
    $('backToModes').textContent = onlineMode ? t('Menú online','Online menu') : t('Cambiar modo','Change mode');
    $('backToModes').disabled = busy;
    $('configure').hidden = $('training').hidden = $('archive').parentElement.hidden = onlineMode;
    network.ops.deployment(onlineMode, rules.rank, busy);
    $('netSetup').hidden = $('setupBoard').hidden = !onlineMode;
    $('setupBoard').disabled = $('netCinema').disabled = busy;
    $('netReward').textContent = t('Victoria +','Win +') + [50,75,100,175,250][rules.rank] + ' pts';
    $('red').disabled = $('purple').disabled = busy;

    $('objective').textContent=Fronts.objective(s,t)+'.';
    $('scenarioName').textContent=room.describe(s);
    $('archive').disabled=$('configure').disabled=locked();
    $('matchCount').textContent=s.owner.length;
    $('matchGoal').textContent=rules.victory==='territory'?War.goal(s):rules.victory==='capitals'?'2 ★':t('Eliminar','Eliminate');
    $('matchRounds').textContent = Cities.rounds(s);
    $('start').textContent = t('Iniciar conquista', 'Start conquest') + '  →';
    $('start').disabled = !ready || busy || (onlineMode && network.ops.paused());
    $('training').disabled = !ready || busy;
    $('resume').hidden = onlineMode || !stored;
    $('resume').disabled = locked();
    if (stored) $('resume').textContent = t('Continuar', 'Resume') + ' · ' + name(stored.state.side) + ' / R' + stored.state.round;
    $('red').setAttribute('aria-pressed', String(faction === 1));
    $('purple').setAttribute('aria-pressed', String(faction === 2));
    $('levelHint').textContent=Fronts.describe(Fronts.ranks[rules.rank],t);
    document.querySelectorAll('[data-rank]').forEach(b=>{
      b.disabled = busy;
      b.setAttribute('aria-pressed',String(+b.dataset.rank===rules.rank));
    });
  }

  // El tutorial comparte motor y controles. Nunca lee ni escribe el guardado real.
  function enterLesson(index, resetBlock = false) {
    cancel();
    radar.toggle(false);
    if (index === 0 && lesson < 0) {
      SFX.stopVoice();
      completed = 0;
    }
    else if (!resetBlock && index > lesson) completed++;
    lesson = index;
    const step = exercise();
    if (step.setup) {
      s = step.setup();
      last = null;
      layout();
    }
    enemy = ended = false;
    selected = step.i;
    space = !!step.space;
    $('lessonError').hidden = true;
    $('lesson').dataset.scanned = 'false';
    scene.globe();
    scene.focus(selected);
    render();
  }

  function wrongObjective() {
    $('lessonError').hidden = false;
    $('lessonError').textContent = t('Esa orden no cumple el objetivo. No se ha gastado nada.',
      'That order does not match your objective. No resources spent.');
  }

  function lessonPanel() {
    const step = exercise();
    const show = !!step && !ended;
    $('lesson').hidden = !show;
    document.body.classList.toggle('training', show);
    document.querySelectorAll('.guided').forEach(el => el.classList.remove('guided'));
    if (!show) return;
    $('restart').hidden = true;
    $('save').textContent = t('Simulación · sin guardar', 'Simulation · not saved');
    $('lessonStep').textContent = t('Relevo', 'Lifeline') + '  /  ' + (lesson+1) + ' · ' + Training.exercises.length;
    $('lessonTitle').textContent = t(...step.title);
    $('lessonTask').textContent = t(...step.task);
    $('lessonBar').value = (lesson+1) / Training.exercises.length;
    for (const id of ['leaveLesson', 'repeatLesson', 'skipLesson']) $(id).disabled = locked();
    $('skipLesson').hidden = !Training.exercises.some((next, i) => i > lesson && next.setup);
    $('end').disabled = locked() || step.key !== 'turn';
    $('surrender').hidden = step.key !== 'evacuate';
    if (locked()) return;
    const hint = step.target || '[data-skill="' + step.key + '"]';
    const node = document.querySelector(hint);
    if (node && !node.disabled) node.classList.add('guided');
  }

  function hud() {
    const p = s.side || faction,
      lockedNow = locked();
    document.documentElement.dataset.faction = p === 1 ? 'autobots' : 'decepticons';
    document.documentElement.style.setProperty('--a', p === 1 ? '#ff8377' : '#ce9fff');
    $('intro').hidden = !!s.side;
    $('play').hidden = !s.side || ended;
    $('result').hidden = !ended;
    $('sensors').hidden = !s.side || ended;
    $('restart').hidden = !s.side || ended;
    $('surrender').disabled = lockedNow || ended;
    $('history').disabled=$('finalHistory').disabled=lockedNow;
    $('history').hidden=!!exercise() && !s.history;
    $('finalHistory').hidden=!!exercise();
    $('surrender').hidden = false;
    $('save').textContent = !$('onlinePanel').hidden && !s.side ? 'Online / PvE' : !storage ? t('Sin almacenamiento', 'No storage') : stored ? t('Guardado local', 'Local save') : t('Un jugador', 'Single player');
    $('target').textContent = s.rules?.victory==='capitals' ? t('2 CAPITALES','2 CAPITALS') :
      s.rules?.victory==='elimination' ? t('ELIMINAR','ELIMINATE') : t('META · ', 'GOAL · ') + War.goal(s);
    $('target').title=Fronts.objective(s,t);
    $('bars').innerHTML = s.owner.slice().sort((x, y) => (x === 1 ? -1 : x) - (y === 1 ? -1 : y)).map(x => '<span data-t="' + x + '"></span>').join('');
    for (const k of [1, 2]) {
      const ship = s.ships[k];
      $('score' + k).textContent = War.count(s, k);
      $('focus' + k).disabled = lockedNow || !s.side || ended;
      const out = Ships.state.fallen === k || Ships.state.departed === k;
      const offline = !Orbital.live(s,k);
      const focus = $('focus' + k);
      focus.dataset.health = out ? 'out' : ship.hull <= 35 ? 'critical' : ship.hull < 70 ? 'worn' : 'active';
      focus.style.setProperty('--hp', ship.hull+'%');
      const label = Ships.state.departed === k ? t('Evacuada','Evacuated') : out ? t('Destruida', 'Destroyed') : offline ? t('Inactiva', 'Offline') : Orbital.names[k];
      const nameTag = out || offline ? Orbital.names[k] + ' · ' + label : label;
      focus.innerHTML = '<strong>' + nameTag + '</strong>';
      if (!out) {
        focus.innerHTML += '<span class="shieldStat"><b>⬡</b> ' + ship.shield + '%</span>' +
          '<span class="hullStat">' + t('Casco ', 'Hull ') + ship.hull + '%</span>';
      }
      focus.setAttribute('aria-label', nameTag + (out ? '' :
        t(' · Escudo ', ' · Shield ') + ship.shield + '%' + t(' · Casco ', ' · Hull ') + ship.hull + '%'));
      $('focus' + k).title = Orbital.names[k] + ' · ' + t('Motores ', 'Engines ') + ship.engines + ' · ' + t('Armas ', 'Weapons ') + ship.weapons + ' · ' + t('Energía ', 'Energy ') + ship.power;
    }
    $('contact').dataset.state = Orbital.contact(s) ? 'engaged' : 'clear';
    $('contact').textContent = Ships.state.fallen || Ships.state.departed ? '' : Orbital.contact(s) ? t('CONTACTO', 'CONTACT') : t('EN ÓRBITA', 'IN ORBIT');
    if (s.side && !ended && (s.ships[1].recovery || s.ships[2].recovery)) {
      $('contact').textContent = t('RESCATE','RECOVERY');
      $('contact').dataset.state = 'rescue';
    }
    $('sound').setAttribute('aria-pressed', String(SFX.enabled()));
    $('audioText').textContent = SFX.enabled() ? t('Sonido', 'Sound') : t('Silencio', 'Muted');
    $('sound').title = t('Activar o silenciar', 'Toggle sound');
    $('replay').disabled = !last || lockedNow;
    $('replay').textContent = replaying ? t('Repetición', 'Replay') : t('↺ Mi jugada', '↺ My move');
    for (const id of ['restart', 'speed', 'prev', 'next', 'end', 'landTab', 'spaceTab', 'spin', 'center', 'toggle']) {
      $(id).disabled = lockedNow;
    }
    $('scan').disabled = lockedNow || ended;
    markers.update(s, selected, lockedNow || ended, t);
    radar.refresh();
    scene.refresh(selected);
  }

  function groundPanel() {
    const {
        side: p
      } = s,
      i = selected,
      own = s.owner[i] === p;
    const boost = War.plan(s, p, {
      type: 'boost',
      i
    });
    $('action').hidden = !own;
    $('action').disabled = locked() || !boost.ok;
    $('action').textContent = (s.damage[i] ? t('Reparar', 'Repair') : t('Reforzar', 'Reinforce')) + (boost.add ? ' +' + boost.add : '') + t(' · 1 orden', ' · 1 order');
    $('launch').textContent = own ? t('Atacar desde aquí', 'Attack from here') : s.owner[i] === 0 ? t('Ocupar · elegir bases', 'Occupy · select bases') : t('Atacar · elegir bases', 'Attack · select bases');
    $('launch').disabled = locked() || !s.left || own && s.units[i] < 2;
    const jumpReady = Orbital.jumpReady(s,p,i);
    $('jump').textContent = !s.jump[p] ? t('Salto agotado', 'Jump spent') :
      !Orbital.live(s, p) ? t('Salto desde base · 1 orden', 'Base jump · 1 order') :
      t('Salto de ', 'Jump with ') + Orbital.names[p] + t(' · 3 energía', ' · 3 energy');
    $('jump').disabled = locked() || !jumpReady;
    $('plan').textContent = own
      ? t('Elige el objetivo y las tropas que quieres enviar.', 'Choose a target and how many troops to send.')
      : s.owner[i] === 0 ? t('Ocupación sin disparos. Supera la resistencia neutral.', 'Peaceful occupation. Overcome neutral resistance.')
      : t('Selecciona una base o coordina varias contra este sector.', 'Pick a base or coordinate several against this sector.');
    panel.update(s, i, locked());
    $('neighbors').textContent = '';
    for (const k of War.cities[i].links) {
      const b = document.createElement('button');
      b.dataset.t = s.owner[k];
      b.textContent = title(k) + ' ' + s.units[k];
      b.onclick = () => select(k);
      b.disabled = locked();
      $('neighbors').append(b);
    }
    commands.render();
  }

  function render() {
    hud();
    onlineHud();
    if (!s.side || ended) lessonPanel();
    if (!s.side) return homePanel();
    if (ended) {
      $('result').dataset.t = exercise() ? 1 : s.over;
      const stats = $('reportStats');
      stats.hidden = !!exercise();
      stats.textContent = '';
      for (const [k,v] of [
        [t('Tus bases','Your bases'), War.count(s,s.side)],
        [t('Duelos','Duels'), s.battles || 0],
        [t('Rondas','Rounds'), s.round]
      ]) {
        const cell = document.createElement('span');
        const count = document.createElement('b');
        count.textContent = v;
        cell.append(count,document.createTextNode(k));
        stats.append(cell);
      }
      if (exercise()) {
        $('finalRound').textContent = t('Operación Relevo', 'Operation Lifeline');
        $('medal').src = $('red').querySelector('img').src;
        $('verdict').textContent = t('Extracción completada', 'Extraction complete');
        $('reason').textContent = (completed + 1) + ' / ' + Training.exercises.length +
          t(' objetivos completados. ', ' objectives completed. ') + s.evacuated +
          t(' tropas a salvo. Tu partida guardada sigue intacta.', ' troops safe. Your saved game is untouched.');
        $('again').textContent = t('Volver al menú', 'Back to menu');
        return;
      }
      $('again').textContent = onlineMode ? t('Volver al menú online', 'Online menu') : t('Nueva partida', 'New match');
      $('finalRound').textContent = t('Conquista · Ronda ', 'Conquest · Round ') + s.round;
      $('medal').src = $(s.over === 1 ? 'red' : 'purple').querySelector('img').src;
      if (s.departure) {
        const departing = s.departingSide ?? s.side;
        if (departing !== s.side) {
          $('verdict').textContent = t('Victoria · Retirada rival', 'Victory · Enemy withdrawal');
          $('reason').textContent = Orbital.names[departing] +
            t(' abandona el frente. Tropas evacuadas ', ' abandons the front. Troops rescued ') +
            s.evacuated + ' / ' + s.departure.total + '.';
          return;
        }
        $('verdict').textContent = s.departure.blocked ? t('Evacuación bloqueada','Evacuation blocked') :
          s.evacuated<s.departure.total ? t('Evacuación parcial','Partial evacuation') : t('Retirada completada','Evacuation complete');
        $('reason').textContent = Orbital.names[s.side] + t(' ha rescatado a ', ' rescued ') + s.evacuated +
          t(' tropas. Victoria de ', ' troops. Victory for ') + name(s.over) + '.';
        return;
      }
      $('verdict').textContent = s.over === s.side ? t('Victoria', 'Victory') : t('Derrota', 'Defeat');
      $('reason').textContent = Orbital.names[3 - s.over] + t(' destruida. ', ' destroyed. ') + 'Autobots ' + War.count(s, 1) + ' / Decepticons ' + War.count(s, 2);
      return;
    }
    const p = s.side,
      i = selected;
    $('round').textContent = t('Ronda ', 'Round ') + s.round + ' / ' + Cities.rounds(s);
    $('player').textContent = name(p) + ' · ' + Fronts.name(Fronts.ranks[Fronts.difficulty(s)],t);
    $('player').dataset.t = p;
    $('turn').textContent = replaying ? t('Repetición', 'Replay') : enemy ? t('Turno rival', 'Enemy turn') : busy ? t('En curso', 'In progress') : t('Tus órdenes', 'Your orders');
    $('orders').setAttribute('aria-label', t('Órdenes terrestres ', 'Ground orders ') + s.left);
    $('orders').innerHTML = [1, 2, 3].map(d => '<span class="' + (d > s.left ? 'used' : '') + '"></span>').join('');
    $('landTab').textContent = t('Tierra ', 'Ground ') + s.left + '/3';
    const job = s.ships[p].recovery;
    const targetJob = s.ships[3-p].recovery;
    const note = $('missionStatus');
    note.hidden = true;
    $('spaceTab').dataset.rescue = job ? 'yes' : 'no';
    $('spaceTab').textContent = Orbital.names[p] + ' · ' + (job ?
      (job.started ? t('En taller','In repair') : t('Rescate','Recovery')) :
      t('Energía ','Energy ') + s.ships[p].power + '/' + Orbital.limits.energy);
    if (!space && job) {
      note.hidden = false;
      const objective = job.started ? t('Defiende ','Defend ') :
        s.owner[job.sector]===p ? t('Abre Rescate para reparar en ','Open Recovery to repair at ') :
        t('Recupera ','Recapture ');
      note.textContent = Orbital.names[p] + '  /  ' + objective + title(job.sector);
    } else if (targetJob?.started && !(job && space)) {
      note.hidden = false;
      note.textContent = t('Toma ','Take ') + title(targetJob.sector) +
        t(' para interrumpir la reparación de ',' to interrupt repairs on ') + Orbital.names[3-p] + '.';
    } else if (!job && s.ships[p].relaunched===s.round) {
      note.hidden = false;
      note.textContent = Orbital.names[p] + t(' en servicio · Tregua orbital esta ronda',' back in service · Orbital truce this round');
    }
    $('play').classList.toggle('distress', !!job && space);
    if (!s.left && !locked()) $('turn').textContent = War.canOrbit(s,p) ?
      t('Queda la órbita', 'Orbital actions left') : t('Fin de las órdenes','No orders left');
    $('landTab').setAttribute('aria-pressed', String(!space));
    $('spaceTab').setAttribute('aria-pressed', String(space));
    $('spacePanel').hidden = !space;
    $('groundPanel').hidden = space;
    $('city').textContent = (Sectors.capital(s,i)?'★ ':'')+title(i);
    room.sector(s,i);
    $('owner').dataset.t = s.owner[i];
    const unitsLabel = s.units[i] === 1 ? t(' tropa', ' troop') : t(' tropas', ' troops');
    $('owner').textContent = name(s.owner[i]) + ' / ' + s.units[i] + unitsLabel;
    $('damage').hidden = !s.damage[i];
    $('damage').textContent = t('Daño ', 'Damage ') + s.damage[i];
    const supply = !s.owner[i] ? t('Sin facción', 'Unclaimed') : s.damage[i] ? t('Sin suministro', 'No supply') : t('Suministro activo', 'Supplied');
    const station = [1, 2].filter(k => Orbital.covers(s, k, i)).map(k => Orbital.names[k]).join(' + ');
    $('facts').textContent = t('Defensa ', 'Defense ') + Orbital.defence(s, i) + ' · ' + supply + (station ? ' · ' + station : '') + (Orbital.protectedCity(s, i) ? t(' · Escudo', ' · Shield') : '');
    if (space) deck.render(i, locked());
    else groundPanel();
    $('end').textContent = enemy ? t('Rival en acción', 'Enemy turn') : t('Terminar turno →', 'End turn →');
    lessonPanel();
    $('events').textContent = '';
    for (const [k, v, j] of s.log.slice(0, 3)) {
      const line = document.createElement('div');
      line.dataset.t = k;
      const destination = v === 'repair' ? Orbital.names[k] : v === 'intercept' ? Orbital.names[3 - k] : title(j);
      line.textContent = (k === p ? t('TÚ', 'YOU') : 'CPU') + ' · ' + Briefing.verb(v, t) + ' / ' + destination;
      $('events').append(line);
    }
  }

  // La simulación durante una secuencia solo anima una copia. El estado que se
  // conserva proviene del Worker, incluso si se omite un vídeo o falla la cámara.
  function visualState(state) {
    const next = copy(state);
    next.rules.cinema = $('netCinema').checked;
    return next;
  }

  function netStatus(code = '', paused = false) {
    netBlocked = paused;
    netCode = code;
    const label = s.side ? $('netError') : $('setupStatus');
    label.hidden = !code;
    label.dataset.error = String(code !== 'BUSY');
    label.textContent = code ? network.message(code) : '';
  }

  function onlineHud() {
    network.ops.hud(onlineMode && s.side ? s : null, ended);
    $('netHud').hidden = !onlineMode;
    $('netAward').hidden = $('matchBoard').hidden = $('resultBoard').hidden = !onlineMode;
    if (!onlineMode) return;
    $('restart').hidden = true;
    $('cinemaToggle').disabled = busy;
    $('cinemaToggle').setAttribute('aria-pressed', String($('netCinema').checked));
    $('cinemaToggle').title = t('Activar o desactivar las cinemáticas','Toggle cinematics');
    $('netExit').disabled = $('matchBoard').disabled = $('resultBoard').disabled = busy;
    $('netSkip').hidden = !enemyPlayback || enemyPlayback.skip;
    $('netReload').hidden = !netBlocked;
    $('netReload').disabled = busy;
    $('netSync').dataset.wait = String(netBlocked || waiting);
    $('netSync').textContent = netBlocked ? t('Sin sincronizar','Out of sync') : waiting ?
      t('Sincronizando…','Syncing…') : t('Online · Guardado','Online · Saved');
    if (enemyPlayback) {
      $('netSync').textContent = t('Rival ', 'Enemy ') + enemyPlayback.step + ' / ' + enemyPlayback.length;
    }
    $('save').textContent = s.side ? $('netSync').textContent : 'Online / PvE';
    if (netCode) netStatus(netCode, netBlocked);
    if (ended) {
      $('netAward').textContent = '+' + onlinePoints + t(' puntos · Clasificación global',' points · Global leaderboard');
    }
  }

  function acceptMatch(match) {
    if (!match?.id || !Number.isSafeInteger(match.version) || !War.valid(match.state)) return false;
    if (onlineRef && match.id !== onlineRef.matchId) return false;
    onlineRef = {matchId:match.id, version:match.version};
    s = visualState(match.state);
    netStatus();
    return true;
  }

  async function syncOnline(code = '') {
    waiting = true;
    render();
    const result = await CybertronOnline.current();
    waiting = false;
    if (result.code === 'UNAUTHORIZED' || result.code === 'NO_ACTIVE_MATCH' ||
        (result.match && result.match.id !== onlineRef.matchId)) {
      return leaveOnline(result.code === 'UNAUTHORIZED' ? result.code : 'MATCH_NOT_FOUND');
    }
    const previous = onlineRef.version;
    if (!result.success || !acceptMatch(result.match)) {
      netStatus('LOST', true);
      return;
    }
    last = null;
    space = false;
    if (code && (code === 'VERSION_CONFLICT' || previous === onlineRef.version)) netStatus(code);
    if (s.owner[selected] === undefined) selected = s.owner.indexOf(s.side);
    scene.refresh(selected);
  }

  async function playResponse(kind, command, result, before) {
    s = copy(before);
    if (kind === 'action') {
      selected = command.i;
      last = {before, cmd:copy(command)};
      render();
      await animations.order(s.side, command);
      if (command.type === 'orbit' && !s.over) await animations.duel();
      return;
    }
    if (kind !== 'endTurn' || !Array.isArray(result.orders)) return;
    const rival = 3 - s.side;
    if (War.beginTurn(s, rival)) await animations.relaunch(rival);
    if (result.orders.length) enemyPlayback = {step:0, length:result.orders.length, skip:false};
    for (const order of result.orders) {
      if (s.over !== null || !War.plan(s,rival,order).ok) break;
      enemyPlayback.step++;
      selected = order.i;
      render();
      await animations.order(rival, order);
      if (enemyPlayback.skip) return;
      if (order.type === 'orbit' && !s.over) await animations.duel();
      if (enemyPlayback.skip) return;
    }
    if (!result.result && !s.over) {
      if (War.finishRound(s)) await animations.relaunch(s.side);
      await animations.duel();
    }
  }

  async function onlineOrder(kind, command) {
    if (!onlineRef || netBlocked) return false;
    netStatus();
    waiting = true;
    enemy = kind === 'endTurn';
    render();
    const result = await CybertronOnline[kind](onlineRef, command);
    waiting = false;
    if (!result.success) {
      enemy = false;
      if (result.code === 'UNAUTHORIZED') leaveOnline(result.code);
      else if (['INVALID_ACTION','INVALID_COMMAND','ACTIONS_REMAINING','ENDPOINT_NOT_FOUND'].includes(result.code)) {
        netStatus(result.code);
      } else {
        // Una respuesta perdida puede corresponder a una escritura ya realizada.
        // Se consulta al servidor sin repetir la orden ni reclamar puntos.
        await syncOnline(result.code);
      }
      return false;
    }

    const final = result.code === 'MATCH_FINISHED';
    const state = final ? result.result?.state : result.match?.state;
    const offset = result.match?.historyOffset;
    if (offset !== undefined) {
      if (!Array.isArray(state?.history) || offset !== s.history.length) {
        enemy = false;
        await syncOnline('VERSION_CONFLICT');
        return false;
      }
      state.history = s.history.concat(state.history);
    }
    const valid = state && War.valid(state, final) && s.side === state.side &&
      (final ? state.over === result.result.winner && [1,2].includes(state.over) &&
        Number.isSafeInteger(result.pointsAwarded) :
        result.match.id === onlineRef.matchId && result.match.version === onlineRef.version + 1);
    if (!valid) {
      enemy = false;
      await syncOnline('INVALID_RESPONSE');
      return false;
    }

    const before = s;
    try {
      await playResponse(kind, command, result, before);
    } catch (error) {
      console.warn('Playback interrupted', error.message);
    } finally {
      enemyPlayback = null;
      enemy = false;
      s = visualState(state);
      onlineRef = final ? null : {matchId:result.match.id, version:result.match.version};
    }

    if (final) {
      onlinePoints = result.pointsAwarded;
      network.ops.reward(result.reward);
      radar.toggle(false);
      last = null;
      try {
        if (s.departure) await animations.evacuate(s.departingSide, s.departure, before);
        else await animations.finale(s.over);
      } finally {
        ended = true;
      }
    } else if (kind === 'endTurn') {
      space = false;
      selected = s.ships[s.side].recovery?.sector ?? s.owner.indexOf(s.side);
      if (selected < 0) selected = 0;
      render();
      await scene.focus(selected);
    }
    return true;
  }

  // La configuración y el archivo local sobreviven al entrar y salir del online.
  function prepareOnline(continuing, ref) {
    if (busy || !ready || s.side) return;
    localSetup = {faction, rules:{...rules}};
    onlineMode = true;
    onlineRef = continuing ? ref : null;
    replaceRef = continuing ? undefined : ref;
    onlinePoints = 0;
    network.ops.reward(null);
    netStatus();
    network.show('setupPanel');
    preview(1, Fronts.defaults());
    if (continuing) begin(true);
  }

  function leaveOnline(note = '') {
    if (note === 'UNAUTHORIZED') CybertronOnline.clear();
    onlineMode = waiting = netBlocked = false;
    onlineRef = replaceRef = null;
    netCode = '';
    $('netError').hidden = $('setupStatus').hidden = true;
    if (localSetup) {
      rules = localSetup.rules;
      faction = localSetup.faction;
      localSetup = null;
    }
    reset(true);
    network.lobby(note);
  }

  async function openMatch(continuing) {
    if (!continuing && replaceRef && !await network.confirmChange(true)) return false;
    netStatus('BUSY');
    const data = continuing ? await CybertronOnline.current() :
      await CybertronOnline.create(rules.rank, faction, replaceRef, network.ops.options());
    if (!data.success || !acceptMatch(data.match)) {
      // Un fallo de lectura nunca crea una partida ni abre silenciosamente otra.
      const code = data.code === 'NO_ACTIVE_MATCH' || data.success ? 'MATCH_NOT_FOUND' : data.code;
      if (continuing || ['ACTIVE_MATCH_EXISTS','VERSION_CONFLICT','UNAUTHORIZED','SERVER_OFFLINE','MAINTENANCE'].includes(code)) {
        leaveOnline(code);
      } else netStatus(code || 'INVALID_RESPONSE');
      return false;
    }
    activeId = null;
    replaceRef = undefined;
    $('setupStatus').hidden = true;
    return true;
  }

  async function finish() {
    radar.toggle(false);
    save();
    await animations.finale(s.over);
    ended = true;
  }

  async function resolve(p, cmd) {
    if (!War.plan(s, p, cmd).ok) return false;
    if (onlineMode) return onlineOrder('action', cmd);
    if (!enemy) last = {
      before: copy(s),
      cmd: copy(cmd)
    };
    selected = cmd.i;
    render();
    await animations.order(p, cmd, save);
    if (s.over !== null) {
      await finish();
      return true;
    }
    if (cmd.type === 'orbit') await animations.duel();
    save();
    return true;
  }

  async function cpuTurn(resume = false) {
    if (onlineMode) return onlineOrder('endTurn');
    if (!resume) {
      enemy = true;
      const online = War.beginTurn(s, 3 - s.side);
      save();
      if (online) await animations.relaunch(3-s.side);
    }
    render();
    const rival = 3 - s.side;
    if (lesson < 0 && War.canWithdraw(s, rival)) {
      const convoy = copy(s);
      if (War.withdraw(s, rival)) {
        enemy = false;
        last = null;
        save();
        await animations.evacuate(rival, s.departure, convoy);
        ended = true;
        return;
      }
    }
    // Las acciones de coste terrestre cero también deben consumir un recurso finito.
    while (s.over === null && (s.left || War.canOrbit(s, 3 - s.side))) {
      await new Promise(resolve => setTimeout(resolve, [620, 340, 210][s.level] / speed));
      const cmd = Opponent.choose(s, 3 - s.side);
      if (!cmd || !(await resolve(3 - s.side, cmd))) break;
    }
    if (s.over === null) {
      const online = War.finishRound(s);
      enemy = false;
      if (s.over !== null) await finish();
      else {
        selected = online ? Orbital.sector(s,s.side) :
          s.ships[s.side].recovery?.sector ?? s.owner.findIndex(k => k === s.side);
        save();
        if (online) await animations.relaunch(s.side);
        await animations.duel();
        save();
        await scene.focus(selected);
      }
    }
    enemy = false;
  }

  async function transaction(work) {
    if (locked()) return;
    cancel();
    radar.toggle(false);
    busy = true;
    if (matchMedia('(max-width:780px)').matches && $('stage').getBoundingClientRect().top < 0) {
      document.querySelector('.field').scrollIntoView({
        block: 'start',
        behavior: 'smooth'
      });
    }
    try {
      render();
      await work();
    } catch (error) {
      console.error(error);
      if (onlineMode) {
        enemy = waiting = false;
        if (!ended) netStatus('LOST', !!s.side);
        return;
      }
      $('warning').hidden = false;
      $('warning').textContent = t('Operación interrumpida. Recarga para recuperar el guardado.', 'Order interrupted. Reload to restore the saved game.');
    } finally {
      busy = false;
      animations.clear();
      render();
    }
  }

  function execute(cmd) {
    if (locked() || ended || !s.side) return;
    if (exercise() && !Training.accepts(exercise(), War.plan(s, s.side, cmd))) {
      wrongObjective();
      return;
    }
    transaction(async () => {
      if (!(await resolve(s.side, cmd))) return;
      if (exercise()) {
        enterLesson(lesson+1);
        return;
      }
      if (!ended && !s.left) {
        if (!War.canOrbit(s, s.side)) await cpuTurn();
        else space = true;
      }
    });
  }

  function reset(preserveSetup = false) {
    lesson = -1;
    selected = 0;
    cancel();
    enemy = ended = space = false;
    Ships.state.fallen = Ships.state.departed = 0;
    last = null;
    SFX.stopVoice();
    radar.toggle(false);
    activeId=null;
    if (preserveSetup !== true) rules={...rules,seed:Fronts.seed()};
    difficulty=Fronts.size(rules.rank);
    s=War.start(faction,difficulty,rules);
    s.side=0;
    layout();
    scene.fly(scene.home);
    render();
  }

  function begin(resume) {
    if (locked() || s.side || (resume && !stored && !onlineMode)) return;
    transaction(async () => {
      SFX.stopVoice();
      if (onlineMode) {
        if (!await openMatch(resume)) return;
      } else {
        activeId=resume ? stored.id : archive.id();
        s = resume ? copy(stored.state) : War.start(faction, difficulty, rules);
      }
      const firstBase = s.owner.findIndex(p => p === s.side);
      selected = resume && !onlineMode ? stored.selected : (s.capitals?.[s.side - 1] ?? firstBase);
      if (!Number.isInteger(s.units[selected])) selected = firstBase;
      enemy = resume && !onlineMode && stored.enemy;
      space = ended = false;
      difficulty=s.level;
      if (resume || onlineMode) rules=s.rules ? {...s.rules} : Fronts.defaults(s.level+1);
      faction = s.side;
      layout();
      render();
      SFX.play('open');
      scene.globe();
      await scene.fly(scene.home, 350);
      save();
      if (!onlineMode) await animations.duel();
      save();
      if (!onlineMode && (enemy || (!s.left && !War.canOrbit(s, s.side)))) await cpuTurn(enemy);
      else if (!s.left) space = true;
      if (!ended) await scene.fly(resume ? V.aim(War.cities[selected].xyz) : scene.home, 480);
    });
  }
  $('surrender').onclick = () => {
    if (locked() || !s.side || ended) return;
    const plan = War.evacuation(s,s.side);
    const risk=plan.blocked ? t('La flota rival bloqueará la salida.', 'The opposing fleet will block your escape.') :
      plan.intercepted ? t('El convoy estará bajo fuego.', 'The convoy will come under fire.') :
      t('El corredor está libre.', 'The escape corridor is clear.');
    $('evacText').textContent=risk+' '+Orbital.names[s.side]+t(' rescatará a ', ' will rescue ')+
      plan.rescued+' / '+plan.total+t(' tropas. El rival ganará y la guerra quedará archivada.',
        ' troops. Your opponent wins. This war will be archived.');
    $('evacConfirm').textContent=plan.blocked?t('Confirmar rendición','Confirm surrender'):t('Evacuar tropas','Evacuate troops');
    if (onlineMode) {
      $('evacText').textContent = risk + t(' Al rendirte termina la partida sin sumar puntos. No podrás continuarla.',
        ' Surrender ends this game without points. You cannot resume it.');
    }
    if (exercise()) {
      $('evacText').textContent = t('Último ejercicio. Evacúa a ', 'Final exercise. Evacuate ') + plan.total +
        t(' tropas. Se cerrará solo la simulación.', ' troops. Only the simulation will close.');
    }
    $('evacDialog').showModal();
  };
  $('evacConfirm').onclick = () => {
    $('evacDialog').close();
    transaction(async () => {
      if (onlineMode) return onlineOrder('surrender');
      // El convoy necesita las guarniciones previas al cierre de la guerra.
      const convoy = copy(s);
      War.surrender(s, s.side);
      last = null;
      save();
      await animations.evacuate(s.side, s.departure, convoy);
      ended = true;
    });
  };

  $('journal').addEventListener('close',()=>{
    if (exercise()?.key==='history' && !locked()) enterLesson(lesson+1);
  });
  $('training').onclick = () => {
    if (onlineMode || locked() || s.side) return;
    SFX.play('open');
    enterLesson(0);
  };
  $('leaveLesson').onclick = reset;
  $('repeatLesson').onclick = () => enterLesson(lesson);
  $('skipLesson').onclick = () => {
    const next = Training.exercises.findIndex((step, index) => index > lesson && step.setup);
    if (next < 0) return;
    enterLesson(next, true);
  };
  $('scan').addEventListener('click', () => {
    if (exercise()?.key === 'scan' && !$('radar').hidden) $('lesson').dataset.scanned = 'true';
  });
  $('backToModes').onclick = () => {
    if (s.side || lesson >= 0 || busy) return;
    if (onlineMode) leaveOnline();
    else network.show('modeSelect');
  };

  $('start').onclick = () => begin(false);
  $('resume').onclick = () => { if (!onlineMode) begin(true); };
  $('again').onclick = $('restart').onclick = () => {
    if (busy) return;
    if (onlineMode) leaveOnline();
    else reset();
  };
  $('netSkip').onclick = () => {
    if (!enemyPlayback) return;
    enemyPlayback.skip = true;
    s.rules.cinema = false;
    $('netSkip').hidden = true;
  };
  $('cinemaToggle').onclick = () => {
    if (busy || !onlineMode || !s.side) return;
    $('netCinema').checked = !$('netCinema').checked;
    s.rules.cinema = $('netCinema').checked;
    onlineHud();
  };
  $('netExit').onclick = () => { if (!busy && onlineMode) leaveOnline(); };
  $('netReload').onclick = () => {
    if (busy || !onlineMode || !onlineRef) return;
    netBlocked = false;
    transaction(() => syncOnline());
  };
  $('red').onclick=()=>preview(1,rules);
  $('purple').onclick=()=>preview(2,rules);
  document.querySelectorAll('[data-rank]').forEach(b=>b.onclick=()=>{
    const rank=Number(b.dataset.rank);
    const defaults=Fronts.defaults(rank,rules.scenario,rules.seed);
    preview(faction,{...rules,rank,neutral:defaults.neutral});
  });
  $('landTab').onclick = () => {
    cancel();
    space = false;
    render();
  };
  $('spaceTab').onclick = () => focusShip(s.side);
  $('focus1').onclick = () => focusShip(1);
  $('focus2').onclick = () => focusShip(2);
  $('launch').onclick = () => commands.begin(selected);
  $('jump').onclick = () => commands.begin(selected, true);
  $('action').onclick = () => execute({
    type: 'boost',
    i: selected
  });
  $('end').onclick = () => {
    if (!exercise()) return transaction(() => cpuTurn());
    if (exercise().key !== 'turn') return;
    transaction(async () => {
      enemy = true;
      War.beginTurn(s, 2);
      await resolve(2, {type: 'boost', i: 9});
      const online = War.finishRound(s);
      enemy = false;
      if (online) await animations.relaunch(s.side);
      enterLesson(lesson+1);
    });
  };
  $('prev').onclick = () => select((selected + s.owner.length - 1) % s.owner.length);
  $('next').onclick = () => select((selected + 1) % s.owner.length);
  $('replay').onclick = () => transaction(async () => {
    if (!last) return;
    const original = s,
      previous = selected,
      camera = {
        ...scene.view
      },
      wasFlat = scene.flat();
    replaying = true;
    try {
      s = copy(last.before);
      selected = last.cmd.i;
      render();
      await animations.order(s.side, last.cmd, null, true);
    } finally {
      s = original;
      selected = previous;
      replaying = false;
      Object.assign(scene.view, camera);
      if (wasFlat && !scene.flat()) scene.toggleFlat(true);
    }
  });
  $('speed').onclick = () => {
    speed = speed === 1 ? 2 : 1;
    $('speed').textContent = speed + '×';
  };
  $('expand').hidden = !document.fullscreenEnabled;
  $('expand').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (error) {
      console.warn(error.message);
      $('expand').hidden = true;
    }
  };
  $('help').onclick = () => {
    const list = $('manual');
    const info = $('onlineGuide');
    if (info) info.remove();
    if (onlineMode || !$('onlinePanel').hidden) {
      const item = document.createElement('li');
      item.id = 'onlineGuide';
      item.textContent = t(
        'En online juegas contra la IA. Cada orden se guarda al confirmarla el servidor. Puedes salir al menú y continuar la partida. Terminar turno descarta las órdenes pendientes. Solo puntúan las victorias. Antes de empezar puedes elegir un sector de Unicron y una misión. Abre el objetivo durante la partida para ver sus requisitos. La influencia se suma al sector cuando ganas y el rango depende de tus puntos. Borrar, sustituir o rendirse cierra la partida sin sumar puntos.',
        'Online games are against AI. The server saves each confirmed order. Exit to the menu to resume later. Ending a turn discards unused orders. Only wins earn points. Pick a sector on Unicron and an optional mission before deployment. Open your objective during play to review the conditions. A win contributes influence to your sector. Points determine rank. Deleting, replacing or surrendering ends the game without awarding points.');
      list.prepend(item);
    }
    $('guide').showModal();
  };
  $('mix').onclick = () => $('mixPanel').showModal();
  $('lang').onclick = () => {
    SFX.silenceVoice();
    es = !es;
    language();
  };
  $('sound').onclick = () => {
    SFX.toggle();
    render();
  };
  document.addEventListener('pointerdown', SFX.unlock, true);
  document.addEventListener('keydown', e => {
    SFX.unlock();
    if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !locked()) {
      cancel();
      radar.toggle(false);
      render();
    }
  });
  readSave();
  layout();
  language();
  scene.init().then(() => {
    ready = true;
    render();
    scene.draw();
  }).catch(error => {
    console.error(error);
    $('load').textContent = t('No se pudo cargar el modelo. Extrae el ZIP completo.', 'Model error. Extract the complete ZIP.');
  });
})();
