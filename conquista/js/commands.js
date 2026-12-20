// Plan de superficie. Durante la edición no se cambia ninguna guarnición.

function commandDesk({
  get,
  submit,
  t,
  refresh,
  pins,
  stop
}) {
  const $ = id => document.getElementById(id);
  const city = i => War.cities[i].name;
  let source = null;
  let target = null;
  let jump = false;
  let active = false;
  let support = false;
  const amounts = new Map();

  function close() {
    active = false;
    source = target = null;
    jump = false;
    support = false;
    amounts.clear();
    $('assault').hidden = true;
    $('groundPanel').classList.remove('arming');
    $('play').classList.remove('preparing');
    for (const pin of pins) pin.classList.remove('origin', 'targetable', 'chosen');
  }

  function begin(i, air = false) {
    close();
    stop();
    active = true;
    jump = air;
    if (get().owner[i] === get().side) source = i;
    else target = i;
    render();
  }

  function available(s) {
    if (target === null) {
      return (jump ? War.cities.map(c => c.i) : War.cities[source].links).filter(k => s.owner[k] !== s.side && (!jump || s.units[k] <= 3));
    }
    return (jump ? War.cities.map(c => c.i) : War.allies(s, s.side, target)).filter(k => s.owner[k] === s.side && s.units[k] > 1);
  }

  function pick(k) {
    if (!active) return false;
    const s = get();
    if (!available(s).includes(k)) return true;
    if (target === null) {
      target = k;
      amounts.set(source, 1);
    } else if (amounts.has(k)) amounts.delete(k);
    else {
      if (jump) amounts.clear();
      amounts.set(k, 1);
    }
    render();
    return true;
  }

  function command() {
    return {
      type: jump ? 'jump' : amounts.size > 1 ? 'combo' : 'take',
      i: target,
      support,
      bases: Array.from(amounts.keys()),
      shares: Array.from(amounts.values())
    };
  }

  function button(text, action) {
    const button = document.createElement('button');
    button.textContent = text;
    button.onclick = action;
    return button;
  }

  // Mantener solo orígenes válidos al cambiar de medio de transporte.
  function chooseMode(mode) {
    jump = mode === 'ship';
    support = mode === 'combined';
    const allowed = available(get());
    let kept = false;
    for (const k of amounts.keys()) {
      if (!allowed.includes(k) || (jump && kept)) amounts.delete(k);
      else kept = true;
    }
    render();
  }

  function attackMode(s) {
    const p = s.side;
    const i = target ?? source;
    const modes = document.createElement('div');
    modes.className = 'attackMode';
    const hostile = target !== null && s.owner[target] === 3-p;
    const shot = hostile ? Orbital.support(s, p, target) : null;
    const live = Orbital.live(s, p);
    const name = Orbital.names[p];
    const canJump = Orbital.jumpReady(s, p, i);
    const isLocal = target === null || War.allies(s, p, target).some(k => s.units[k] > 1);
    const note = document.createElement('small');
    const reasons = {
      range: t('Acerca la nave con Maniobra.', 'Move the ship closer with Maneuver.'),
      offline: t('Nave inactiva.', 'Ship offline.'),
      power: t('Energía insuficiente.', 'Not enough energy.'),
      wait: t('Recarga hasta R', 'Recharging until R') + s.ships[p].cooldown[shot?.type],
      truce: t('Retirada protegida.', 'Protected retreat.'),
      weak: t('Solo queda un defensor.', 'One defender left.')
    };

    function option(id, label, caption, enabled, active) {
      const item = button(label, () => chooseMode(id));
      item.id = id + 'Mode';
      item.disabled = !enabled;
      item.setAttribute('aria-pressed', String(active));
      const info = document.createElement('span');
      info.textContent = caption;
      item.append(info);
      modes.append(item);
    }
    option('ground', t('Tierra', 'Ground'), !isLocal ? t('Sin bases','No bases') :
      t('Vecinas','Adjacent'), isLocal && !!s.left, !jump && !support);
    const constraint = !s.jump[p] ? t('Agotado','Spent') :
      target !== null && s.units[target] > 3 ? t('Máx. 3 def.', 'Max 3 def.') :
      live && s.ships[p].power < Orbital.limits.jump ? t('Sin energía', 'Low energy') :
      live ? t('3 energía', '3 energy') : t('1 orden', '1 order');
    option('ship', live ? name : t('Salto base','Base jump'), constraint, canJump, jump);
    if (shot) {
      modes.classList.add('three');
      option('combined', t('Con apoyo', 'Supported'), shot.energy + t(' energía',' energy'),
        isLocal && shot.ok && !!s.left, support);
    }
    if (jump) note.textContent = (live ? name + t(' transporta tropas de una base.', ' carries troops from one base.') :
      t('La nave está inactiva. El salto parte de tierra.', 'Ship offline. Launch from a base.')) +
      t(' Un uso por partida.', ' Once per match.');
    else if (shot && shot.ok) note.textContent = (support ? name : t('Con apoyo','With support')) +
      t('  ·  Defensa ', '  ·  Defense ') + Orbital.defence(s, target) + ' → ' + shot.remaining;
    else if (shot) note.textContent = t('Sin apoyo. ', 'No support. ') + reasons[shot.reason];
    else note.textContent = target === null ? t('Tierra usa rutas vecinas. El salto alcanza hasta 3 defensores.',
      'Ground forces use adjacent routes. Jump to sectors with up to 3 defenders.') :
      t('Las tropas llegan desde tus ciudades sin abrir fuego.', 'Your cities send troops without firing.');
    if (!isLocal && !jump) note.textContent = canJump ?
      t('Sin bases vecinas con tropas. Puedes elegir el salto.', 'No nearby units. You can choose a jump.') :
      t('Sin bases vecinas disponibles.', 'No adjacent bases available.');
    modes.append(note);
    return modes;
  }

  function allocation(k, sync) {
    return troopControl({
      id: 'slider' + k,
      name: city(k),
      troops: get().units[k],
      limit: get().units[k] - 1,
      value: amounts.get(k),
      t,
      onChange(n) {
        amounts.set(k, n);
        sync();
      }
    });
  }

  function render() {
    if (!active) return;
    const s = get(),
      box = $('assault'),
      choices = available(s);
    box.hidden = false;
    box.textContent = '';
    $('groundPanel').classList.add('arming');
    $('play').classList.add('preparing');
    const heading = document.createElement('div');
    heading.className = 'orderHeader';
    const title = document.createElement('strong');
    title.textContent = target === null ? city(source) : city(target);
    const kind = document.createElement('small');
    const carrier = Orbital.live(s, s.side);
    kind.textContent = jump ? (carrier ? t('Salto orbital', 'Orbital jump') : t('Salto desde base', 'Base jump')) :
      target === null ? t('Origen', 'Origin') : s.owner[target] === 0 ?
        t('Ocupación', 'Occupation') : t('Asalto', 'Assault');
    const cancel = button('×', () => { close(); refresh(); });
    cancel.className = 'stopPlan';
    cancel.title = t('Cancelar', 'Cancel');
    cancel.setAttribute('aria-label', cancel.title);
    heading.append(kind, title, cancel);

    const list = document.createElement('div');
    list.className = 'targets';
    const caption = document.createElement('div');
    caption.className = 'routeCaption';
    caption.textContent = target === null ? t('Elige el destino', 'Choose a destination') :
      jump ? t('Base de salida', 'Launch base') : t('Bases de salida', 'Launch bases');
    for (const k of choices) {
      const el = button(city(k), () => pick(k));
      const badge = document.createElement('b');
      badge.textContent = s.units[k];
      el.append(badge);
      el.dataset.t = s.owner[k];
      el.dataset.city = k;
      el.setAttribute('aria-pressed', String(amounts.has(k)));
      list.append(el);
    }
    box.append(heading);
    box.append(attackMode(s));
    if (choices.length && (target === null || choices.length > 1 || !amounts.size)) {
      box.append(caption, list);
    }
    pins.forEach((pin, i) => {
      pin.classList.toggle('origin', amounts.has(i) || target === null && i === source);
      pin.classList.toggle('targetable', choices.includes(i));
      pin.classList.toggle('chosen', target === i);
    });
    const report = document.createElement('p');
    const send = button('', () => submit(command()));
    send.className = 'action';
    const siege = button(t('Asediar · 2 bajas propias', 'Siege · lose 2 troops'), () => {
      submit({
        type: 'siege',
        i: target,
        from: Array.from(amounts.keys())[0]
      });
    });

    const forecast = document.createElement('div');
    forecast.className = 'clash';
    forecast.setAttribute('aria-live', 'polite');
    const columns = [t('Envío','Sent'), t('Defensa','Defense'), t('Llegan','Arrive')].map(text => {
      const cell = document.createElement('div');
      const value = document.createElement('b');
      cell.append(text, value);
      forecast.append(cell);
      return value;
    });
    const minimum = button('', () => {
      // Ajuste explícito. Nunca añade una base por su cuenta.
      let pending = War.plan(s, s.side, command()).defence + 1;
      const keys = Array.from(amounts.keys());
      keys.forEach((id, i) => {
        const keep = keys.length - i - 1;
        const n = Math.max(1, Math.min(s.units[id] - 1, pending - keep));
        amounts.set(id, n);
        pending -= n;
      });
      render();
    });
    minimum.className = 'minimum';
    const back = button(t('Cancelar orden', 'Cancel order'), cancel.onclick);
    back.className = 'abortPlan';

    function sync() {
      const ready = target !== null && amounts.size > 0;
      forecast.hidden = send.hidden = siege.hidden = minimum.hidden = !ready;
      report.hidden = false;
      if (!ready) {
        report.textContent = !choices.length ? t('No hay rutas disponibles.', 'No routes available.') :
          target === null ? t('Elige una ciudad en la lista o en el mapa.', 'Choose a city here or on the map.') :
          jump ? t('Elige una base para el salto.', 'Choose one base for the jump.') :
          t('Marca una o varias bases para coordinar el ataque.', 'Select one or more bases to coordinate the attack.');
        return;
      }

      const a = War.plan(s, s.side, command());
      const combined = amounts.size > 1;
      const action = jump ? (a.carrier ? t('Enviar ', 'Send ') + Orbital.names[s.side] :
        t('Saltar desde base', 'Base jump')) :
        !s.owner[target] ? t('Ocupar', 'Occupy') :
        combined ? t('Ataque combinado', 'Combined attack') : t('Atacar', 'Attack');
      const cost = a.carrier ? t('3 energía', '3 energy') : combined ? t('2 órdenes', '2 orders') : t('1 orden', '1 order');
      send.textContent = action + '   ·   ' + cost +
        (a.fire ? ' + ' + a.fire.energy + t(' energía', ' energy') : '');
      send.disabled = !a.ok;
      siege.hidden = support || jump || combined || !War.plan(s, s.side, {
        type: 'siege', i: target, from: a.from
      }).ok;
      if (!siege.hidden) {
        const siegePlan = War.plan(s,s.side,{type:'siege',i:target,from:a.from});
        siege.textContent = t('Asediar', 'Siege') + '  ·  −' + siegePlan.spent +
          t(' propias / −',' friendly / −') + siegePlan.losses + t(' rivales',' enemy');
      }
      columns[0].textContent = a.total;
      columns[1].textContent = a.defence;
      columns[2].textContent = Math.max(0, a.left);
      forecast.classList.toggle('blocked', !a.ok);
      const capacity = a.bases.reduce((sum,k) => sum + s.units[k] - 1, 0);
      const needed = Math.max(a.defence + 1, amounts.size);
      minimum.hidden = capacity < needed || needed === a.total || a.reason === 'orders';
      minimum.textContent = t('Asignar el mínimo', 'Assign minimum') + '  ·  ' + needed;
      const unavailable = {
        orders: t('No quedan suficientes órdenes terrestres.', 'Not enough ground orders.'),
        capacity: t('El destino admite hasta 15 tropas.', 'The destination holds up to 15 units.'),
        power: t('Energía insuficiente.', 'Not enough energy.'),
        offline: t('La nave está inactiva.', 'Ship offline.')
      };
      report.hidden = a.ok;
      report.textContent = unavailable[a.reason] || (a.ok ? '' :
        t('Tropas que faltan para entrar', 'Additional units needed') + '  ·  ' + (1 - a.left));
    }
    for (const k of amounts.keys()) box.append(allocation(k, sync));
    sync();
    box.append(forecast, report, minimum, send, siege, back);
    refresh();
  }
  return {
    close,
    begin,
    pick,
    render,
    active: () => active,
    target: () => target
  };
}
