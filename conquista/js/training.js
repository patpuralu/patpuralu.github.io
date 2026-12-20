// Operación Relevo. Se juega con el motor normal en un espacio de práctica
// independiente. Cada bloque tiene un punto de partida reproducible.
const Training = (() => {
  function scenario(side, changes = {}) {
    const s = War.start(side, 0);
    for (const [i, n] of Object.entries(changes.units || {})) s.units[i] = n;
    for (const [i, owner] of Object.entries(changes.owners || {})) s.owner[i] = owner;
    for (const [p, i] of Object.entries(changes.sectors || {})) {
      s.ships[p].pos = Cities.maps[0][i].xyz.slice();
      s.ships[p].sector = i;
    }
    Object.assign(s.ships[side], changes.systems || {});
    return s;
  }

  function capitalDrill() {
    const s=War.start(1,0,Fronts.defaults(1,'empire',83));
    s.owner[4]=1;
    s.units[4]=5;
    s.units[5]=4;
    s.traits=['relay','reserve','fuel','aegis','hospital','bunker','spine','forge','coil','line','siege','depot'];
    s.ships[2].pos=s.ships[1].pos.slice();
    return s;
  }

  const exercises = [
    {
      key: 'scan', i: 0, target: '#scan',
      setup: () => scenario(1),
      title: ['Reconocimiento', 'Reconnaissance'],
      task: ['Abre Radar y selecciona Iacon en el anillo interior o en la lista. El signo + indica una captura posible. Para ganar necesitas 8 de las 12 ciudades.',
        'Open Radar and select Iacon on the inner ring or in the list. A + marks a possible capture. Own 8 of 12 cities to win.']
    },
    {
      key: 'boost', i: 0, target: '#action',
      title: ['Asegura Iacon', 'Secure Iacon'],
      task: ['Pulsa Reforzar. Cada turno tienes 3 órdenes terrestres. Una ciudad puede albergar 15 tropas. Reforzar también repara el suministro.',
        'Press Reinforce. You get 3 ground orders per turn. Each city holds 15 troops. Reinforcing also repairs supply.']
    },
    {
      key: 'move', i: 0, target: '#move',
      test: a => a.from === 0 && a.i === 4 && a.amount === 2,
      title: ['Abastece el frente', 'Supply the front'],
      task: ['Desde Iacon, elige Enviar tropas. Selecciona Metroplex, ajusta a 2 con el botón + y confirma. Siempre queda un defensor en la base.',
        'From Iacon, select Send troops. Choose Metroplex, set 2 with the + button and confirm. One defender always stays behind.']
    },
    {
      key: 'occupy', i: 1, target: '#launch',
      test: a => !a.jump && a.i === 1 && a.from === 0 && a.total === 4,
      title: ['Ocupa Vos sin disparar', 'Secure Vos peacefully'],
      task: ['Pulsa Ocupar. Mantén Tierra, marca Iacon y envía 4 tropas. Una vence la resistencia y tres llegan. La nave conserva sus 6 puntos.',
        'Press Occupy. Keep Ground selected, pick Iacon and send 4 troops. One overcomes resistance and three arrive. Your ship keeps all 6 energy.']
    },
    {
      key: 'turn', i: 1, target: '#end',
      title: ['Entrega el turno', 'Pass the turn'],
      task: ['Pulsa Terminar turno. El rival reforzará Darkmount. En la nueva ronda cada ciudad intacta gana una tropa y tu nave recarga hasta 2 de energía.',
        'End the turn. The enemy will reinforce Darkmount. Next round, each intact city gains one unit and your ship restores up to 2 energy.']
    },
    {
      key: 'combo', i: 5, target: '#launch',
      test: a => a.i === 5 && !a.support && a.bases.includes(1) && a.bases.includes(4),
      title: ['Rompe la línea de Kaon', 'Break the Kaon line'],
      task: ['Pulsa Atacar, deja Tierra y marca Vos y Metroplex. Pulsa Asignar el mínimo y confirma. Dos bases gastan dos órdenes y disparan juntas.',
        'Press Attack, keep Ground and pick Vos and Metroplex. Press Assign minimum and confirm. Two bases spend two orders and fire together.']
    },
    {
      key: 'retreat', i: 7, target: '#retreat',
      test: a => a.from === 7 && a.i === 4,
      title: ['Repliegue en Kalis', 'Withdraw from Kalis'],
      task: ['Usa Retirada para evacuar Kalis hacia Metroplex. La ciudad queda neutral. Esta orden te permite abandonar un frente sin rendirte.',
        'Withdraw from Kalis into Metroplex. The city becomes neutral. Retreat lets you leave a front without surrendering.']
    },
    {
      key: 'siege', i: 5, target: '#launch',
      setup: () => scenario(1, {units: {4: 6, 5: 6}}),
      test: a => a.from === 4 && a.i === 5,
      title: ['Asedio de Kaon', 'Siege of Kaon'],
      task: ['Nueva simulación. Pulsa Atacar, selecciona Metroplex y elige Asediar. Sacrificas 2 unidades para eliminar 3 y cortar el suministro.',
        'New simulation. Press Attack, select Metroplex and choose Siege. Spend 2 units to remove 3 defenders and disrupt supplies.']
    },
    {
      key: 'take', i: 5, target: '#launch',
      setup: () => scenario(1, {units: {4: 8, 5: 3}}),
      test: a => !a.support && !a.jump && a.from === 4 && a.i === 5,
      title: ['Asalto desde Metroplex', 'Assault from Metroplex'],
      task: ['Con el relevo en posición, ataca Kaon por Tierra. Elige Metroplex y manda al menos 4. Fíjate en el origen de las ráfagas. Mi jugada permite repetirlas.',
        'With reinforcements ready, attack Kaon by Ground. Select Metroplex and send at least 4. Watch where the shots come from. My move replays them.']
    },
    {
      key: 'orbit', i: 0, space: true,
      setup: () => scenario(1),
      test: a => a.i === 5,
      title: ['Lleva ARK a Kaon', 'Move ARK to Kaon'],
      task: ['Nueva simulación. En Maniobra elige Kaon. Comprueba el aviso de contacto y confirma. El movimiento es gratis una vez por ronda. Solo hay duelo en el mismo sector o en dos sectores unidos directamente.',
        'New simulation. In Maneuver select Kaon. Check the contact warning and confirm. Move for free once per round. Duels require the same sector or two directly linked sectors.']
    },
    {
      key: 'support', i: 5, target: '#launch',
      test: a => a.support && a.i === 5 && a.from === 4 && a.total === 3,
      title: ['Fuego coordinado', 'Coordinated fire'],
      task: ['Ataca Kaon. Elige Con apoyo, marca Metroplex y envía 3. ARK reduce la defensa de 4 a 2. La ciudad dispara después y una tropa entra.',
        'Attack Kaon. Choose Supported, pick Metroplex and send 3. ARK cuts defense from 4 to 2. Ground fire follows and one unit enters.']
    },
    {
      key: 'deploy', i: 5, space: true,
      title: ['Reserva orbital', 'Orbital reserve'],
      task: ['Elige Desembarco y confirma en Kaon. Las tropas salen de la reserva de la nave, que tiene 6 para toda la partida. No consumes órdenes terrestres.',
        'Choose Landing pods and confirm in Kaon. These troops come from your ship’s reserve of 6 for the match. No ground orders are spent.']
    },
    {
      key: 'shield', i: 0, space: true, setup: () => scenario(1),
      title: ['Escudo orbital', 'Orbital shield'],
      task: ['Ejercicio de defensa. Activa Escudo orbital sobre Iacon. Suma 2 a la defensa esta ronda y la siguiente. La barra anticipa cuánta energía gastarás.',
        'Defense drill. Use Orbital shield on Iacon. It adds 2 defense this round and next. The bar previews your energy cost.']
    },
    {
      key: 'cover', i: 4, space: true,
      title: ['Protege el corredor', 'Protect the corridor'],
      task: ['Confirma Cobertura defensiva sobre Metroplex para proteger sus bases vecinas al alcance durante esta ronda.',
        'Confirm Defensive cover over Metroplex to guard it and nearby friendly bases in range this round.']
    },
    {
      key: 'precision', i: 5, space: true,
      setup: () => scenario(1,{sectors:{1:5,2:2}}),
      title: ['Bombardeo de precisión', 'Precision strike'],
      task: ['Prueba el bombardeo de ARK sobre Kaon. La nave quita hasta 2 defensores. Una ciudad no cambia de bando hasta que llegan tropas.',
        'Use ARK’s precision strike against Kaon. It removes up to 2 defenders. A city only changes hands when troops enter.']
    },
    {
      key: 'jump', i: 1, target: '#launch',
      test: a => a.carrier && a.i === 1 && a.from === 9,
      title: ['Salto de NEMESIS', 'NEMESIS jump'],
      setup: () => scenario(2),
      task: ['Cambio de bando. Pulsa Ocupar, elige NEMESIS y trae al menos 2 desde Darkmount. El salto cuesta 3 de energía y alcanza cualquier ciudad de hasta 3 defensores una vez por partida.',
        'Switch sides. Press Occupy, select NEMESIS and send at least 2 from Darkmount. Jump once per match for 3 energy to any city with up to 3 defenders.']
    },
    {
      key: 'heavy', i: 0, space: true,
      setup: () => scenario(2, {sectors:{2:0}, units:{0:7}}),
      title: ['Bombardeo pesado', 'Heavy barrage'],
      task: ['Usa Bombardeo pesado en Iacon. NEMESIS consume 4 de energía y elimina hasta 4 tropas. Siempre sobrevive un defensor al bombardeo.',
        'Use Heavy barrage on Iacon. NEMESIS spends 4 energy to remove up to 4 troops. At least one defender survives a barrage.']
    },
    {
      key: 'salvo', i: 4, space: true,
      setup: () => scenario(2,{sectors:{2:4}}),
      title: ['Saturación', 'Saturation'],
      task: ['Confirma Saturación en Metroplex. También golpea las ciudades enemigas vecinas al alcance, como Iacon.',
        'Confirm Saturation over Metroplex. Nearby enemies within range, including Iacon, also take damage.']
    },
    {
      key: 'intercept', i: 0, space: true,
      setup: () => scenario(2,{sectors:{2:0},systems:{hull:41,shield:4,engines:45}}),
      title: ['Interceptación', 'Interception'],
      task: ['Con ARK en contacto y tu casco dañado, usa Interceptar. Apunta a la nave rival. El escudo absorbe el daño antes que el casco.',
        'With ARK in contact and your hull damaged, use Intercept. It targets the enemy ship. Shields absorb damage before hull.']
    },
    {
      key: 'escape', i: 0, space: true, target: '.rescue',
      title: ['Salto de emergencia', 'Emergency jump'],
      task: ['Confirma el salto de emergencia. Con 45 de casco o menos puedes romper contacto una vez por partida, incluso sin energía. La protección dura hasta terminar la próxima ronda.',
        'Confirm Emergency jump. At 45 hull or less you can break contact once per match, even without energy. Protection lasts through the next round.']
    },
    {
      key: 'repair', i: 9, space: true,
      title: ['Reparación en zona segura', 'Repair in safe orbit'],
      task: ['Ahora repara NEMESIS. Recuperas 20 de casco y sistemas y 10 de escudo. Con 15 de casco o menos tu nave queda temporalmente inactiva.',
        'Now repair NEMESIS. Recover 20 hull and systems and 10 shield. At 15 hull or below your ship goes temporarily offline.']
    },
    {
      key: 'fallback', i: 1, target: '#jump',
      setup: () => {
        const s = scenario(1,{sectors:{1:1},systems:{hull:12,shield:0}});
        Orbital.strand(s,1);
        return s;
      },
      test: a => a.jump && !a.carrier && a.i === 1 && a.from === 0,
      title: ['Sin enlace orbital', 'Ship offline'],
      task: ['ARK está inactiva. Pulsa Salto desde base y envía al menos 2 desde Iacon a Vos. Este salto de emergencia terrestre cuesta una orden.',
        'ARK is offline. Select Base jump and send at least 2 troops from Iacon to Vos. This ground fallback costs one order.']
    },
    {
      key: 'rebuild', i: 1, space: true,
      title: ['Rescate en Vos','Recovery at Vos'],
      task: ['Has tomado Vos. Pulsa Reparar para iniciar el rescate de ARK. Si el sector cae, la operación se interrumpe.',
        'You have captured Vos. Press Repair to begin recovering ARK. Losing the sector cancels the operation.']
    },
    {
      key: 'turn', i: 1, target: '#end',
      title: ['Defiende el taller','Defend the shipyard'],
      task: ['Pulsa Terminar turno. Si mantienes Vos, ARK vuelve con 50 de casco, 10 de escudo y una ronda de tregua orbital.',
        'Press End turn. Hold Vos and ARK returns with 50 hull, 10 shield and a one-round orbital truce.']
    },
    {
      key: 'boost', i: 4, target: '#action', setup: capitalDrill,
      title: ['Taller de campaña','Field workshop'],
      task: ['En Configurar puedes elegir el escenario, la dificultad y la victoria. Cada guerra reparte ventajas diferentes. El taller de Metroplex da 4 refuerzos. Pulsa Reforzar.',
        'Configure your scenario, difficulty and victory in setup. City perks change each match. The workshop in Metroplex grants 4 units. Press Reinforce.']
    },
    {
      key: 'take', i: 5, target: '#launch',
      test: a=>!a.jump && !a.support && a.from===4 && a.i===5,
      title: ['Toma la capital', 'Capture the capital'],
      task: ['Kaon lleva una estrella. Ataca por Tierra desde Metroplex con 6 tropas. Una capital abastecida produce una tropa extra en rondas pares. En esta simulación su caída no termina la guerra.',
        'Kaon has a star. Attack by Ground from Metroplex with 6 troops. A supplied capital produces an extra unit in even rounds. Its capture does not end this drill.']
    },
    {
      key: 'history', i: 5, target: '#history',
      title: ['Consulta el historial', 'Read the war history'],
      task: ['Abre Historial y comprueba el cambio de control de Kaon. Cierra la ventana para continuar. Las partidas normales se conservan por separado en Mis guerras.',
        'Open History and check Kaon’s ownership change. Close the window to continue. Regular matches are stored separately under My wars.']
    },
    {
      key: 'evacuate', i: 0, target: '#surrender',
      title: ['Última salida', 'Last departure'],
      task: ['Pulsa Rendirse y evacuar y confirma. Si el rival está cerca, puede interceptar una nave dañada. Aquí el casco aguanta y todas las tropas escapan. En una guerra real pierdes la partida.',
        'Choose Surrender and evacuate, then confirm. A nearby enemy can stop a damaged ship. Here your hull is strong and everyone escapes. Surrender loses a real match.']
    }
  ];

  function accepts(step, action) {
    if (!action?.ok) return false;
    const type = step.key === 'support' ? 'take' :
      step.key === 'fallback' || step.key === 'jump' ? 'occupy' : step.key;
    if (action.type !== type) return false;
    if (step.test) return step.test(action);
    return ['escape','intercept','repair'].includes(step.key) || action.i === step.i;
  }

  return {exercises, accepts};
})();
