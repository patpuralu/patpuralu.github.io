// Las instalaciones pertenecen al sector. Cambian de bando con la ciudad.
// Los identificadores son estables para que una actualización no vuelva a sortear la partida.
const Sectors = (() => {
  const effects = {
    bastion: ['Bastión', '+1 de defensa local.', 'Bastion', '+1 local defense.'],
    bulwark: ['Blindaje', '+2 de defensa si hay 7 tropas o más.', 'Armor', '+2 defense with 7 or more units.'],
    citadel: ['Última línea', '+1 de defensa con 3 tropas o menos.', 'Last line', '+1 defense with at most 3 units.'],
    relay: ['Repetidor', '+1 de defensa si hay 2 ciudades aliadas vecinas.', 'Relay', '+1 defense next to 2 or more allies.'],
    isolated: ['Reducto', '+2 de defensa si estás aislado.', 'Redoubt', '+2 defense without adjacent allies.'],
    aegis: ['Amplificador', '+1 de defensa adicional bajo escudo.', 'Amplifier', '+1 extra defense while shielded.'],
    spine: ['Muralla', 'Ciudades aliadas vecinas ganan 1 de defensa.', 'Rampart', 'Adjacent allies gain 1 defense.'],
    academy: ['Academia', 'Produce una tropa adicional en rondas pares.', 'Academy', 'One extra unit on even rounds.'],
    foundry: ['Fundición', 'Produce una tropa extra si hay menos de 5.', 'Foundry', 'One extra unit when below 5.'],
    hospital: ['Taller de campaña', 'Reforzar añade hasta 4 tropas en esta base.', 'Field workshop', 'Reinforce adds up to 4 troops here.'],
    depot: ['Arsenal', 'Reforzar una base vecina aliada añade una tropa extra.', 'Armory', 'Reinforcing adjacent allies adds one extra unit.'],
    bunker: ['Refugio', 'Reduce en 1 las bajas del bombardeo.', 'Shelter', 'One fewer casualty from bombardment.'],
    shelter: ['Placas móviles', 'Reduce en 1 las bajas de un asedio.', 'Reactive plating', 'One fewer casualty from siege.'],
    siege: ['Morteros', 'Asediar desde aquí causa una baja más.', 'Mortars', 'Sieges from here inflict one extra casualty.'],
    forge: ['Forja', 'Los asedios desde aquí solo cuestan una tropa.', 'Forge', 'Sieges from here cost just one troop.'],
    salvage: ['Reciclaje', 'Los daños nuevos duran un turno menos.', 'Salvage', 'New supply damage lasts one turn less.'],
    line: ['Conductos', 'Produce una tropa incluso con el suministro cortado.', 'Conduits', 'Produces one unit even while damaged.'],
    fuel: ['Destilería', 'Tu nave recibe 1 de energía extra cada ronda par.', 'Refinery', 'Your ship gains 1 extra energy on even rounds.'],
    dock: ['Astillero', 'Al reparar, tu nave recupera 5 de casco adicionales.', 'Shipyard', 'Your repairs restore 5 extra hull.'],
    coil: ['Bobinas', 'Tu nave recupera 3 más de escudo por ronda sin contacto.', 'Coils', 'Regenerate 3 extra shield out of contact.'],
    optics: ['Ópticas', 'Tu nave amplía su cobertura de apoyo de 55° a 63°.', 'Optics', 'Increase support reach from 55° to 63°.'],
    reserve: ['Reserva', 'El desembarco en esta base admite 4 tropas.', 'Reserve', 'Landing pods can deliver 4 units here.'],
    capacitor: ['Condensador', 'Al conquistar, tu nave gana 1 de energía.', 'Capacitor', 'Capture to gain 1 ship energy.'],
    gantry: ['Grúas', 'Al conquistar, tu nave recupera 4 de casco.', 'Cranes', 'Capture to restore 4 hull.'],
    screen: ['Pantalla', 'Al conquistar, tu nave recupera 6 de escudo.', 'Screen', 'Capture to restore 6 shield.'],
    veteran: ['Vanguardia', 'En ataques locales desde aquí se evita una baja.', 'Vanguard', 'Save one attacker on local assaults from here.'],
    reserveBay: ['Hangar', 'Al conquistar, añade 1 a la reserva orbital, hasta 6.', 'Hangar', 'Capture to add 1 to ship reserves, up to 6.'],
    sentinel: ['Centinela', '+1 de defensa dentro de la cobertura de tu nave.', 'Sentinel', '+1 defense within friendly ship coverage.']
  };

  const owns = (s,p,key) => !!p && !!s.traits && s.owner[s.traits.indexOf(key)] === p;
  const has = (s,i,key) => !!s.owner[i] && s.traits?.[i] === key;
  const capital = (s,i) => (s.capitals?.indexOf(i) ?? -1) + 1;
  const adjacent = (s,i) => Cities.maps[s.level][i].links.filter(k=>s.owner[k]===s.owner[i]);
  const near = (s,i,key) => !!s.traits && adjacent(s,i).some(k=>has(s,k,key));
  const reach = (s,p) => owns(s,p,'optics') ? 1.10 : .96;
  const rating = (s,i) => (capital(s,i) ? (s.rules.victory==='capitals' ? 22 : 8) : 0)
    + (s.traits?.[i] ? (['spine','optics','fuel','veteran','depot'].includes(s.traits[i]) ? 4 : 1) : 0);

  function defense(s,i,units,shield) {
    if (!s.owner[i]) return 0;
    const aura = Number(near(s,i,'spine'));
    switch (s.traits?.[i]) {
      case 'bastion': return aura+1;
      case 'bulwark': return aura+(units>=7?2:0);
      case 'citadel': return aura+Number(units<=3);
      case 'relay': return aura+Number(adjacent(s,i).length>=2);
      case 'isolated': return aura+(adjacent(s,i).length?0:2);
      case 'aegis': return aura+Number(shield);
      case 'sentinel': return aura+Number(Orbital.covers(s,s.owner[i],i));
      default: return aura;
    }
  }

  function production(s,i) {
    if (s.damage[i]) return Number(has(s,i,'line'));
    const extra = has(s,i,'academy') && s.round%2===0 || has(s,i,'foundry') && s.units[i]<5;
    return 1 + Number(extra) + Number(!!capital(s,i) && s.round%2===0);
  }

  function capture(s,i,p) {
    const ship = s.ships[p];
    if (has(s,i,'capacitor')) ship.power = Math.min(6, ship.power+1);
    if (!ship.recovery && has(s,i,'gantry')) ship.hull = Math.min(100, ship.hull+4);
    if (!ship.recovery && has(s,i,'screen')) ship.shield = Math.min(30, ship.shield+6);
    if (has(s,i,'reserveBay')) ship.reserve = Math.min(6, ship.reserve+1);
  }

  function describe(s,i,t) {
    const record = effects[s.traits?.[i]];
    return record ? [t(record[0],record[2]), t(record[1],record[3])] : [];
  }
  return {effects, owns, has, near, capital, defense, rating, production, capture, describe, reach};
})();
