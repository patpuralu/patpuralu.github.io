// Las cinco dificultades comparten las tres geometrías ya existentes.
// Un escenario se calcula sobre una copia. La semilla solo cambia al preparar otra guerra.
const Fronts = (() => {
  const scenarios = {
    split: ['Cybertron dividido','Cybertron divided',
      'Dos frentes equilibrados y una franja neutral.', 'Balanced fronts divided by neutral sectors.'],
    empire: ['Dominio Decepticon','Decepticon dominion',
      'NEMESIS controla más ciudades. El flanco de Iacon tiene mejores guarniciones.',
      'NEMESIS controls more cities. Iacon has stronger garrisons.'],
    resistance: ['Resistencia Autobot','Autobot resistance',
      'Pocos enclaves Autobots. ARK custodia una reserva de tropas en tierra.',
      'Few Autobot outposts. ARK protects a strong ground reserve.'],
    total: ['Guerra total','Total war',
      'Frentes entrelazados, ciudades fortificadas y pocas zonas libres.',
      'Interlocked fronts, fortified cities and few free sectors.'],
    chaos: ['Caos en Cybertron','Chaos on Cybertron',
      'La mayoría del planeta está sin ocupar. Las bases se reparten al azar.',
      'Most sectors are neutral. Starting bases are scattered at random.']
  };
  const ranks = [
    ['Muy fácil','Very easy','Dos órdenes rivales por turno, sin saltos ni asedios. +2 tropas en tus bases.',
      'Enemy gets two orders per turn, no jumps or sieges. +2 troops in your bases.'],
    ['Fácil','Easy','+1 en tus bases. El rival empieza con dos órdenes y apoyo limitado.',
      '+1 in your bases. Enemy starts with two orders and limited support.'],
    ['Normal','Normal','Despliegue del escenario. El rival compara sus dos próximas acciones.',
      'Scenario deployment. Opponent compares its next two actions.'],
    ['Difícil','Hard','+1 en bases rivales. La IA anticipa tres acciones y coordina sus frentes.',
      '+1 in enemy bases. AI looks three actions ahead and coordinates fronts.'],
    ['Experto','Expert','+2 en bases rivales. La IA busca contraataques y combina tierra y órbita.',
      '+2 in enemy bases. AI plans counterattacks and combines ground and orbit.']
  ];
  const size = rank => [0,0,1,2,2][rank];
  const difficulty = s => s.rules?.rank ?? s.level+1;
  const name = (list,t) => t(list[0],list[1]);
  const describe = (list,t) => t(list[2],list[3]);
  const seed = () => (Math.random()*4294967296)>>>0;

  function shuffle(list, value) {
    const pool = list.slice();
    for (let i=pool.length-1;i>0;i--) {
      value = (Math.imul(value,1664525)+1013904223)>>>0;
      const j = Math.floor((value/4294967296)*(i+1));
      [pool[i],pool[j]]=[pool[j],pool[i]];
    }
    return pool;
  }

  function defaults(rank=2, scenario='split', token=seed()) {
    const n = Cities.maps[size(rank)].length;
    const empty = {split:n/2, empire:Math.floor(n/4), resistance:Math.floor(n/3), total:0, chaos:n-4};
    return {rank, scenario, seed:token, neutral:empty[scenario], capitals:true,
      victory:'territory', cinema:true, perks:true};
  }

  function valid(r) {
    if (!r || ![0,1,2,3,4].includes(r.rank) ||
        !Object.prototype.hasOwnProperty.call(scenarios,r.scenario)) return false;
    const n = Cities.maps[size(r.rank)].length;
    return Number.isInteger(r.seed) && r.seed>=0 && r.seed<=4294967295 &&
      Number.isInteger(r.neutral) && r.neutral>=0 && r.neutral<=n-4 &&
      ['territory','elimination','capitals'].includes(r.victory) &&
      (r.capitals || r.victory!=='capitals') &&
      [r.perks,r.cinema,r.capitals].every(x=>typeof x==='boolean');
  }

  function deploy(s, rules, side) {
    if (!valid(rules) || s.level!==size(rules.rank) || ![1,2].includes(side)) throw Error('Invalid deployment');
    const {rank,scenario,neutral,seed:token}=rules;
    const map=Cities.maps[s.level], n=map.length;
    const used=n-neutral;
    const ratio = scenario==='empire' ? .37 : scenario==='resistance' ? .29 : .5;
    const red = Math.min(used-2, (Math.ceil(2*n/3)-1), Math.max(2,used-(Math.ceil(2*n/3)-1), Math.round(used*ratio)));
    const home = scenario==='empire' ? [0,5] : scenario==='resistance' ? [4,9] : [0,9];
    const quotas=[red, used-red];
    let order=map.map(c=>c.i).filter(i=>!home.includes(i));
    if (scenario==='chaos') order=shuffle(order,token ^ 0x75b9);
    const original = s.owner.slice();
    s.owner.fill(0);
    s.units.fill(2);
    for(let j=0;j<2;j++) {
      s.owner[home[j]]=j+1;
      quotas[j]--;
    }
    // La distribución intercala los dos bandos para que ninguno agote las bases válidas.
    while(quotas[0]+quotas[1]) for (let j=0; j<2; j++) {
      if (quotas[j]<1) continue;
      const priority = k => {
        if (scenario==='total') return (map[k].row + map[k].x + j)%2;
        if (scenario==='chaos') return 0;
        const distance = V.angle(map[k].xyz,map[home[j]].xyz);
        if (scenario==='split') return distance - (original[k]===j+1 ? 8:0);
        return distance;
      };
      order.sort((a,b)=>priority(a)-priority(b));
      s.owner[order.shift()]=j+1;
      quotas[j]--;
    }
    for (const {i} of map) {
      const p=s.owner[i];
      if (!p) {
        s.units[i]=scenario==='chaos' ? 1+((i+token)%3) : [1,8].includes(i)?1:2;
        continue;
      }
      const main = home.includes(i);
      const bonus = p===side ? Math.max(0,2-rank) : Math.max(0,rank-2);
      const local = scenario==='total' ? 5 : scenario==='resistance' && p===1 ? 7 :
        scenario==='empire' && p===1 ? 5 : scenario==='chaos' ? 4 : 3;
      s.units[i]=local+bonus+(main ? 2 : 0);
    }
    s.rules={...rules};
    s.traits=rules.perks ? shuffle(Object.keys(Sectors.effects),token).slice(0,n) : [];
    s.capitals=rules.capitals ? home : [];
    s.history=[];
    s.battles=0;
    return s;
  }

  function validMap(s) {
    if (!s.rules) return !s.traits && !s.capitals;
    const n=s.owner.length;
    return valid(s.rules) && s.level===size(s.rules.rank)
      && Array.isArray(s.traits) && s.traits.length===(s.rules.perks?n:0)
      && new Set(s.traits).size===s.traits.length
      && s.traits.every(key=>Object.prototype.hasOwnProperty.call(Sectors.effects,key))
      && Array.isArray(s.capitals) && s.capitals.length===(s.rules.capitals?2:0)
      && new Set(s.capitals).size===s.capitals.length
      && s.capitals.every(i=>Number.isInteger(i)&&i>=0&&i<n);
  }

  function wins(s,p,n) {
    if (s.rules?.victory==='capitals') return s.capitals.every(i=>s.owner[i]===p);
    return s.rules?.victory!=='elimination' && n>=Cities.goal(s);
  }

  function objective(s,t) {
    if (s.rules?.victory==='capitals') return t('Controla las dos capitales', 'Hold both capitals');
    if (s.rules?.victory==='elimination') return t('Elimina todas las bases rivales','Eliminate every enemy base');
    return t('Controla ','Control ') + Cities.goal(s) + t(' de ',' of ') + s.owner.length + t(' ciudades',' cities');
  }
  return {scenarios,ranks,size,difficulty,name,describe,seed,shuffle,defaults,valid,deploy,validMap,wins,objective};
})();
