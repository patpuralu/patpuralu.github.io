function createScene({
  get,
  markers,
  radar,
  t,
  shipClick,
  isLocked
}) {
  const $ = id => document.getElementById(id);
  const stage = $('stage');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const home = {
    yaw: -1.02,
    pitch: .1,
    zoom: .90
  };
  const view = {
    ...home
  };
  let flat = false,
    low = false,
    paint,
    software,
    drag,
    preview;
  let points = [],
    dirty = true,
    latest = 0,
    flight = null,
    ready = false,
    spin = false;
  let cache = '',
    running = true,
    oldWheel = 0;
  const shipMarks = [$('ark'), $('nemesis')];
  let selected = 0;
  const patrol = PatrolFire.clock();
  const cinema = $('cinema');
  const operations = $('ops');
  const scope = $('radar');
  let tracers = null;
  let lastTrace = 0;

  function patrolFrame(s, now) {
    const quiet = !flat && !reduced.matches && !Ships.state.animation && !isLocked() &&
      !preview && !drag && !flight && !document.hidden && cinema.hidden && scope.hidden;
    return patrol.sample(s, now, quiet && !!s.side && !document.querySelector('dialog[open]'));
  }

  function setMode(lite) {
    low = lite;
    $('shipCanvas').hidden = flat || !low;
    $('planet').hidden = low || flat;
    $('lite').hidden = !low || flat;
    $('quality').value = Graphics.mode;
    document.documentElement.dataset.graphics = Graphics.mode;
    cache = '';
    stage.classList.toggle('map', flat);
    dirty = true;
    labels();
  }

  function labels() {
    $('quality').title = t('Gráficos','Graphics') + (low ? ' · CPU' : ' · WebGL 2');
    $('quality').setAttribute('aria-label', $('quality').title);
    $('spin').hidden = $('center').hidden = $('quality').hidden = flat;
    $('speed').title = t('Velocidad de animación','Animation speed');
    $('speed').setAttribute('aria-label',$('speed').title);
    $('spin').setAttribute('aria-pressed', String(spin));
    $('spin').title = t('Giro automático', 'Auto rotation');
    $('toggle').textContent = flat ? t('Planeta 3D', '3D globe') : t('Mapa 2D', '2D map');
    $('tag').textContent = flat ? t('RED TERRESTRE', 'SURFACE GRID') : t('ÓRBITA / CYBERTRON', 'ORBIT / CYBERTRON');
    $('hint').textContent = flat ? t('Las filas se conectan por los extremos', 'Each row wraps around') : t('Arrastra para girar · Toca para seleccionar', 'Drag to rotate · Tap to select');
  }

  async function lite() {
    if (!software) {
      software = await LitePlanet();
      ShipModels.softwareTextures();
      window.cybertronSkin = null;
    }
    setMode(true);
  }

  async function configureGraphics() {
    const selector = $('quality');
    selector.disabled = true;
    try {
      if (Graphics.mode === 'lite') return await lite();
      if (!paint) {
        if (!globeSource) globeSource = loadGlobe();
        if (!await globeSource) return await lite();
        paint = await Planet();
      }
      setMode(false);
    } catch (error) {
      console.info('Rendering in software:',error.message);
      await lite();
    } finally {
      window.cybertronModel = null;
      selector.disabled = false;
    }
  }

  async function init() {
    await ShipModels.load();
    await configureGraphics();
    $('planet').addEventListener('webglcontextlost', async e => {
      e.preventDefault();
      paint = null;
      globeSource = null;
      await lite();
    });

    // Las mallas ya residen en la GPU o en el rasterizador local.
    window.cybertronModel = null;
    $('load').hidden = true;
    ready = true;
    Ships.state.freeze = reduced.matches;
    const updateMotion = () => {
      Ships.state.freeze = reduced.matches;
      patrol.reset();
      dirty = true;
    };
    if (reduced.addEventListener) reduced.addEventListener('change', updateMotion);
    else reduced.addListener?.(updateMotion);
    requestAnimationFrame(loop);
  }

  function stop() {
    spin = false;
    drag = null;
    if (flight) {
      flight.resolve();
      flight = null;
    }
    labels();
  }

  function fly(target, ms = 530) {
    stop();
    if (flat || reduced.matches || ms === 0) {
      Object.assign(view, target);
      dirty = true;
      return Promise.resolve();
    }
    const delta = target.yaw - view.yaw;
    return new Promise(resolve => {
      flight = {
        start: performance.now(),
        ms,
        from: {
          ...view
        },
        target,
        delta: Math.atan2(Math.sin(delta), Math.cos(delta)),
        resolve
      };
    });
  }

  function camera(now) {
    if (!flight) return;
    const {
      start,
      ms,
      from,
      target,
      delta
    } = flight;
    const u = V.ease((now - start) / ms);
    view.yaw = from.yaw + delta * u;
    view.pitch = from.pitch + (target.pitch - from.pitch) * u;
    view.zoom = from.zoom + (target.zoom - from.zoom) * u;
    if (u === 1) {
      Object.assign(view, target);
      flight.resolve();
      flight = null;
    }
    dirty = true;
  }

  function refresh(selectedCity = selected) {
    selected = selectedCity;
    dirty = true;
  }

  let lastRoute = '';
  function routes(w, h, s) {
    // La patrulla y los destellos no alteran las fronteras terrestres.
    const key = [w,h,flat,low,s.side,selected,view.yaw,view.pitch,view.zoom,...s.damage].join('/');
    if (lastRoute === key) return;
    lastRoute = key;
    points = War.cities.map(c => {
      if (flat) return {
        x: w * (c.x + .5) / 4,
        y: 25 + (h - 40) * (c.row + .5) / (s.owner.length / 4),
        show: true
      };
      const q = Geometry.project(c.xyz, view, w, h);
      q.show = q.depth > .29 && q.x > 18 && q.x < w - 18 && q.y > 21 && q.y < h - 20;
      return q;
    });
    const paths = [];
    for (const c of War.cities) for (const k of c.links) {
      const a = points[c.i],
        b = points[k];
      if (c.i >= k || !a.show || !b.show) continue;
      const on = s.side && (selected === k || selected === c.i);
      let d = 'M' + a.x + ',' + a.y;
      if (flat && Math.abs(a.x - b.x) > w / 2) {
        d += ' H' + (a.x > b.x ? w : 0) + ' M' + b.x + ',' + b.y + ' H' + (a.x > b.x ? 0 : w);
      } else if (flat) d += ' L' + b.x + ',' + b.y;
      else {
        const mid = Geometry.project(Geometry.arc(c.xyz, War.cities[k].xyz, .5, .018), view, w, h);
        d += ' Q' + (2 * mid.x - (a.x + b.x) / 2) + ',' + (2 * mid.y - (a.y + b.y) / 2) + ' ' + b.x + ',' + b.y;
      }
      paths.push('<path class="' + (on ? 'active' : '') + '" d="' + d + '"/>');
    }
    $('paths').innerHTML = paths.join('');
    Battle.scars(points, s.damage, flat, low, view);
    $('heading').textContent = flat ? s.owner.length + '' : String((Math.round(-view.yaw * 180 / Math.PI) % 360 + 360) % 360).padStart(3, '0') + '°';
    stage.style.setProperty('--diameter', .815 * view.zoom * Math.min(w, h) + 'px');
  }

  function draw(now = performance.now()) {
    if (!ready) return;
    const s = get(),
      w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    view.damage = s.damage;
    view.poses = Ships.poses(s, view, now);
    if (!flat) {
      if (low) {
        const moving = !!(flight || drag || spin || Ships.state.animation);
        const version = [w, h, view.yaw, view.pitch, view.zoom, moving, ...s.owner].join('/');
        if (version !== cache) software(view, s.owner, moving);
        cache = version;
        ShipLite.draw(view, view.poses);
      } else paint(view, s.owner, !!(flight || drag || spin || Ships.state.animation));
    }
    if (dirty || flight || drag || spin) routes(w, h, s);
    tracers = patrolFrame(s, now);
    lastTrace = now;
    const marks = OrbitalFX.draw(view, s, now, preview, flat, low, tracers);
    for (let i = 0; i < 2; i++) {
      const mark = marks.find(m => m.p === i + 1),
        pin = shipMarks[i];
      pin.hidden = !mark || !s.side || flat || isLocked() || mark.x < 38 || mark.x > w - 38 || mark.y < 30 || mark.y > h - 34;
      if (!pin.hidden) pin.style.transform = 'translate(' + mark.x + 'px,' + mark.y + 'px) translate(-50%,-50%)';
    }
    markers.place(points, selected, flat, w, h, view.zoom, marks);
    dirty = false;
  }

  function loop(now) {
    if (!running) return;
    if (!document.hidden && cinema.hidden && !operations?.open) {
      if (!scope.hidden && view.poses && !isLocked()) {
        patrol.reset();
        tracers=null;
        // El radar sustituye al globo. No se rasterizan mallas ocultas.
        if (now-latest>=80) {
          view.poses=Ships.poses(get(),view,now);
          latest=now;
        }
        radar.draw(now,view.poses,preview,selected);
        requestAnimationFrame(loop);
        return;
      }
      camera(now);
      const moving = spin || flight || drag || Ships.state.animation;
      const preset = Graphics.preset;
      const interval = moving ? Math.max(low ? 40 : 0,preset.action) : Math.max(low ? 77 : 0,preset.idle);
      if (dirty && !moving || now - latest >= interval) {
        if (spin) view.yaw += Math.min(now - latest, 100) * .00014;
        latest = now;
        if (dirty || moving || (!flat && !reduced.matches)) draw(now);
        else if (flat && !$('radar').hidden) view.poses = Ships.poses(get(),view,now);
      }

      // Entre fotogramas del planeta basta actualizar la capa transparente.
      if (tracers && view.poses && now-lastTrace > (low ? 38 : 25)) {
        const s=get();
        tracers=patrolFrame(s,now);
        lastTrace=now;
        if (!Ships.state.animation) OrbitalFX.draw(view,s,now,preview,flat,low,tracers);
      }
      // El barrido puede avanzar sin volver a proyectar el planeta o las mallas.
      if (view.poses && !$('radar').hidden) {
        const path = Ships.state.animation?.kind === 'orbit' ? Ships.state.animation : preview;
        radar.draw(now, view.poses, path, selected);
      }
    } else {
      patrol.reset();
      tracers=null;
    }
    requestAnimationFrame(loop);
  }

  function toggleFlat(value) {
    stop();
    flat = value;
    setMode(low);
  }
  $('toggle').onclick = () => {
    if (!isLocked()) toggleFlat(!flat);
  };
  $('quality').onchange = async () => {
    if (isLocked()) {
      $('quality').value=Graphics.mode;
      return;
    }
    Graphics.select($('quality').value);
    await configureGraphics();
  };
  $('center').onclick = () => {
    if (!isLocked()) fly(home);
  };
  $('spin').onclick = () => {
    if (isLocked()) return;
    if (spin) stop();
    else {
      stop();
      spin = true;
      labels();
    }
  };
  shipMarks.forEach((pin, k) => pin.onclick = () => shipClick(k + 1));
  const fingers = new Map();
  let pinch = null;
  const span = () => {
    const [a, b] = Array.from(fingers.values());
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  };
  const zoomTo = n => {
    view.zoom = Math.min(1.69, Math.max(.63, n));
    dirty = true;
  };
  stage.addEventListener('pointerdown', e => {
    if (flat || isLocked() || e.target.closest('button, #radar') || e.button !== 0) return;
    stop();
    stage.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY
    });
    if (fingers.size === 2) {
      pinch = {
        width: span(),
        zoom: view.zoom
      };
      return;
    }
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      ...view
    };
  });
  stage.addEventListener('pointermove', e => {
    if (isLocked() || !fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY
    });
    if (pinch && fingers.size === 2) {
      zoomTo(pinch.zoom * span() / pinch.width);
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const rate = 3.65 / Math.min(stage.clientWidth, stage.clientHeight);
    view.yaw = drag.yaw + (e.clientX - drag.x) * rate;
    view.pitch = Math.max(-1.5, Math.min(1.5, drag.pitch + (e.clientY - drag.y) * rate));
    dirty = true;
  });
  stage.addEventListener('lostpointercapture', e => {
    if (!fingers.delete(e.pointerId)) return;
    pinch = drag = null;
    dirty = true;
  });
  stage.addEventListener('wheel', e => {
    if (flat || isLocked() || e.ctrlKey || !$('radar').hidden) return;
    e.preventDefault();
    stop();
    zoomTo(view.zoom * Math.exp(-e.deltaY * .001));
    dirty = true;
    clearTimeout(oldWheel);
    oldWheel = setTimeout(() => {
      dirty = true;
    }, 110);
  }, {
    passive: false
  });
  if (window.ResizeObserver) new ResizeObserver(() => refresh()).observe(stage);
  else window.addEventListener('resize', () => refresh());
  window.addEventListener('pagehide', e => {
    if (!e.persisted) {
      running = false;
      paint?.dispose();
    }
  });
  return {
    closeup(pose, w, h, focal) {
      if (low || !paint) return ShipLite.draw(null, [pose], {w, h, focal});
      return paint.closeup(pose, w, h, focal);
    },
    toggleFlat,
    init,
    stop,
    refresh,
    fly,
    draw,
    labels,
    view,
    home,
    point: i => points[i],
    points: () => points,
    flat: () => flat,
    low: () => low,
    preview: path => {
      preview = path;
      dirty = true;
    },
    globe: () => {
      if (flat) toggleFlat(false);
    },
    focus: i => fly(V.aim(War.cities[i].xyz, 1.06))
  };
}
