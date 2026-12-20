// Un solo director para los sucesos de partida. Ningún dibujo modifica el motor.
// También se usa para la vista previa sin escribir en el historial.
const Cinema = (() => {
  const $ = id => document.getElementById(id);
  const dockCues = [
    [.09,'flyby',-.82,.4], [1.32,'alarm',.31], [2.28,'engines',0],
    [3.48,'latch',.28], [4.23,'flyby',-.61,.43], [6.68,'flyby',.68,-.57],
    [7.89,'latch',0], [8.29,'fracture',-.61], [8.55,'engines',0],
    [9.47,'collapse',.7], [10.26,'exitBurn',-.4,.44], [10.68,'detonation',.1],
    [11.77,'impact',-.52], [13.23,'warp',.36], [14.42,'flyby',.16,0]
  ];
  const at = (data, time) => data.reduce((last, item)=>item[0]<=time?item[1]:last,'');

  function prepare(kind, s, p, plan, tr) {
    if ((kind === 'repair' && p !== s.side) || ![1,2].includes(p)) return null;
    if (!['duel','capital','repair','evacuation'].includes(kind)) return null;
    const ship=Orbital.names[p];
    if (kind==='duel') {
      return {
        duration: 6.6,
        p,
        heading: 'ARK   /   NEMESIS',
        cues: [
          [.01,'engines',-.64], [.25,'flyby',-.95,.41], [1.32,'flyby',.91,-.44],
          [1.65,'charge',.49], [1.95,'charge',-.52], [2.28,'contact',-.34,.21,1],
          [2.65,'battery',-.77,.51,1], [2.87,'battery',.75,-.53,2],
          [3.36,'impact',.61], [3.58,'impact',-.62], [3.97,'fracture',.39],
          [4.23,'hit',.38], [5.16,'flyby',-.54,-.84]
        ],
        title: () => tr('Duelo orbital','Orbital duel'),
        label: t => t < 3.59 ? '' : tr('Daño recibido','Damage taken'),
        count: t => t < 3.59 ? '' : '−'+plan[1]+'   /   −'+plan[2],
        draw: (cv, scene, t) => OrbitalShots.duel(cv, scene, t)
      };
    }
    if (kind==='repair') return {
      duration:4.42,p,heading:ship+'   /   '+tr('Mantenimiento','Maintenance'),
      cues: p===1
        ? [[0,'flyby',-.75,.31],[.73,'latch',.28],[1,'repair',-.5,.2],
            [1.9,'shieldCast'],[2.82,'repair',.3,-.24],[3.65,'exitBurn']]
        : [[0,'flyby',.68,-.46],[.64,'latch',-.36],[.95,'repair',.45,-.28],
            [1.62,'latch',.42],[2.28,'repair',-.48,.55],[3.28,'shieldCast'],[3.8,'engines']],
      title:t=>t<1?tr('Acoplando lanzaderas','Docking tenders'):t<3.36?
        tr('Soldadura de placas','Welding armor'):tr('Presión estabilizada','Pressure stable'),
      label:()=>tr('Casco','Hull'),count:()=>plan[0]+' → '+plan[1]+'%',
      draw:(cv,scene,t)=>OrbitalShots.repair(cv,scene,t,p)
    };
    const port=War.cities[plan.port].name;
    // El fondo está en el vídeo. Solo se construyen los edificios para la ruta 3D.
    let world;
    const portWorld = () => world || (world = Spaceport.build(plan.port+p*137));
    if (kind==='capital') {
      const recovered=Sectors.capital(s,plan.port)===p;
      return {
        p,duration:3.34,heading:tr('Capital','Capital')+'   /   '+port,
        cues:[[.06,'flyby',-.7,.45],[1.08,'secure'],[2.28,'shield']],
        title:()=>recovered?tr('Capital recuperada','Capital reclaimed'):tr('Capital conquistada','Capital captured'),
        label:()=>tr('Control','Control'), count:()=>p===1?'Autobots':'Decepticons',
        draw(cv,scene,t) {
          portWorld().capital=true;
          Spaceport.draw(cv,scene,world,[],.26+t*.92,p);
        }
      };
    }

    const loads=Spaceport.manifest(s,plan);
    let remaining=plan.rescued;
    for(const load of loads) {
      load.boarded=Math.min(remaining,load.units);
      remaining-=load.boarded;
    }
    const cues=dockCues.filter(([mark])=>!plan.blocked || mark<9.91);
    for (const load of loads) cues.push([load.arrival,load.boarded?'latch':'alarm']);
    const stages=[
      [0,tr('Descenso al puerto','Approaching the port')],
      [3.55, plan.blocked ? tr('Ruta bloqueada','Corridor blocked') : tr('Último convoy','Last convoy')],
      [8.16,plan.blocked ? tr('Motores inutilizados','Engines disabled') : tr('Liberando los anclajes','Releasing the clamps')],
      [10.24,plan.blocked?tr('Motores inutilizados','Engines disabled'):tr('Corredor de salida','Escape corridor')],
      [14.26,plan.blocked?tr('Extracción bloqueada','Evacuation blocked'):
        plan.rescued<plan.total?tr('Evacuación parcial','Partial evacuation'):tr('Evacuación completada','Evacuation complete')]
    ];
    return {
      p,duration:plan.blocked ? 9.94 : Spaceport.duration,
      heading:ship+'   /   '+port, cues:cues.sort((a,b)=>a[0]-b[0]),
      title:t=>at(stages,t),label:()=>tr('A bordo','On board'),
      count:t=>loads.reduce((n,x)=>n+(t>=x.arrival?x.boarded:0),0)+' / '+plan.total,
      overlayRange: [Math.min(3.63, ...loads.map(load=>load.launch)), 8.16],
      overlay(cv, scene, t) {
        Spaceport.draw(cv, scene, null, loads, t, p, true);
      },
      draw(cv,scene,t) {
        Spaceport.draw(cv,scene,portWorld(),loads,t,p);
      }
    };
  }

  async function play(kind,{scene,s,p,plan,t,speed,reduced}) {
    if (reduced || s.rules?.cinema===false) return;
    const shot=prepare(kind,s,p,plan,t);
    if (!shot) return;
    const panel=$('cinema'), canvas=$('film'), skip=$('filmSkip');
    const shell=document.querySelector('.shell');
    const previous=document.activeElement;
    panel.dataset.t = p;
    panel.toggleAttribute('data-battle',kind==='duel');
    $('filmPort').textContent=shot.heading.toUpperCase();
    SFX.silenceVoice();
    panel.hidden=false;
    shell.inert=true;
    document.body.classList.add('showFilm');
    skip.focus({preventScroll:true});
    let cue=0, stop=false;
    skip.onclick=()=>{stop=true;};
    const escape=e=>{
      if(e.key==='Escape') stop=true;
      if(e.key==='Tab') {e.preventDefault();skip.focus();}
    };
    document.addEventListener('keydown',escape);
    const video = $('reel');
    const lite = scene.low() || Graphics.mode==='lite' ||
      window.innerWidth < 810 || navigator.connection?.saveData;
    const reel = Reels.open(video, kind, p, plan, shot.duration, speed, lite);
    const releaseSound = SFX.filmBus();
    const wide = $('wideScreen');
    const bar = $('filmBar');
    const title = $('filmTitle');
    const label = $('filmLabel');
    const count = $('filmCount');
    let needsSize = true;
    let maxWidth = Math.min(Graphics.preset.limit,scene.low() ? 896 : 1480);
    let slow = 0;

    function resize() {
      needsSize = true;
    }

    function set(node, value) {
      if (node.textContent !== value) node.textContent = value;
    }

    function frame(time, native) {
      while (cue < shot.cues.length && shot.cues[cue][0] <= time) {
        const [mark, effect, a = 0, b = a, side = p] = shot.cues[cue++];
        if (time - mark >= .36) continue;
        if (effect === 'contact') SFX.sample('contact', side, 0, speed, a);
        else SFX.play(effect, a, b, speed, side);
      }
      set(label, shot.label(time));
      set(count, shot.count(time));
      set(title, shot.title(time));
      bar.style.transform = 'scaleX(' + time/shot.duration + ')';
      const opacity = String(Math.max(0, Math.min(1, .12 + time*5, (shot.duration-time)*4)));
      if (wide.style.opacity !== opacity) wide.style.opacity = opacity;

      const hideLayer = native && (!shot.overlay || time < shot.overlayRange[0] || time > shot.overlayRange[1]);
      if (canvas.hidden !== hideLayer) canvas.hidden = hideLayer;
      if (hideLayer) return;
      if (needsSize) {
        needsSize = false;
        const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
        const limit = native ? Math.min(maxWidth, scene.low() ? 684 : 1100) : maxWidth;
        canvas.width = Math.max(1, Math.min(limit, Math.round(wide.clientWidth * ratio)));
        canvas.height = Math.round(canvas.width * .465);
      }
      const start = performance.now();
      if (native) shot.overlay(canvas, scene, time);
      else shot.draw(canvas, scene, time);

      // Evita cambiar la superficie por un solo fotograma caro.
      slow = performance.now()-start > 42 ? slow + 1 : Math.max(0, slow - 1);
      if (slow >= 4 && canvas.width > 540) {
        maxWidth = Math.max(540, Math.floor(canvas.width * .79));
        needsSize = true;
        slow = 0;
      }
    }

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange',reel.visibility);
    try {
      await new Promise((resolve, reject) => {
        let last = -Infinity;
        function tick(now) {
          try {
            if (stop) return resolve();
            const {time, native} = reel.sample(now);
            if (time >= shot.duration) return resolve();
            const interval = native ? 1/35 : (scene.low() ? 1/27 : 1/60);
            if (time-last >= interval || (!native && canvas.hidden)) {
              frame(time, native);
              last = time;
            }
            requestAnimationFrame(tick);
          } catch (error) {
            reject(error);
          }
        }
        requestAnimationFrame(tick);
      });
    } catch (error) {
      // Un fallo de render nunca debe impedir que finalice el turno ya resuelto.
      console.warn('Cinema interrupted',error.message);
    } finally {
      releaseSound();
      document.removeEventListener('visibilitychange',reel.visibility);
      reel.close();
      window.removeEventListener('resize',resize);
      wide.style.opacity = '';
      canvas.hidden = false;
      document.removeEventListener('keydown',escape);
      document.body.classList.remove('showFilm');
      shell.inert=false;
      panel.hidden=true;
      skip.onclick=null;
      canvas.width=canvas.height=1;
      scene.refresh();
      if(previous?.isConnected) previous.focus({preventScroll:true});
    }
  }
  return {play,prepare};
})();
