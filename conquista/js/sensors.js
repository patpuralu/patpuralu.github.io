// Al soltar sobre otro marcador se abre el selector de cantidad. Nunca se gasta una orden al arrastrar.

function addRouteGestures({
  pins,
  getState,
  canDrag,
  stop,
  connect
}) {
  const stage = document.getElementById('stage');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'dragRoute';
  svg.innerHTML = '<line/><circle r="8"/>';
  stage.append(svg);
  let drag = null;
  let suppressClickUntil = 0;

  // El clic sintetizado tras soltar el puntero no debe cancelar la ruta recién elegida.
  function suppressSyntheticClick(event) {
    if (performance.now() < suppressClickUntil && event.target.closest('.pin')) {
      event.stopImmediatePropagation();
      suppressClickUntil = 0;
    }
  }
  stage.addEventListener('click', suppressSyntheticClick, true);

  function discard() {
    drag = null;
    svg.style.display = 'none';
    pins.forEach(pin => pin.classList.remove('drop', 'dropReady'));
  }

  function nearest(x, y) {
    let pick = null;
    let limit = 48;
    for (const k of drag.options) {
      if (pins[k].hidden) continue;
      const box = pins[k].firstChild.getBoundingClientRect();
      const d = Math.hypot(box.x + box.width / 2 - x, box.y + box.height / 2 - y);
      if (d < limit) {
        limit = d;
        pick = k;
      }
    }
    return pick;
  }
  pins.forEach((pin, from) => {
    let ignore = false;
    pin.addEventListener('pointerdown', e => {
      ignore = false;
      suppressClickUntil = 0;
      const s = getState();
      if (!canDrag() || drag || !s.side || s.over !== null || pin.disabled || e.button !== 0) return;
      if (s.owner[from] !== s.side || s.units[from] < 2) return;
      const options = War.allies(s, s.side, from).filter(k => s.units[k] < Cities.capacity);
      if (!options.length) return;
      stop();
      pin.setPointerCapture(e.pointerId);
      drag = {
        from,
        options,
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY
      };
    });
    pin.addEventListener('pointermove', e => {
      if (!drag || drag.id !== e.pointerId || drag.from !== from) return;
      if (!ignore && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
      ignore = true;
      const target = nearest(e.clientX, e.clientY);
      const rect = stage.getBoundingClientRect();
      const start = pin.firstChild.getBoundingClientRect();
      const x = e.clientX - rect.x;
      const y = e.clientY - rect.y;
      svg.style.display = 'block';
      svg.firstChild.setAttribute('x1', start.x + start.width / 2 - rect.x);
      svg.firstChild.setAttribute('y1', start.y + start.height / 2 - rect.y);
      svg.firstChild.setAttribute('x2', x);
      svg.firstChild.setAttribute('y2', y);
      svg.lastChild.setAttribute('cx', x);
      svg.lastChild.setAttribute('cy', y);
      for (const k of drag.options) {
        pins[k].classList.add('dropReady');
        pins[k].classList.toggle('drop', k === target);
      }
    });
    pin.addEventListener('pointerup', e => {
      if (!drag || drag.id !== e.pointerId) return;

      // Si el navegador agrupa los movimientos, un gesto corto puede llegar solo como down/up.
      ignore = ignore || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) >= 8;
      if (ignore) suppressClickUntil = performance.now() + 420;
      const target = ignore ? nearest(e.clientX, e.clientY) : null;
      discard();
      if (target !== null) connect(from, target);
    });
    pin.addEventListener('lostpointercapture', discard);
    pin.addEventListener('pointercancel', discard);
  });
  return () => {
    stage.removeEventListener('click', suppressSyntheticClick, true);
    svg.remove();
  };
}
