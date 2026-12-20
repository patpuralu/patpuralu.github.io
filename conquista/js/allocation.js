// Un solo control para los envíos aliados y para cada origen de un ataque.
// El input nativo mantiene teclado, lectores de pantalla y arrastre táctil.
function troopControl({id, name, troops, limit, value, t, onChange}) {
  const panel = document.createElement('section');
  panel.className = 'allocation';
  panel.innerHTML = [
    '<div class="sourceLine"><label></label><span></span></div>',
    '<div class="unitStepper">',
    '  <button type="button">−</button>',
    '  <div class="unitRail"><div aria-hidden="true"></div><input type="range"></div>',
    '  <button type="button">+</button>',
    '</div>',
    '<div class="unitFoot"><span></span><button type="button"></button></div>'
  ].join('');
  const label = panel.querySelector('label');
  label.htmlFor = id;
  label.textContent = name;
  const count = panel.querySelector('.sourceLine span');
  const stay = panel.querySelector('.unitFoot span');
  const bar = panel.querySelector('.unitRail div');
  const range = panel.querySelector('input');
  const [less, more, all] = panel.querySelectorAll('button');

  less.setAttribute('aria-label', t('Quitar una de ', 'Remove one from ') + name);
  more.setAttribute('aria-label', t('Añadir una de ', 'Add one from ') + name);
  all.textContent = t('Máximo', 'Max') + '  ' + limit;
  panel.classList.toggle('longRail', limit > 9);
  range.id = id;
  range.min = 1;
  range.max = limit;
  range.step = 1;
  range.style.setProperty('--step-size', (100 / limit) + '%');
  range.disabled = limit === 1;
  const cells = Array.from({length: limit}, (_, i) => {
    const cell = document.createElement('b');
    cell.textContent = i + 1;
    bar.append(cell);
    return cell;
  });

  function change(n, notify = true) {
    n = Math.min(limit, Math.max(1, n));
    range.value = n;
    less.disabled = n === 1;
    more.disabled = all.disabled = n === limit;
    count.textContent = t('Enviar ', 'Send ') + n + ' / ' + limit;
    stay.textContent = t('En base  ', 'At base  ') + troops + ' → ' + (troops - n);
    range.setAttribute('aria-valuetext', count.textContent + '. ' + stay.textContent);
    cells.forEach((cell, i) => {
      cell.className = i + 1 === n ? 'head' : i < n ? 'sent' : '';
    });
    if (notify) onChange(n);
  }

  less.onclick = () => change(+range.value - 1);
  more.onclick = () => change(+range.value + 1);
  all.onclick = () => change(limit);
  range.oninput = () => change(+range.value);
  change(value, false);
  return panel;
}
