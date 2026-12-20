// Las columnas se cierran sobre el meridiano posterior. Los identificadores
// originales se conservan al insertar las nuevas latitudes.
const Cities = (() => {
  const names = [
    'Iacon', 'Vos', 'Tarn', 'Praxus',
    'Metroplex', 'Kaon', 'Polyhex', 'Kalis',
    'Tyger Pax', 'Darkmount', 'Helex', 'Altihex',
    'Crystal City', 'Uraya', 'Protihex', 'Stanix',
    'Nova Cronum', 'Tagan', 'Simfur', 'Nyon'
  ];
  const rows = [[0, 1, 2], [0, 1, 3, 2], [0, 3, 1, 4, 2]];
  const maps = rows.map(bands => names.slice(0, bands.length * 4).map((name, i) => {
    const row = bands.indexOf(Math.floor(i / 4));
    const col = i % 4;
    const start = i - col;
    const links = [start + (col + 3) % 4, start + (col + 1) % 4];
    if (row > 0) links.push(bands[row - 1] * 4 + col);
    if (row + 1 < bands.length) links.push(bands[row + 1] * 4 + col);
    const lat = (.5 - row / (bands.length - 1)) * (bands.length === 3 ? 1.6 : 2.13);
    const lon = 1.02 + [-.72, .72, 2.29, -2.29][col] + lat * .12;
    return {
      i,
      name,
      row,
      x: [1, 2, 3, 0][col],
      lat,
      lon,
      links,
      xyz: V.from(lat, lon)
    };
  }));

  function layout(level) {
    const n = maps[level].length;
    const owner = Array(n).fill(0);
    const units = Array(n).fill(2);

    // Despliegues simétricos a ambos lados del ecuador.
    const red = [[0, 4, 7], [0, 4, 7, 3], [0, 4, 7, 12, 15]][level];
    const blue = [[9, 5, 6], [9, 13, 14, 10], [9, 5, 6, 17, 18]][level];
    [red, blue].forEach((list, k) => list.forEach((id, j) => {
      owner[id] = k + 1;
      units[id] = [5, 4, 2, 4, 2][j];
    }));
    units[1] = units[8] = 1;
    return {
      owner,
      units
    };
  }
  return {
    capacity: 15,
    maps,
    layout,
    goal: s => Math.ceil(s.owner.length * 2 / 3),
    rounds: s => [14, 20, 26][s.level]
  };
})();
