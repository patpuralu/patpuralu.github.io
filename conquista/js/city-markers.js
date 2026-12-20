function createMarkers(pins, select) {
  const layer = document.getElementById('pins');

  function rebuild() {
    pins.length = 0;
    layer.textContent = '';
    for (const city of War.cities) {
      const pin = document.createElement('button');
      pin.className = 'pin';
      pin.innerHTML = '<strong></strong><span></span><i></i><b></b>';
      pin.children[1].textContent = city.name;
      pin.onclick = () => select(city.i, false);
      layer.append(pin);
      pins.push(pin);
    }
  }

  function update(s, selected, busy, t) {
    pins.forEach((pin, i) => {
      const side = s.owner[i];
      const guard = Orbital.protectedCity(s, i);
      const label = side === 1 ? 'Autobots' : side === 2 ? 'Decepticons' : 'Neutral';
      const capital=Sectors.capital(s,i);
      pin.classList.toggle('capital',!!capital);
      pin.children[1].textContent=(capital?'★ ':'')+War.cities[i].name;
      pin.dataset.t = side;
      pin.dataset.status = side === 0 ? 'neutral' : side === s.side ? 'ally' : 'enemy';
      pin.firstChild.textContent = s.units[i];
      pin.children[2].textContent = guard ? '⬡' : s.damage[i] ? '!' : side === 0 ? '◇' : side === 1 ? 'A' : 'D';
      pin.children[3].style.width = s.units[i] / Cities.capacity * 100 + '%';
      pin.classList.toggle('guard', guard);
      pin.classList.toggle('damaged', !!s.damage[i]);
      pin.classList.toggle('reachable', !!s.side && War.cities[selected].links.includes(i));
      pin.setAttribute('aria-pressed', String(!!s.side && i === selected));
      pin.disabled = busy;
      pin.title = War.cities[i].name + ' · ' + label + ' · ' + s.units[i] + t(' tropas', ' troops') + (guard ? t(' · Escudo', ' · Shield') : '') + (s.damage[i] ? t(' · Daños', ' · Damaged') : '');
      const jobs = [1,2].filter(p=>s.ships[p].recovery?.sector===i);
      pin.classList.toggle('distressPin',jobs.length>0);
      if (jobs.length) {
        pin.children[2].textContent = '+';
        pin.title += t(' · Rescate de ',' · Recover ') + jobs.map(p=>Orbital.names[p]).join(' / ');
      }
      if (capital) pin.title+=t(' · Capital',' · Capital');
      const info=Sectors.describe(s,i,t);
      if (info.length) pin.title+=' · '+info.join(' · ');
      pin.setAttribute('aria-label', pin.title);
    });
  }

  function place(points, selected, flat, w, h, zoom, ships) {
    const used = ships.map(({
      x,
      y
    }) => [x, y, 37, 27]);
    const sorted = War.cities.map(c => c.i).sort((a, b) => Number(b === selected) - Number(a === selected));
    for (const i of sorted) {
      const {
          x,
          y,
          show
        } = points[i],
        pin = pins[i];
      pin.hidden = !show;
      if (!show) continue;
      const collision = (a, b) => used.some(([u, v, r, s]) => Math.abs(x - u) < r + a && Math.abs(y - v) < s + b);
      let compact = !flat && zoom < .87 && i !== selected || collision(37, 25) || y > h - 35;

      // Desplazar solo la etiqueta. Una línea fina conserva el anclaje geográfico.
      let dx = 0,
        dy = 0;
      if (!flat && collision(14, 15)) {
        const options = [[0, 48], [0, -48], [57, 0], [-57, 0], [44, 44], [-44, 44], [44, -44], [-44, -44]];
        const open = options.find(([a, b]) => {
          if (x + a < 21 || x + a > w - 21 || y + b < 21 || y + b > h - 21) return false;
          return !used.some(([u, v, r, s]) => Math.abs(x + a - u) < r + 16 && Math.abs(y + b - v) < s + 16);
        });
        if (open) [dx, dy] = open;
      }
      if (pin.offsetX3d !== dx || pin.offsetY3d !== dy) {
        pin.offsetX3d = dx;
        pin.offsetY3d = dy;
        pin.style.setProperty('--leader', Math.hypot(dx,dy) + 'px');
        pin.style.setProperty('--bearing', Math.atan2(-dy,-dx) + 'rad');
      }
      if (flat && w < 460) compact = false;
      pin.classList.toggle('compact', compact);
      used.push([x + dx, y + dy, compact ? 16 : 37, compact ? 17 : 29]);
      pin.style.transform = 'translate3d(' + (x + dx).toFixed(1) + 'px,' + (y + dy).toFixed(1) + 'px,0) translate(-50%,-50%)';
    }
  }
  return {
    rebuild,
    update,
    place
  };
}
