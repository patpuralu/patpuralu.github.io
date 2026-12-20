function createDeck({
  get,
  t,
  select,
  tracking,
  onJump,
  preview,
  submit,
  locate
}) {
  const box = document.getElementById('spacePanel');
  const reasons = {
    truce: ['Retirada protegida', 'Safe retreat'],
    offline: ['Nave inhabilitada', 'Ship disabled'],
    moved: ['Movimiento agotado', 'Move spent'],
    here: ['Ya está aquí', 'Already here'],
    range: ['Fuera de alcance', 'Out of range'],
    wait: ['Recargando', 'Recharging'],
    power: ['Falta energía', 'Low energy'],
    unsafe: ['Aléjate del rival', 'Move away from enemy'],
    intact: ['Sin daños', 'Undamaged'],
    noContact: ['Sin contacto', 'No contact'],
    ally: ['Solo aliados', 'Allies only'],
    full: ['Sin capacidad', 'No capacity'],
    guarded: ['Protección activa', 'Already protected'],
    hostile: ['Solo enemigos', 'Enemies only'],
    weak: ['Defensa mínima', 'Minimal defense']
  };
  const hints = {
    orbit: ['Un movimiento gratuito por ronda.', 'One free move per round.'],
    shield: ['+2 defensa durante dos rondas.', '+2 defense for two rounds.'],
    cover: ['+2 en el sector y aliados cercanos durante la ronda.', '+2 for this sector and nearby allies this round.'],
    precision: ['Quita hasta 2 defensores.', 'Remove up to 2 defenders.'],
    heavy: ['Quita hasta 4 defensores.', 'Remove up to 4 defenders.'],
    salvo: ['Hasta 2 bajas aquí y en frentes vecinos en alcance.', 'Up to 2 losses here and on nearby fronts in range.'],
    intercept: ['Impacta la nave rival si hay contacto.', 'Hit the rival ship in range.'],
    deploy: ['Envía hasta 3 tropas de la reserva.', 'Land up to 3 reserve units.'],
    repair: ['Recupera 20 de casco y sistemas y 10 de escudo.', 'Restore 20 hull and systems and 10 shield.']
  };
  let chosen = null;

  function reset() {
    chosen = null;
    preview(null);
  }

  // Elegir otra ciudad actualiza el arco sin salir del modo Maniobra.
  function plot(i) {
    const s = get();
    const p = s.side;
    const legal = War.plan(s, p, {type: 'orbit', i}).ok;
    preview(legal ? {start: s.ships[p].pos, end: War.cities[i].xyz} : null);
  }

  function navigation(s, p, i, locked) {
    const box = document.createElement('section');
    box.className = 'navOptions';
    const title = document.createElement('strong');
    title.textContent = t('Elige el sector', 'Choose sector');
    const cancel = document.createElement('button');
    cancel.textContent = t('Cancelar', 'Cancel');
    cancel.onclick = () => { reset(); render(i, locked); };
    const grid = document.createElement('div');
    grid.className = 'navGrid';
    for (const city of War.cities) {
      const k = city.i;
      const check = War.plan(s, p, {type: 'orbit', i: k});
      const b = document.createElement('button');
      b.dataset.t = s.owner[k];
      b.dataset.sector = k;
      b.disabled = locked || !check.ok;
      b.setAttribute('aria-pressed', String(k === i));
      b.textContent = city.name;
      const status = document.createElement('small');
      const contact = Orbital.contactAt(s, p, k);
      status.textContent = !check.ok ? t(...(reasons[check.reason] || reasons.range)) :
        contact ? (s.skirmish === s.round ? t('Contacto', 'Contact') : t('Duelo', 'Duel')) : s.owner[k] === 0 ? 'Neutral' :
        s.owner[k] === p ? t('Aliado','Ally') : t('Enemigo','Enemy');
      if (check.ok && contact) status.className = 'danger';
      b.append(status);
      b.onclick = () => select(k, false);
      grid.append(b);
    }
    const note = document.createElement('p');
    const valid = War.plan(s, p, {type: 'orbit', i}).ok;
    const risk = Orbital.contactAt(s, p, i);
    const rival = Orbital.names[3 - p] + ' · ' + War.cities[Orbital.sector(s, 3 - p)].name;
    const warning = s.skirmish === s.round
      ? t('Duelo ya resuelto', 'Duel already resolved')
      : t('Duelo al llegar', 'Duel on arrival');
    note.textContent = valid ?
      (risk ? warning + ' · ' + rival : t('Sin contacto', 'Clear')) +
      t('  ·  Cobertura de ', '  ·  Coverage over ') +
      War.cities.filter(c => V.angle(c.xyz, War.cities[i].xyz) <= Sectors.reach(s,p)).length + t(' sectores', ' sectors') :
      t('Toca una ciudad en el mapa o en la lista.', 'Select a city on the map or in this list.');
    if (valid && risk) note.className = 'danger';
    const go = document.createElement('button');
    go.className = 'action';
    go.disabled = !valid || locked;
    go.textContent = valid ? t('Mover a ', 'Move to ') + War.cities[i].name : t('Elige destino', 'Choose destination');
    go.onclick = () => submit({type:'orbit', i});
    box.append(title, cancel, note, go, grid);
    // El panel se reconstruye al cambiar el destino. Conserva el desplazamiento del jugador.
    const cursor = grid.querySelector('[aria-pressed=true]');
    requestAnimationFrame(() => {
      if (!cursor || !cursor.isConnected) return;
      grid.scrollTop = cursor.offsetTop - (grid.clientHeight - cursor.offsetHeight) / 2;
    });
    return box;
  }

  function render(i, locked) {
    const s = get(),
      p = s.side,
      ship = s.ships[p];
    box.textContent = '';
    if (ship.recovery) {
      chosen = null;
      const {sector, started} = ship.recovery;
      const ready = War.plan(s,p,{type:'rebuild',i:sector}).ok;
      const base = War.cities[sector].name;
      const panel = document.createElement('section');
      panel.className = 'rescuePanel';
      panel.dataset.step = started ? 3 : ready ? 2 : 1;
      const phase = started ? t('Defiende','Hold') : ready ? t('Sector aliado','Friendly sector') : t('Captura','Capture');
      const detail = started ? t('Conserva el sector hasta tu próximo turno. Si cae, tendrás que reiniciar la reparación.',
        'Hold the sector until your next turn. Losing it resets the repair.') :
        ready ? t('Activa el taller y protege la ciudad durante un turno rival. No consume órdenes ni energía.',
          'Start the repair and defend the city for one enemy turn. No order or energy cost.') :
          t('Vuelve a Tierra y toma esta ciudad para activar el taller. La nave seguirá inactiva mientras esté fuera de tu control.',
            'Return to Ground and take this city to unlock repairs. The ship stays offline until you regain control.');
      panel.innerHTML = '<div class="rescueIcon" aria-hidden="true"><i></i></div>' +
        '<small>' + Orbital.names[p] + t(' · Señal de socorro',' · Distress signal') + '</small>' +
        '<h3>'+phase+' · '+base+'</h3><p>'+detail+'</p>' +
        '<ol><li>'+t('Control','Control')+'</li><li>'+t('Reparación','Repair')+'</li><li>'+t('Defensa','Defense')+'</li></ol>' +
        '<button type="button" class="action" data-skill="rebuild"></button>' +
        '<div class="returnStats">'+t('Al volver','On return')+'<b>'+t('Casco 50 %','Hull 50%')+'</b><b>'+t('Escudo 10 %','Shield 10%')+'</b></div>';
      const button = panel.querySelector('button');
      button.disabled = locked || !ready;
      button.textContent = started ? t('Reparación en curso','Repair in progress') : t('Reparar','Repair');
      button.onclick = () => submit({type:'rebuild', i:sector});
      box.append(panel);
      return;
    }
    if (tracking() === 3 - p) {
      const other = s.ships[3 - p],
        report = document.createElement('p');
      report.className = 'contactReadout';
      report.textContent = Orbital.names[3 - p] + ' · ' + War.cities[Orbital.sector(s, 3 - p)].name + '  ·  ' + t('Motores ', 'Engines ') + other.engines + '  ·  ' + t('Armas ', 'Weapons ') + other.weapons + (Orbital.live(s, 3 - p) ? '' : t('  ·  Inactiva', '  ·  Offline'));
      box.append(report);
    }
    if (chosen === 'orbit') {
      box.append(navigation(s, p, i, locked));
      return;
    }
    const status = document.createElement('div');
    status.className = 'systems';
    for (const [label, key, limit] of [[t('Casco', 'Hull'), 'hull', 100], [t('Escudo', 'Shield'), 'shield', Orbital.limits.shield], [t('Motores', 'Engines'), 'engines', 100], [t('Armas', 'Weapons'), 'weapons', 100]]) {
      const stat = document.createElement('div');
      stat.innerHTML = '<span>' + label + ' ' + ship[key] + (key==='shield'?'/30':'%') + '</span><meter min="0" max="' + limit + '" value="' + ship[key] + '"></meter>';
      status.append(stat);
    }
    const location = document.createElement('button');
    location.className = 'locator';
    const sector = War.cities[Orbital.sector(s, p)].name;
    location.title = Orbital.names[p] + ' · ' + sector;
    location.textContent = '⌖ ' + sector;
    location.onclick = () => locate(p);
    location.disabled = locked;
    const power = document.createElement('p');
    power.textContent = t('Energía ', 'Energy ') + ship.power + '/' + Orbital.limits.energy + '  ·  ' + t('Reserva ', 'Reserve ') + ship.reserve + '/6' + (Orbital.live(s, p) ? '' : t(' · Inactiva hasta R', ' · Offline until R') + (ship.offline + 1));
    const actions = document.createElement('div');
    actions.className = 'spaceActions';
    const sectors = document.createElement('select');
    sectors.className = 'sectors';
    sectors.setAttribute('aria-label', t('Destino orbital', 'Orbital destination'));
    sectors.disabled = locked;
    for (const city of War.cities) {
      const side = s.owner[city.i];
      const label = side === 1 ? 'Autobots' : side === 2 ? 'Decepticons' : 'Neutral';
      const text = (Orbital.covers(s, p, city.i) ? '◎ ' : '') + city.name + ' · ' + s.units[city.i] + ' ' + label[0];
      sectors.add(new Option(text, city.i));
    }
    sectors.value = String(i);
    sectors.onchange = () => select(Number(sectors.value), true);
    const row = document.createElement('div');
    row.className = 'navRow';
    row.append(location, sectors);
    const cells = document.createElement('div');
    cells.className = 'chargeCells';
    cells.setAttribute('aria-hidden', 'true');
    const debit = chosen && Orbital.specs[chosen] ? Orbital.specs[chosen][0] : 0;
    for (let n = 1; n <= Orbital.limits.energy; n++) {
      const cell = document.createElement('i');
      cell.className = n > ship.power ? '' : n > ship.power - debit ? 'debit' : 'active';
      cells.append(cell);
    }
    box.append(row, status, power, cells, actions);
    const info = document.createElement('p');
    info.textContent = t('Marca un destino y selecciona una maniobra.', 'Pick a destination and select a maneuver.');
    const confirm = document.createElement('button');
    confirm.className = 'action';
    confirm.hidden = true;
    for (const type of ['orbit', ...Orbital.sets[p]]) {
      const check = War.plan(s, p, {
        type,
        i
      });
      const b = document.createElement('button');
      const sub = document.createElement('small');
      b.textContent = Briefing.verb(type, t);
      b.dataset.skill = type;
      const canChoose = type === 'orbit' && War.cities.some(c => War.plan(s, p, {type, i:c.i}).ok);
      b.disabled = locked || !(canChoose || check.ok);
      if (canChoose || check.ok) {
        sub.textContent = type === 'orbit' ? t('Libre', 'Free') : Orbital.specs[type][0] + t(' energía', ' energy') + ' · ' + Orbital.specs[type][1] + ' R';
      } else {
        sub.textContent = t(...(reasons[check.reason] || reasons.wait));
        if (check.reason === 'wait') sub.textContent += ' · R' + ship.cooldown[type];
      }
      b.append(sub);
      b.setAttribute('aria-pressed', String(chosen === type));
      b.onclick = () => {
        chosen = chosen === type ? null : type;
        if (chosen === 'orbit') plot(i);
        else preview(null);
        render(i, locked);
      };
      actions.append(b);
      if (chosen === type && check.ok) {
        info.textContent = t(...hints[type]);
        confirm.hidden = false;
        confirm.disabled = locked;
        const to = type === 'intercept' ? Orbital.names[3 - p] : type === 'repair' ? Orbital.names[p] : War.cities[i].name;
        confirm.textContent = t('Confirmar', 'Confirm') + ' → ' + to + (type === 'orbit' ? '' : ' · ' + Orbital.specs[type][0] + t(' energía', ' energy'));
        confirm.onclick = () => submit({
          type,
          i
        });
      }
    }
    const rescue = document.createElement('button');
    rescue.className = 'rescue';
    const haven = Orbital.haven(s,p);
    rescue.disabled = locked || haven === null;
    rescue.textContent = ship.escaped ? t('Salto de emergencia usado','Emergency jump spent') :
      haven === null ? t('Emergencia · casco ≤ 45 %','Emergency · hull ≤ 45%') :
      t('Salto de emergencia','Emergency jump') + ' → ' + War.cities[haven].name;
    if (Orbital.disengaged(s,p)) {
      rescue.textContent = ship.relaunched === s.round ? t('Recién reparada · tregua esta ronda','Repaired · truce this round') : t('Retirada protegida hasta R','Protected retreat through R') + ship.protectedUntil;
    }
    rescue.onclick = () => {
      chosen = chosen === 'escape' ? null : 'escape';
      preview(chosen ? {start:ship.pos, end:War.cities[haven].xyz} : null);
      render(i,locked);
    };
    if (chosen === 'escape' && haven !== null) {
      info.textContent = t('Un solo uso. Bloquea la persecución y tus bombardeos hasta terminar la siguiente ronda.',
        'Single use. Blocks pursuit and your bombardments through the next round.');
      confirm.hidden = false;
      confirm.disabled = locked;
      confirm.textContent = t('Saltar a ', 'Jump to ') + War.cities[haven].name;
      confirm.onclick = () => submit({type:'escape',i:haven});
    }
    const jump = document.createElement('button');
    jump.className = 'deckJump';
    jump.hidden = !!chosen || !Orbital.live(s, p);
    jump.disabled = locked || !Orbital.jumpReady(s, p, i);
    jump.textContent = !s.jump[p] ? t('Salto agotado', 'Jump spent') :
      t('Salto orbital · 3 energía', 'Orbital jump · 3 energy');
    jump.onclick = onJump;
    box.append(jump, rescue, info, confirm);
  }
  return {
    render,
    routing: () => chosen === 'orbit',
    plot,
    reset
  };
}
