const Briefing = (() => {
  function guide(t) {
    return [
      t('En Configurar puedes elegir un escenario, el número de neutrales y el objetivo. Gana por territorio, eliminación o control simultáneo de ambas capitales. En el límite de rondas deciden las ciudades, después las tropas y el casco. Un empate completo añade una ronda.',
        'Configure a scenario, neutral sectors and victory by territory, elimination or both capitals. At the round limit, cities, troops and hull break ties in order. A full tie adds another round.'),
      t('Cada estrella marca una capital. Su propietario gana una tropa adicional allí en rondas pares si está abastecida. Las ventajas se sortean sin repetir y cambian de manos con el sector. Lee su ficha antes de atacar.',
        'A star marks a capital. Its owner earns an extra local unit on even rounds when supplied. Each perk is drawn once and follows sector ownership. Read the sector card before attacking.'),
      t('Puedes iniciar varias guerras. Abre Mis guerras en el menú para reanudar cualquiera o consultar el historial de las concluidas. La repetición de una jugada no añade sucesos.',
        'Start several independent wars. Open My wars to resume any ongoing match or check the history of finished wars. Replays never add events.'),
      t('Hay duelo en el mismo sector o entre dos ciudades unidas directamente, una vez por ronda. Si hay una ciudad en medio, estás fuera de alcance. Solo el primer duelo de cada guerra abre la cinemática. Los siguientes se ven en el mapa. Los miniláseres entre órdenes son decorativos y no causan daño ni gastan energía.',
        'Ships duel once per round in the same sector or in directly connected sectors. An intervening city keeps them out of range. Only the first duel in each war opens the cinematic. Later duels play on the map. The small laser bursts between orders are cosmetic and cost no health or energy.'),
      t('Rendirse concede la victoria al rival. Si tiene contacto o cubre tu puerto con armas al 55 % o más, un casco y escudo que sumen 26 o menos o una nave inactiva impiden escapar. Con 27–55 puntos se salva parte del convoy. El salto de emergencia protege el corredor.',
        'Surrender ends the war. In contact or over your port, enemy weapons at 55% or higher block a disabled ship or a ship at 26 combined hull and shield or less. At 27–55 only part of the convoy escapes. Emergency jump protects the corridor.'),
      t('En los ataques combinados sale una escuadra de cada base elegida. Las lanzaderas atacan el mismo objetivo. Las reparaciones rivales solo se anuncian en el tablero y el historial.',
        'In combined attacks one wing flies from each selected base. All wings strike the same target. Enemy repairs appear in the map report and history only.'),
      t('Las quemaduras y el humo siguen el daño de casco. En una guerra excepcional, un rival cercado y sin contraataque viable puede evacuar su última posición. Si se retira, ganas el territorio.',
        'Scorch marks and smoke reflect hull damage. In rare cases, an encircled enemy with no viable counterattack may evacuate its last position. If the enemy leaves, you win the territory.'),
      t('Elige una base, pulsa Atacar y marca el destino. También puedes empezar por el objetivo. Activa los orígenes y ajusta cada envío. Debe quedar una tropa por base. Dos o más orígenes cuestan dos órdenes.',
        'Choose a base, press Attack and pick a destination, or start with a target. Select each origin and adjust its contribution. Leave one unit behind. Multiple origins cost two orders.'),
      t('Cada defensor neutraliza un atacante. Debe llegar al menos uno y caben quince. Las ciudades neutrales se ocupan sin disparos. Con cinco tropas puedes asediar una defensa enemiga de cuatro o más. Sin ventajas pierdes dos y eliminas tres, o uno si hay escudo.',
        'Each defender cancels one attacker. One to fifteen must survive. Neutral cities are occupied peacefully. With five troops you can siege an enemy garrison of four or more. Before perks, lose two to remove three, or one if shielded.'),
      t('Las bases atacan por tierra. Puedes añadir el apoyo de tu nave contra un enemigo en alcance. ARK cuesta 3 de energía y NEMESIS cuesta 4. La previsión ya descuenta el fuego de apoyo. La nave sola no conquista.',
        'Ground fire comes from your bases. Add support against an enemy in range for 3 energy with ARK or 4 with NEMESIS. The forecast accounts for the strike. Ships alone cannot capture cities.'),
      t('Elige Tierra para atacar u ocupar desde ciudades vecinas. Elige la nave para saltar con tropas de una base a una ciudad de hasta tres defensores una vez por partida. Cuesta 3 de energía. Si la nave está inactiva, el salto sale de tierra y cuesta una orden.',
        'Choose Ground to attack or occupy from neighboring cities. Select your ship to jump with units from one base to an area with up to three defenders once per game for 3 energy. If offline, jump from a base for one ground order.'),
      t('Arrastra entre bases aliadas vecinas para mover tropas. Retirada evacúa una sola ciudad. Antes de rendirte, comprueba cuántas tropas pueden salir del puerto.',
        'Drag between neighboring allied bases to transfer units. Retreat evacuates one city. Before surrendering, check how many troops can escape the port.'),
      t('Cada ciudad intacta gana una tropa al comenzar tu turno. Reforzar repara y añade hasta tres tropas más las bonificaciones. Ataques, asedios y bombardeos interrumpen la producción uno o dos turnos.',
        'Intact cities gain one troop on your turn. Reinforcing repairs and adds up to three units plus bonuses. Attacks, sieges and bombardment disrupt production for one or two turns.'),
      t('Arrastra el planeta para girar. Acerca o aleja con la rueda o dos dedos. En el selector orbital, ◎ identifica las ciudades al alcance. Las letras A, D y N indican la facción o la neutralidad.',
        'Drag the globe to rotate. Zoom with the wheel or pinch. In the orbital selector, ◎ marks cities within range. A, D and N indicate the faction or neutral status.'),
      t('Selecciona tu nave y el destino para trazar una ruta. Cada ronda tienes un movimiento orbital gratuito y recuperas 2 de energía hasta 6. Las habilidades solo gastan energía. Puedes utilizarlas después de agotar las órdenes de tierra y luego terminar el turno.',
        'Select your ship and a destination to plot a route. Move once per round for free. Regain 2 energy per round up to 6. Skills only consume energy, even after spending all ground orders. End your turn when ready.'),
      t('Las naves empiezan separadas, con 30 % de escudo. Al entrar en contacto se enfrentan una vez por ronda. En zona segura, reparar repone 20 de casco y sistemas y 10 de escudo. Un casco crítico requiere un rescate en tierra.',
        'Ships start apart with 30% shields. They duel once per round in range. Repair in a safe sector to regain 20 hull and systems and 10 shield. Critical damage requires a ground recovery.'),
      t('Con un casco del 45 % o inferior, una nave activa puede escapar una vez sin energía. Durante la retirada protegida se bloquean el acercamiento entre naves y los bombardeos de quien huye hasta terminar la siguiente ronda.',
        'At 45% hull or below an active ship can escape once without energy. The ships cannot close in, and the retreating ship cannot bombard until the end of the following round.'),
      t('Con 15 de casco o menos, captura el sector marcado con +, abre Rescate y pulsa Reparar. Mantén la ciudad durante el turno rival. Si la pierdes se cancela el trabajo. Recuperas 50 de casco y 10 de escudo, con tregua orbital durante la ronda de regreso.',
        'At 15 hull or below, take the sector marked +, open Recovery and press Repair. Hold the city through the enemy turn. Losing it cancels repairs. Your ship returns with 50 hull, 10 shield and an orbital truce for that round.'),
      t('El centro del radar es el norte. Cada anillo une una fila de ciudades. Toca una señal para localizarla o abre la lista. El signo ! indica amenaza y + una captura posible. Mi jugada repite la última orden propia sin cambiar la partida.',
        'North is at the center of the radar. Each ring links a row of cities. Tap a signal to locate it or open the list. ! flags a threat and + a possible capture. My move replays your last order without changing the game.')
    ];
  }

  function levels(t) {
    return [
      t('12 ciudades · IA de aprendizaje. Dos órdenes rivales al principio.','12 cities · Training AI. Two enemy orders at first.'),
      t('16 ciudades · Defensa territorial y ataques coordinados.','16 cities · Territorial defense and coordinated strikes.'),
      t('20 ciudades · Interceptación, reservas y maniobras orbitales.','20 cities · Interception, reserves and orbital maneuvers.')
    ];
  }

  function verb(type,t) {
    const vocab={
      move:['Traslado','Transfer'],retreat:['Retirada','Retreat'],take:['Ataque','Attack'],
      siege:['Asedio','Siege'],combo:['Ataque combinado','Combined attack'],boost:['Refuerzos','Reinforcements'],
      escape:['Salto de emergencia','Emergency jump'],
      jump:['Salto','Jump'],occupy:['Ocupación','Occupation'],orbit:['Maniobra','Maneuver'],
      duel:['Combate orbital','Orbital battle'],final:['Caída','Downfall']
    };
    return vocab[type]?t(...vocab[type]):t(...Orbital.specs[type].slice(2));
  }
  return {guide,levels,verb};
})();
