// Planificador de rutas. La única operación que gasta una orden es la confirmación.

function createOrders({
  getState,
  submit,
  t,
  title,
  pins,
  refresh,
  focusRoute,
  stopOrbit
}) {
  const $ = id => document.getElementById(id);
  let mode = null;
  let destination = null;
  let amount = 1;

  function route() {
    if (!mode) return null;
    const {
      s,
      i
    } = getState();
    const retreat = mode === 'retreat';
    const options = War.allies(s, s.side, i).filter(k => {
      const room = Cities.capacity - s.units[k];
      return retreat ? room >= s.units[i] : s.units[i] > 1 && room > 0;
    });
    if (!options.includes(destination)) destination = options.length === 1 ? options[0] : null;
    const limit = destination === null ? 0 : Math.min(s.units[i] - 1, Cities.capacity - s.units[destination]);
    amount = retreat ? s.units[i] : Math.max(1, Math.min(amount, limit));
    return {
      from: i,
      to: destination,
      options,
      amount,
      retreat,
      limit
    };
  }

  function close() {
    mode = null;
    destination = null;
    document.body.classList.remove('routing');
    $('stage').classList.remove('planning');
    $('play').classList.remove('planning');
    $('transfer').hidden = true;
    const {
      s,
      i
    } = getState();
    $('action').hidden = s.owner[i] !== s.side;
    for (const id of ['move', 'retreat']) $(id).setAttribute('aria-pressed', 'false');
    for (const pin of pins) {
      pin.classList.remove('from', 'to', 'available');
      pin.removeAttribute('data-change');
    }
  }

  function pick(k) {
    if (!mode) return false;
    const {
      options,
      from
    } = route();
    if (k === from) {
      close();
      refresh();
    } else if (options.includes(k)) {
      destination = k;
      SFX.play('pick');
      preview();
      focusRoute(from, k);
    } else {
      $('transferTitle').textContent = t('Elige una base iluminada', 'Choose a highlighted base');
    }
    return true;
  }

  function button(text, selected, action) {
    const node = document.createElement('button');
    node.textContent = text;
    node.setAttribute('aria-pressed', String(selected));
    node.onclick = action;
    return node;
  }

  function preview() {
    const {
      s
    } = getState();
    const r = route();
    if (!r) return;
    const {
      from,
      to,
      options,
      retreat,
      limit
    } = r;
    document.body.classList.add('routing');
    $('stage').classList.add('planning');
    $('play').classList.add('planning');
    $('transfer').hidden = false;
    $('action').hidden = true;
    $('transferTitle').textContent = title(from) + '  →  ' + (to === null ? t('Destino', 'Target') : title(to));
    $('destinations').textContent = '';
    $('quantities').textContent = '';
    for (const id of ['move', 'retreat']) $(id).setAttribute('aria-pressed', String(mode === id));
    for (const k of options) {
      const node = button(title(k) + ' · ' + s.units[k], k === to, () => pick(k));
      $('destinations').append(node);
    }
    $('send').hidden = to === null;
    $('quantities').hidden = retreat || to === null;

    function totals() {
      pins.forEach((pin, k) => {
        pin.classList.toggle('available', options.includes(k));
        pin.classList.toggle('from', k === from);
        pin.classList.toggle('to', k === to);
        if (to !== null && (k === from || k === to)) {
          pin.dataset.change = (k === from ? '−' : '+') + amount;
        } else pin.removeAttribute('data-change');
      });
      if (to === null) {
        $('forecast').textContent = t('Elige una base aliada en el mapa o en la lista.', 'Select an allied base here or on the map.');
      } else {
        const left = retreat ? t('neutral', 'neutral') : s.units[from] - amount;
        $('forecast').textContent = title(from) + '  ' + s.units[from] + ' → ' + left +
          '   ·   ' + title(to) + '  ' + s.units[to] + ' → ' + (s.units[to] + amount);
        $('send').textContent = retreat ? t('Evacuar y abandonar ', 'Evacuate and abandon ') + title(from) :
          t('Enviar ', 'Send ') + amount + t(' a ', ' to ') + title(to) + t(' · 1 orden', ' · 1 order');
      }
      refresh();
    }
    if (!retreat && to !== null) {
      $('quantities').append(troopControl({
        id: 'transferCount', name: title(from), value: amount, limit, troops: s.units[from], t,
        onChange(n) { amount = n; totals(); }
      }));
    }
    totals();
  }

  function open(type, to = null) {
    if (mode === type && to === null) {
      close();
      refresh();
      return;
    }
    mode = type;
    destination = to;
    amount = 1;
    const r = route();
    if (!r.options.length) {
      close();
      refresh();
      return;
    }
    stopOrbit();
    SFX.play('pick');
    preview();
    if (matchMedia('(max-width:780px)').matches) {
      document.querySelector('.field').scrollIntoView({
        block: 'nearest'
      });
    }
    if (r.to !== null) focusRoute(r.from, r.to);
  }

  // Atajo: arrastrar entre bases aliadas nunca implica una retirada.
  function connect(from, to) {
    const {
      s
    } = getState();
    if (!s.left || !War.transfer(s, s.side, from, to, 1).ok) return false;
    open('move', to);
    return true;
  }

  function update(s, i, locked) {
    const p = s.side;
    const own = s.owner[i] === p;
    const neighbors = War.allies(s, p, i);
    $('supply').hidden = !own;
    $('move').disabled = locked || !s.left || s.units[i] < 2 || !neighbors.some(k => s.units[k] < Cities.capacity);
    $('retreat').disabled = locked || !s.left || !neighbors.some(k => s.units[k] + s.units[i] <= Cities.capacity);
    $('damage').hidden = !s.damage[i];
    $('damage').textContent = t('DAÑO · ', 'DAMAGE · ') + s.damage[i];
    if (locked || !own) close();
    else if (mode) preview();
  }
  $('move').onclick = () => open('move');
  $('retreat').onclick = () => open('retreat');
  $('cancel').onclick = () => {
    close();
    refresh();
  };
  $('send').onclick = () => {
    const r = route();
    if (!r || r.to === null) return;
    const {
      s
    } = getState();
    const cmd = War.transfer(s, s.side, r.from, r.to, r.amount, r.retreat);
    if (!cmd.ok) return;
    close();
    submit(cmd);
  };
  return {
    close,
    update,
    pick,
    connect,
    route
  };
}
