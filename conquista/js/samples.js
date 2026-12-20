// Cada marca indica el ataque de un sonido en segundos del MP3 entregado.
// Los tiempos del juego y las muestras comparten el multiplicador de velocidad.
function createSampler() {
  const buffers = new Map();
  const shots = [
    null,
    [['DisparoAUT1',1.96,.90], ['DisparoAUT2',.88,.86]],
    [['DisparoDEC1',.28,.79], ['DisparoDEC2',.24,.92]]
  ];
  const orbit = ['DisparoNAV-DEC_AUT2',1.82,2.88];
  const close = ['DisparoNAV-DEC_AUT',.42,1.08];
  let ctx, bus;
  const last = new Map();

  // Elección independiente para cada arma y facción. Se favorece el cambio
  // de toma sin generar una alternancia idéntica en cada partida.
  function variant(group, preferred) {
    const old = last.get(group);
    const index = !old ? preferred : old.count >= 2 || Math.random() < .79 ? 1-old.index : old.index;
    last.set(group, {index, count:old && old.index === index ? old.count+1 : 1});
    return index;
  }

  function prepare(context, output) {
    ctx = context;
    bus = output;
    if (!window.weaponClips) return;
    for (const [key,encoded] of Object.entries(window.weaponClips)) {
      const binary = atob(encoded);
      const audio = ctx.createBuffer(1, binary.length/2, 32000);
      const data = audio.getChannelData(0);
      for (let k=0; k<data.length; k++) {
        const word = binary.charCodeAt(2*k) | (binary.charCodeAt(2*k+1)<<8);
        data[k] = (word > 32767 ? word - 65536 : word) / 32768;
      }
      buffers.set(key,audio);
    }
    window.weaponClips = null;
  }

  function play(key, offset, length, delay, volume, pan, speed, rate = 1) {
    if (!buffers.has(key) || !ctx) return false;
    const source = ctx.createBufferSource();
    const envelope = ctx.createGain();
    const position = ctx.createStereoPanner?.();
    source.buffer = buffers.get(key);
    source.playbackRate.value = speed * rate;
    const begin = ctx.currentTime + Math.max(0,delay)/speed;
    const end = begin + Math.min(length,source.buffer.duration-offset)/(speed*rate);
    envelope.gain.setValueAtTime(0, begin);
    envelope.gain.linearRampToValueAtTime(volume, begin+.016/speed);
    envelope.gain.setValueAtTime(volume, end-.105/speed);
    envelope.gain.linearRampToValueAtTime(0,end);
    source.connect(envelope);
    if (position) {
      position.pan.setValueAtTime(pan,begin);
      position.pan.linearRampToValueAtTime(0,end);
      envelope.connect(position);
      position.connect(bus);
    } else envelope.connect(bus);
    source.onended = () => {
      source.disconnect();
      envelope.disconnect();
      position?.disconnect();
    };
    source.start(begin,offset);
    source.stop(end);
    return true;
  }

  function trigger(kind, p, delay, speed, pan) {
    if (!shots[p] || !ctx) return false;
    const space = kind === 'orbital' || kind === 'contact';
    if (!space && kind !== 'ground') return false;
    const group = kind + '/' + p;
    const gain = (1 - .11*Math.min(1,Math.abs(pan))) * (p===1 ? .97 : 1);

    if (space) {
      // Ambos MP3 NAV son compartidos. El par de transitorios de cada toma
      // se ajusta al disparo y la llegada previstos por la orden real.
      const marks = kind === 'orbital' ? orbit : close;
      const chosen = variant(group,0) ? (kind === 'orbital' ? close : orbit) : marks;
      const rate = (chosen[2]-chosen[1])/(marks[2]-marks[1]);
      const lead = Math.min(chosen[1], marks[1]*rate);
      const offset = Math.max(0, chosen[1]-lead);
      const wait = delay + Math.max(0, marks[1]-lead/rate);
      const length = (chosen === orbit ? 4.18 : 1.92) - offset;
      return play(chosen[0], offset, length, wait, gain*(kind==='orbital'?.81:.52), pan, speed, rate);
    }

    const index = variant(group,Math.floor(Math.random()*2));
    const [key,onset,length] = shots[p][index];
    const rate = (p===1 ? 1.02 : .965) * (.981+Math.random()*.038);
    const lead = Math.min(delay,.145);
    return play(key,onset-lead*rate,length,delay-lead,.72*gain,pan,speed,rate);
  }

  return {prepare, trigger, route(output) { bus = output; }};
}
